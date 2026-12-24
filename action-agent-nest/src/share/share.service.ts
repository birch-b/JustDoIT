// 决策分享服务：创建快照、公开读取、归属校验与管理
// 本模块严禁注入 MemoryModule / 不查询个人记忆，朋友评论不得进入 Agent 链路
import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { randomBytes, randomInt } from 'crypto';
import { DecisionShare } from './entities/decision-share.entity';
import { ShareComment } from './entities/share-comment.entity';
import { TaskSession } from '../agent/entities/task-session.entity';
import { CreateShareDto } from './dto/create-share.dto';
import { UpdateShareDto } from './dto/update-share.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { SubmitFinalDecisionDto } from './dto/submit-final-decision.dto';
import { ShareCommentRes } from './dto/share-comment.dto';

/** 评论限流窗口：同一 IP + 访客 60 秒内最多 3 条 */
const COMMENT_RATE_WINDOW_MS = 60 * 1000;
const COMMENT_RATE_LIMIT = 3;
/** 默认随机昵称素材（不填昵称时随机组合，避免所有人同名） */
const NICK_PREFIX = ['匿名', '路过', '热心', '沉默', '好奇', '认真', '谨慎', '慢半拍'];
const NICK_SUFFIX = ['朋友', '橘子', '小熊', '路人', '猫咪', '小鱼', '豆子', '月亮', '云朵', '小鹿'];

@Injectable()
export class ShareService {
  /** 评论限流记录（内存级，单实例部署足够；重启即清空） */
  private readonly commentRate = new Map<string, number[]>();

  constructor(
    @InjectRepository(DecisionShare)
    private readonly shareRepo: Repository<DecisionShare>,
    @InjectRepository(ShareComment)
    private readonly commentRepo: Repository<ShareComment>,
    @InjectRepository(TaskSession)
    private readonly sessionRepo: Repository<TaskSession>,
  ) {}

  /** 创建分享：拷贝决策快照，生成高熵 Token；只能分享自己名下的会话 */
  async createShare(userId: number, dto: CreateShareDto) {
    const session = await this.sessionRepo.findOne({
      where: { id: dto.sessionId, task: { userId } },
      relations: { task: true },
    });
    if (!session) throw new NotFoundException('决策记录不存在');

    const share = this.shareRepo.create({
      userId,
      sessionId: session.id,
      token: randomBytes(24).toString('hex'),
      question: session.task.taskContent,
      conclusion: session.conclusion,
      persuadeText: session.persuadeText,
      minAction: session.minAction,
      category: session.task.category,
      showQuestion: dto.showQuestion ?? true,
      showConclusion: dto.showConclusion ?? true,
      showReason: dto.showReason ?? true,
      allowComments: dto.allowComments ?? true,
      isActive: true,
      finalDecision: null,
      helpfulness: null,
      finalDecisionAt: null,
    });
    const saved = await this.shareRepo.save(share);
    return this.withStats(saved);
  }

  /**
   * 公开读取分享（免登录）：
   * 只返回分享者允许公开的字段；关闭后一律 404；每次打开累加访问次数。
   */
  async getPublicShare(token: string) {
    const share = await this.findActiveShare(token);
    await this.shareRepo.increment({ id: share.id }, 'visitCount', 1);
    const commentCount = await this.commentCountOf(share.id);

    const res: Record<string, unknown> = {
      token: share.token,
      category: share.category,
      allowComments: share.allowComments,
      visitCount: share.visitCount + 1,
      createdAt: share.createdAt,
      commentCount,
    };
    if (share.showQuestion) res.question = share.question;
    if (share.showConclusion) {
      res.conclusion = share.conclusion;
      // 最小行动属于结论的一部分，随结论一起公开
      res.minAction = share.minAction;
    }
    if (share.showReason) res.persuadeText = share.persuadeText;
    return res;
  }

  /** 公开评论列表：仅正常状态，按时间正序（前端按 parentId 组装一级回复） */
  async listComments(token: string): Promise<ShareCommentRes[]> {
    const share = await this.findActiveShare(token);
    if (!share.allowComments) return [];
    return this.commentsForShare(share.id);
  }

