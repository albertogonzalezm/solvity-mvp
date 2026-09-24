import { CanActivate, Controller, ExecutionContext, ForbiddenException, Get, Injectable, UseGuards } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { MoreThan, Repository } from 'typeorm';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { B2bLead } from '../leads/b2b-lead.entity';
import { Task } from '../tasks/task.entity';
import { User } from '../users/user.entity';

/** Solo deja pasar a los correos listados en ADMIN_EMAILS (ver UsersService.toPublic). */
@Injectable()
export class AdminGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const user = context.switchToHttp().getRequest().user;
    if (!user?.isAdmin) throw new ForbiddenException('Solo para administradores.');
    return true;
  }
}

@UseGuards(JwtAuthGuard, AdminGuard)
@Controller('admin')
export class AdminController {
  constructor(
    @InjectRepository(User) private readonly users: Repository<User>,
    @InjectRepository(Task) private readonly tasks: Repository<Task>,
    @InjectRepository(B2bLead) private readonly leads: Repository<B2bLead>,
  ) {}

  // GET /api/admin/metrics
  @Get('metrics')
  async metrics() {
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const [registeredUsers, activeUsers7d, tasksCreated, tasksCompleted, b2bLeads] = await Promise.all([
      this.users.count(),
      this.users.count({ where: { lastSeenAt: MoreThan(weekAgo) } }),
      this.tasks.count(),
      this.tasks.count({ where: { status: 'hecha' } }),
      this.leads.count(),
    ]);
    return { registeredUsers, activeUsers7d, tasksCreated, tasksCompleted, b2bLeads, generatedAt: new Date() };
  }
}
