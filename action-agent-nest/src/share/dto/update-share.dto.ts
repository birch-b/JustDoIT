// 修改分享设置入参：全部可选，仅更新传入项
import { IsBoolean, IsOptional } from 'class-validator';

export class UpdateShareDto {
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

  /** false 即关闭分享，true 可重新开启 */
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}
