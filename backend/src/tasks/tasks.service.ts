import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Brackets, Repository } from 'typeorm';
import { dayBounds, weekBounds } from '../common/time';
import { Task, TaskPriority, TaskStatus } from './task.entity';

export type TaskFilter = 'hoy' | 'semana' | 'pendientes' | 'todas';
export const TASK_FILTERS: TaskFilter[] = ['hoy', 'semana', 'pendientes', 'todas'];

export interface TaskInput {
  title: string;
  description?: string | null;
  priority?: TaskPriority;
  dueAt?: Date | null;
  remindAt?: Date | null;
}

export interface TaskPatch extends Partial<TaskInput> {
  status?: TaskStatus;
}

@Injectable()
export class TasksService {
  constructor(@InjectRepository(Task) private readonly repo: Repository<Task>) {}

  /**
   * - hoy: vencen hoy (hechas o no) + pendientes atrasadas.
   * - semana: vencen esta semana (lunes a domingo) + pendientes atrasadas.
   * - pendientes: todas las no hechas.
   */
  async list(userId: string, filter: TaskFilter = 'todas', timeZone?: string): Promise<Task[]> {
    const qb = this.repo.createQueryBuilder('t').where('t.user_id = :userId', { userId });

    if (filter === 'pendientes') {
      qb.andWhere("t.status = 'pendiente'");
    } else if (filter === 'hoy' || filter === 'semana') {
      const { start, end } = filter === 'hoy' ? dayBounds(timeZone) : weekBounds(timeZone);
      qb.andWhere(
        new Brackets((w) => {
          w.where('t.due_at >= :start AND t.due_at < :end', { start, end }).orWhere(
            "t.status = 'pendiente' AND t.due_at < :start",
            { start },
          );
        }),
      );
    }

    return qb
      .orderBy('t.status', 'DESC') // 'pendiente' antes que 'hecha'
      .addOrderBy('t.due_at', 'ASC', 'NULLS LAST')
      .addOrderBy('t.created_at', 'ASC')
      .getMany();
  }

  async create(userId: string, input: TaskInput): Promise<Task> {
    this.assertReminderNotPast(input.remindAt);
    const task = this.repo.create({
      userId,
      title: input.title.trim(),
      description: input.description?.trim() || null,
      priority: input.priority ?? 'media',
      dueAt: input.dueAt ?? null,
      remindAt: input.remindAt ?? null,
    });
    return this.repo.save(task);
  }

  async update(userId: string, id: string, patch: TaskPatch): Promise<Task> {
    const task = await this.getOwned(userId, id);

    if (patch.title !== undefined) task.title = patch.title.trim();
    if (patch.description !== undefined) task.description = patch.description?.trim() || null;
    if (patch.priority !== undefined) task.priority = patch.priority;
    if (patch.dueAt !== undefined) task.dueAt = patch.dueAt;
    if (patch.remindAt !== undefined) {
      const changed = patch.remindAt?.getTime() !== task.remindAt?.getTime();
      if (changed) {
        this.assertReminderNotPast(patch.remindAt);
        task.remindAt = patch.remindAt;
        // Nuevo recordatorio: debe poder enviarse otra vez.
        task.remindedAt = null;
      }
    }
    if (patch.status !== undefined && patch.status !== task.status) {
      task.status = patch.status;
      task.completedAt = patch.status === 'hecha' ? new Date() : null;
    }

    return this.repo.save(task);
  }

  complete(userId: string, id: string): Promise<Task> {
    return this.update(userId, id, { status: 'hecha' });
  }

  async remove(userId: string, id: string): Promise<void> {
    const task = await this.getOwned(userId, id);
    await this.repo.remove(task);
  }

  private async getOwned(userId: string, id: string): Promise<Task> {
    // Un id que no es UUID haría fallar a Postgres con un 500; se trata como "no existe".
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id);
    const task = isUuid ? await this.repo.findOne({ where: { id, userId } }) : null;
    if (!task) throw new NotFoundException('La tarea no existe.');
    return task;
  }

  private assertReminderNotPast(remindAt?: Date | null): void {
    if (remindAt && remindAt.getTime() < Date.now()) {
      throw new BadRequestException('La hora del recordatorio ya pasó.');
    }
  }
}
