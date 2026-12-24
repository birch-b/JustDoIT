// 创建分享入参：会话 ID + 公开范围/互动开关
import { IsBoolean, IsInt, IsOptional, Min } from 'class-validator';

export class CreateShareDto {
  /** 要分享的决策会话 ID（后端会校验归属） */
  @IsInt()
  @Min(1)
  sessionId: number;

  @IsOptional()
  @IsBoolean()
  showQuestion?: boolean;

  @IsOptional()
  @IsBoolean()
  showConclusion?: boolean;

  @IsOptional()
  @IsBoolean()
  showReason?: boolean;

  @IsOptional()
  @IsBoolean()
  allowComments?: boolean;
}
