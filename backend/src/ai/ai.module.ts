import { Module } from '@nestjs/common';
import { AiController } from './ai.controller';
import { AiService } from './ai.service';
import { ConversationsModule } from '../conversations/conversations.module';
import { QuotaModule } from '../quota/quota.module';
import { TasksModule } from '../tasks/tasks.module';

@Module({
  imports: [ConversationsModule, QuotaModule, TasksModule],
  controllers: [AiController],
  providers: [AiService],
  exports: [AiService],
})
export class AiModule {}
