// 决策分享表：保存公开快照（问题/AI 结论/分析理由），与原始决策记录隔离
// 敏感文本沿用项目既有的字段加密（encryptedTransformer），密文膨胀故用 text
import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  Index,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';
import { encryptedTransformer } from '../../common/crypto/field-crypto';

@Entity()
export class DecisionShare {
  @PrimaryGeneratedColumn()
  id: number;

  /** 分享者 ID（后端写入，绝不取前端传值） */
  @Column()
  userId: number;

  /** 原决策会话 ID（仅用于溯源，不对外暴露） */
  @Column()
  sessionId: number;

  /** 公开访问 Token（高熵随机，唯一索引防枚举） */
  @Index({ unique: true })
  @Column({ type: 'varchar', length: 64 })
  token: string;

  /** 问题快照（加密） */
  @Column({ type: 'text', transformer: encryptedTransformer })
  question: string;

  /** AI 结论快照（加密） */
  @Column({ type: 'text', transformer: encryptedTransformer })
  conclusion: string;

  /** AI 分析理由快照（加密） */
  @Column({ type: 'text', transformer: encryptedTransformer })
  persuadeText: string;

  /** 最小行动快照（加密） */
  @Column({ type: 'text', transformer: encryptedTransformer })
  minAction: string;

  /** 纠结分类快照 */
  @Column({ type: 'varchar', length: 20, default: 'other' })
  category: string;

  /** 是否公开问题 */
  @Column({ type: 'boolean', default: true })
  showQuestion: boolean;

  /** 是否公开 AI 结论 */
  @Column({ type: 'boolean', default: true })
  showConclusion: boolean;

  /** 是否公开分析理由 */
  @Column({ type: 'boolean', default: true })
  showReason: boolean;

  /** 是否允许评论 */
  @Column({ type: 'boolean', default: true })
  allowComments: boolean;

  /** 分享是否有效（关闭后公开接口 404） */
  @Column({ type: 'boolean', default: true })
  isActive: boolean;

  /** 分享者最终决定（仅本人可见，不外泄给朋友；加密） */
  @Column({ type: 'text', nullable: true, transformer: encryptedTransformer })
  finalDecision: string | null;

  /** 朋友意见帮助程度：change 改变想法 / stick 坚持原想法 / none 没什么影响 */
  @Column({ type: 'varchar', length: 32, nullable: true })
  helpfulness: string | null;

  /** 最终决定填写时间 */
  @Column({ type: 'datetime', nullable: true })
  finalDecisionAt: Date | null;

  /** 公开页访问次数（打开即自增） */
  @Column({ type: 'int', default: 0 })
  visitCount: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