  /** 匿名发表评论 / 一级回复：校验开关、父评论归属与限流 */
  async createComment(
    token: string,
    dto: CreateCommentDto,
    ip: string,
  ): Promise<ShareCommentRes> {
    const share = await this.findActiveShare(token);
    if (!share.allowComments) {
      throw new ForbiddenException('该分享已关闭评论');
    }

    const content = dto.content.trim();
    if (!content) throw new BadRequestException('评论内容不能为空');

    let parentId: number | null = null;
    if (dto.parentId !== undefined) {
      const parent = await this.commentRepo.findOne({
        where: { id: dto.parentId, shareId: share.id, status: 'NORMAL' },
      });
      // 只允许回复一级评论，且必须属于同一条分享
      if (!parent) throw new BadRequestException('被回复的评论不存在');
      if (parent.parentId !== null) {
        throw new BadRequestException('暂不支持回复二级评论');
      }
      parentId = parent.id;
    }

    this.assertCommentRate(`${ip}:${dto.visitorId}`);

    const nickname = dto.nickname?.trim() || this.randomNickname();
    const saved = await this.commentRepo.save(
      this.commentRepo.create({
        shareId: share.id,
        parentId,
        nickname: nickname.slice(0, 32),
        content,
        visitorId: dto.visitorId,
        status: 'NORMAL',
      }),
    );
    return {
      id: saved.id,
      parentId: saved.parentId,
      nickname: saved.nickname,
      content: saved.content,
      createdAt: saved.createdAt,
    };
  }

  /** 分享管理详情：本人可见全部快照与评论（分享已关闭也可查看） */
  async getManagedShare(userId: number, id: number) {
    const share = await this.findOwnedShare(userId, id);
    const res = await this.withStats(share);
    return { ...res, comments: await this.commentsForShare(share.id) };
  }

  /** 分享者删除评论：一级评论连同其回复一起软删，保留审计 */
  async deleteComment(userId: number, shareId: number, commentId: number) {
    const share = await this.findOwnedShare(userId, shareId);
    const comment = await this.commentRepo.findOne({
      where: { id: commentId, shareId: share.id },
    });
    if (!comment || comment.status !== 'NORMAL') {
      throw new NotFoundException('评论不存在');
    }
    if (comment.parentId === null) {
      await this.commentRepo.update(
        { shareId: share.id, parentId: comment.id, status: 'NORMAL' },
        { status: 'DELETED' },
      );
    }
    await this.commentRepo.update({ id: comment.id }, { status: 'DELETED' });
    return { deleted: true };
  }

  /** 分享者填写 / 修改最终决定，记录最后更新时间 */
  async submitFinalDecision(
    userId: number,
    id: number,
    dto: SubmitFinalDecisionDto,
  ) {
    const share = await this.findOwnedShare(userId, id);
    const text = dto.finalDecision.trim();
    if (!text) throw new BadRequestException('最终决定不能为空');
    share.finalDecision = text;
    if (dto.helpfulness !== undefined) share.helpfulness = dto.helpfulness;
    share.finalDecisionAt = new Date();
    const saved = await this.shareRepo.save(share);
    return this.withStats(saved);
  }

  /** 我的分享列表（含评论统计） */
  async listMyShares(userId: number) {
    const shares = await this.shareRepo.find({
      where: { userId },
      order: { createdAt: 'DESC' },
    });
    const stats = await this.statsFor(shares.map((s) => s.id));
    return shares.map((s) => this.toOwnerRes(s, stats.get(s.id)));
  }

  /** 修改分享设置（公开范围 / 评论开关 / 关闭与重开） */
  async updateShare(userId: number, id: number, dto: UpdateShareDto) {
    const share = await this.findOwnedShare(userId, id);
    if (dto.showQuestion !== undefined) share.showQuestion = dto.showQuestion;
    if (dto.showConclusion !== undefined) share.showConclusion = dto.showConclusion;
    if (dto.showReason !== undefined) share.showReason = dto.showReason;
    if (dto.allowComments !== undefined) share.allowComments = dto.allowComments;
    if (dto.isActive !== undefined) share.isActive = dto.isActive;
    const saved = await this.shareRepo.save(share);
    return this.withStats(saved);
  }

