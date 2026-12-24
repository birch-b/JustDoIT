// 分享者最终决定入参：决定内容 + 朋友意见帮助程度
import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class SubmitFinalDecisionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(500)
  finalDecision: string;

  /** change 改变想法 / stick 坚持原想法 / none 没什么影响 */
  @IsOptional()
  @IsIn(['change', 'stick', 'none'])
  helpfulness?: string;
}
