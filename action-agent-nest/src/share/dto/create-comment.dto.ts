// 发表评论入参：匿名昵称 + 正文 + 可选父评论（一级回复）
import {
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class CreateCommentDto {
  /** 游客标识（前端 localStorage 生成，用于限流与身份区分） */
  @IsString()
  @MinLength(1)
  @MaxLength(64)
  visitorId: string;

  /** 匿名昵称；不填则后端使用默认昵称 */
  @IsOptional()
  @IsString()
  @MaxLength(32)
  nickname?: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  content: string;

  /** 回复的目标评论 ID；不传表示一级评论 */
  @IsOptional()
  @IsInt()
  @Min(1)
  parentId?: number;
}