  /** 删除分享：评论一并删除（同一事务，避免半删） */
  async deleteShare(userId: number, id: number) {
    const share = await this.findOwnedShare(userId, id);
    await this.shareRepo.manager.transaction(async (m) => {
      await m.delete(ShareComment, { shareId: share.id });
      await m.delete(DecisionShare, { id: share.id });
    });
    return { deleted: true };
  }

  /** 公开接口公共校验：不存在或已关闭一律 404 */
  private async findActiveShare(token: string) {
    const share = await this.shareRepo.findOne({ where: { token } });
    if (!share || !share.isActive) {
      throw new NotFoundException('分享不存在或已关闭');
    }
    return share;
  }

  /** 某条分享的正常评论（正序），公开与管理端共用 */
  private async commentsForShare(shareId: number): Promise<ShareCommentRes[]> {
    const rows = await this.commentRepo.find({
      where: { shareId, status: 'NORMAL' },
      order: { id: 'ASC' },
    });
    return rows.map((c) => ({
      id: c.id,
      parentId: c.parentId,
      nickname: c.nickname,
      content: c.content,
      createdAt: c.createdAt,
    }));
  }

  /** 随机匿名昵称：两个词库组合，不绑定任何身份信息 */
  private randomNickname() {
    const prefix = NICK_PREFIX[randomInt(NICK_PREFIX.length)];
    const suffix = NICK_SUFFIX[randomInt(NICK_SUFFIX.length)];
    return `${prefix}${suffix}`;
  }

  /** 评论限流：同一 IP + 访客在窗口内超过条数即拒绝 */
  private assertCommentRate(key: string) {
    const now = Date.now();
    const recent = (this.commentRate.get(key) ?? []).filter(
      (t) => now - t < COMMENT_RATE_WINDOW_MS,
    );
    if (recent.length >= COMMENT_RATE_LIMIT) {
      throw new BadRequestException('评论太频繁，请稍后再试');
    }
    recent.push(now);
    this.commentRate.set(key, recent);
  }

  /** 校验分享归属：不存在按 404，不属于当前用户按 403 */
  private async findOwnedShare(userId: number, id: number) {
    const share = await this.shareRepo.findOne({ where: { id } });
    if (!share) throw new NotFoundException('分享不存在');
    if (share.userId !== userId) throw new ForbiddenException('无权操作该分享');
    return share;
  }

  /** 单条分享的正常评论数 */
  private async commentCountOf(shareId: number) {
    return this.commentRepo.count({ where: { shareId, status: 'NORMAL' } });
  }

  /** 批量统计评论数（避免列表 N+1） */
  private async statsFor(ids: number[]) {
    const map = new Map<number, number>();
    for (const id of ids) map.set(id, 0);
    if (!ids.length) return map;

    const rows = await this.commentRepo
      .createQueryBuilder('c')
      .select('c.shareId', 'shareId')
      .addSelect('COUNT(*)', 'cnt')
      .where('c.shareId IN (:...ids)', { ids })
      .andWhere('c.status = :status', { status: 'NORMAL' })
      .groupBy('c.shareId')
      .getRawMany<{ shareId: number; cnt: string }>();

    for (const row of rows) map.set(Number(row.shareId), Number(row.cnt));
    return map;
  }

  /** 单条分享 + 最新评论统计 */
  private async withStats(share: DecisionShare) {
    const stats = await this.statsFor([share.id]);
    return this.toOwnerRes(share, stats.get(share.id));
  }

  /** 分享者视角返回（本人可见全部快照，含最终决定） */
  private toOwnerRes(share: DecisionShare, commentCount = 0) {
    return {
      id: share.id,
      token: share.token,
      sessionId: share.sessionId,
      question: share.question,
      conclusion: share.conclusion,
      persuadeText: share.persuadeText,
      minAction: share.minAction,
      category: share.category,
      showQuestion: share.showQuestion,
      showConclusion: share.showConclusion,
      showReason: share.showReason,
      allowComments: share.allowComments,
      isActive: share.isActive,
      finalDecision: share.finalDecision,
      helpfulness: share.helpfulness,
      finalDecisionAt: share.finalDecisionAt,
      visitCount: share.visitCount,
      createdAt: share.createdAt,
      updatedAt: share.updatedAt,
      commentCount,
    };
  }
}
