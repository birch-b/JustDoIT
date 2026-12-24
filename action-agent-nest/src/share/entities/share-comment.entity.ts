// 分享评论表：匿名评论与一级回复（parentId 为空即一级评论）
// 独立于个人记忆链路，绝不参与 Agent Prompt 构建
import {
  Entity,
  Column,
  PrimaryGeneratedColumn,
  Index,
  CreateDateColumn,
} from 'typeorm';

@Entity()
@Index(['shareId', 'parentId'])
export class ShareComment {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  shareId: number;

  /** 父评论 ID；null 表示一级评论 */
  @Column({ type: 'int', nullable: true })
  parentId: number | null;

  /** 匿名昵称 */
  @Column({ type: 'varchar', length: 32 })
  nickname: string;

  /** 评论内容（公开内容，明文存储便于管理） */
  @Column({ type: 'varchar', length: 500 })
  content: string;

  /** 匿名访客标识（用于限流与身份区分，不对外展示） */
  @Column({ type: 'varchar', length: 64, nullable: true })
  visitorId: string | null;

  /** NORMAL 正常 / DELETED 已删除（软删保留审计） */
  @Column({ type: 'varchar', length: 20, default: 'NORMAL' })
  status: string;

  @CreateDateColumn()
  createdAt: Date;
}
