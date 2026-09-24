import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PublicUser } from '../users/users.service';
import { CreateTaskDto, UpdateTaskDto } from './dto/tasks.dto';
import { TASK_FILTERS, TaskFilter, TasksService } from './tasks.service';

const toDate = (v?: string | null): Date | null | undefined =>
  v === undefined ? undefined : v === null ? null : new Date(v);

@UseGuards(JwtAuthGuard, ThrottlerGuard)
@Controller('tasks')
export class TasksController {
  constructor(private readonly tasks: TasksService) {}

  // GET /api/tasks?filter=hoy|semana|pendientes
  @Get()
  async list(@Req() req: { user: PublicUser }, @Query('filter') filter?: string) {
    if (filter && !TASK_FILTERS.includes(filter as TaskFilter)) {
      throw new BadRequestException('Filtro inválido. Usa: hoy, semana o pendientes.');
    }
    return { tasks: await this.tasks.list(req.user.id, filter as TaskFilter | undefined, req.user.timeZone) };
  }

  @Post()
  create(@Req() req: { user: PublicUser }, @Body() dto: CreateTaskDto) {
    return this.tasks.create(req.user.id, {
      ...dto,
      dueAt: toDate(dto.dueAt),
      remindAt: toDate(dto.remindAt),
    });
  }

  @Patch(':id')
  update(@Req() req: { user: PublicUser }, @Param('id') id: string, @Body() dto: UpdateTaskDto) {
    return this.tasks.update(req.user.id, id, {
      ...dto,
      dueAt: toDate(dto.dueAt),
      remindAt: toDate(dto.remindAt),
    });
  }

  @Delete(':id')
  async remove(@Req() req: { user: PublicUser }, @Param('id') id: string) {
    await this.tasks.remove(req.user.id, id);
    return { deleted: true };
  }
}
