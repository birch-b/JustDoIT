// 决策分享模块：独立数据表与业务逻辑，不引入 MemoryModule（朋友意见不得进入个人记忆）
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { PassportModule } from '@nestjs/passport';
import { DecisionShare } from './entities/decision-share.entity';
import { ShareComment } from './entities/share-comment.entity';
import { TaskSession } from '../agent/entities/task-session.entity';
import { ShareService } from './share.service';
import { ShareController } from './share.controller';

@Module({
  imports: [
    // JwtAuthGuard 依赖 PassportModule 提供的 AuthModuleOptions
    PassportModule.register({ defaultStrategy: 'jwt' }),
    TypeOrmModule.forFeature([
      DecisionShare,
      ShareComment,
      TaskSession,
    ]),
  ],
  controllers: [ShareController],
  providers: [ShareService],
  exports: [ShareService],
})
export class ShareModule {}
