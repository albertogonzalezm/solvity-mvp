import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { B2bLead } from '../leads/b2b-lead.entity';
import { Task } from '../tasks/task.entity';
import { User } from '../users/user.entity';
import { AdminController, AdminGuard } from './admin.controller';

@Module({
  imports: [TypeOrmModule.forFeature([User, Task, B2bLead])],
  controllers: [AdminController],
  providers: [AdminGuard],
})
export class AdminModule {}
