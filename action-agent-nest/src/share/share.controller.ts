// 决策分享接口：公开读取免登录，管理与创建需登录
import {
  Body,
  Controller,
  Delete,
  Get,
  Ip,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ShareService } from './share.service';
import { CreateShareDto } from './dto/create-share.dto';
import { UpdateShareDto } from './dto/update-share.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { SubmitFinalDecisionDto } from './dto/submit-final-decision.dto';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { GetUser } from '../common/decorators/get-user.decorator';

@Controller('shares')
export class ShareController {
  constructor(private readonly shareService: ShareService) {}

  /** 创建分享：POST /api/shares（需登录，只能分享自己的会话） */
  @UseGuards(JwtAuthGuard)
  @Post()
  create(@GetUser('userId') userId: number, @Body() dto: CreateShareDto) {
    return this.shareService.createShare(userId, dto);
  }

  /** 我的分享列表：GET /api/shares/my（需登录；必须在 :token 之前声明） */
  @UseGuards(JwtAuthGuard)
  @Get('my')
  my(@GetUser('userId') userId: number) {
    return this.shareService.listMyShares(userId);
  }

  /** 分享管理详情：GET /api/shares/:id/detail（需登录 + 校验归属） */
  @UseGuards(JwtAuthGuard)
  @Get(':id/detail')
  detail(
    @GetUser('userId') userId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.shareService.getManagedShare(userId, id);
  }

  /** 分享者删除评论：DELETE /api/shares/:id/comments/:commentId */
  @UseGuards(JwtAuthGuard)
  @Delete(':id/comments/:commentId')
  removeComment(
    @GetUser('userId') userId: number,
    @Param('id', ParseIntPipe) id: number,
    @Param('commentId', ParseIntPipe) commentId: number,
  ) {
    return this.shareService.deleteComment(userId, id, commentId);
  }

  /** 分享者提交最终决定：POST /api/shares/:id/final-decision */
  @UseGuards(JwtAuthGuard)
  @Post(':id/final-decision')
  finalDecision(
    @GetUser('userId') userId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SubmitFinalDecisionDto,
  ) {
    return this.shareService.submitFinalDecision(userId, id, dto);
  }

  /** 公开分享内容：GET /api/shares/:token（免登录，关闭后 404） */
  @Get(':token')
  publicShare(@Param('token') token: string) {
    return this.shareService.getPublicShare(token);
  }

  /** 公开评论列表：GET /api/shares/:token/comments（免登录） */
  @Get(':token/comments')
  listComments(@Param('token') token: string) {
    return this.shareService.listComments(token);
  }

  /** 匿名发表评论 / 回复：POST /api/shares/:token/comments（免登录 + 限流） */
  @Post(':token/comments')
  createComment(
    @Param('token') token: string,
    @Body() dto: CreateCommentDto,
    @Ip() ip: string,
  ) {
    return this.shareService.createComment(token, dto, ip);
  }

  /** 修改分享设置：PATCH /api/shares/:id（需登录 + 校验归属） */
  @UseGuards(JwtAuthGuard)
  @Patch(':id')
  update(
    @GetUser('userId') userId: number,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: UpdateShareDto,
  ) {
    return this.shareService.updateShare(userId, id, dto);
  }

  /** 删除分享：DELETE /api/shares/:id（需登录 + 校验归属，评论级联删除） */
  @UseGuards(JwtAuthGuard)
  @Delete(':id')
  remove(
    @GetUser('userId') userId: number,
    @Param('id', ParseIntPipe) id: number,
  ) {
    return this.shareService.deleteShare(userId, id);
  }
}
