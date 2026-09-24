import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { DEFAULT_TIME_ZONE, dayBounds } from '../common/time';
import { escapeHtml, MailService } from '../mail/mail.service';
import { UsersService } from '../users/users.service';
import { Task } from './task.entity';

// Si el servidor estuvo caído más que esto, un recordatorio ya no tiene sentido.
const MAX_REMINDER_AGE_MS = 24 * 60 * 60 * 1000;

const fmt = (d: Date) =>
  new Intl.DateTimeFormat('es-CO', {
    timeZone: DEFAULT_TIME_ZONE,
    dateStyle: 'full',
    timeStyle: 'short',
  }).format(d);

@Injectable()
export class RemindersService {
  private readonly logger = new Logger(RemindersService.name);
  private running = false;

  constructor(
    @InjectRepository(Task) private readonly repo: Repository<Task>,
    private readonly mail: MailService,
    private readonly users: UsersService,
  ) {}

  /** Cada 5 minutos: envía los recordatorios vencidos que aún no se han enviado. */
  @Cron(CronExpression.EVERY_5_MINUTES)
  async sendDueReminders(): Promise<void> {
    if (!this.mail.isConfigured || this.running) return;
    this.running = true;
    try {
      const now = new Date();
      const due = await this.repo
        .createQueryBuilder('t')
        .where("t.status = 'pendiente'")
        .andWhere('t.reminded_at IS NULL')
        .andWhere('t.remind_at <= :now AND t.remind_at > :oldest', {
          now,
          oldest: new Date(now.getTime() - MAX_REMINDER_AGE_MS),
        })
        .getMany();

      for (const task of due) {
        // "Reclamar" la tarea de forma atómica: solo quien logra poner
        // reminded_at envía el correo, así nunca salen dos.
        const claimed = await this.repo
          .createQueryBuilder()
          .update(Task)
          .set({ remindedAt: () => 'now()' })
          .where('id = :id AND reminded_at IS NULL', { id: task.id })
          .execute();
        if (!claimed.affected) continue;

        try {
          const user = await this.users.findById(task.userId);
          if (!user) continue;
          await this.mail.send(user.email, `⏰ Recordatorio: ${task.title}`, this.reminderHtml(task));
        } catch (err) {
          this.logger.error(`No se pudo enviar el recordatorio de ${task.id}: ${err}`);
          // Se libera para reintentar en la próxima ronda.
          await this.repo.update(task.id, { remindedAt: null });
        }
      }
    } finally {
      this.running = false;
    }
  }

  /** 7:00 a. m. (Bogotá): resumen de las tareas pendientes del día. */
  @Cron('0 7 * * *', { timeZone: DEFAULT_TIME_ZONE })
  async sendDailyDigest(): Promise<void> {
    if (!this.mail.isConfigured) return;
    const { start, end } = dayBounds();
    const tasks = await this.repo
      .createQueryBuilder('t')
      .where("t.status = 'pendiente'")
      .andWhere('t.due_at < :end', { end })
      .orderBy('t.due_at', 'ASC')
      .getMany();

    const byUser = new Map<string, Task[]>();
    for (const t of tasks) byUser.set(t.userId, [...(byUser.get(t.userId) ?? []), t]);

    for (const [userId, list] of byUser) {
      try {
        const user = await this.users.findById(userId);
        if (!user) continue;
        const today = list.filter((t) => t.dueAt && t.dueAt >= start);
        const overdue = list.filter((t) => t.dueAt && t.dueAt < start);
        await this.mail.send(user.email, 'Tus pendientes de hoy en SOLVITY', this.digestHtml(today, overdue));
      } catch (err) {
        this.logger.error(`No se pudo enviar el resumen diario a ${userId}: ${err}`);
      }
    }
  }

  private reminderHtml(task: Task): string {
    return `<div style="font-family:sans-serif;max-width:480px">
<h2>⏰ ${escapeHtml(task.title)}</h2>
<p>Prioridad: <b>${task.priority}</b>${task.dueAt ? `<br>Vence: ${fmt(task.dueAt)}` : ''}</p>
${task.description ? `<p>${escapeHtml(task.description)}</p>` : ''}
<p style="color:#666">Recordatorio de SOLVITY.</p></div>`;
  }

  private digestHtml(today: Task[], overdue: Task[]): string {
    const li = (t: Task) =>
      `<li><b>${escapeHtml(t.title)}</b> (${t.priority}${t.dueAt ? `, ${fmt(t.dueAt)}` : ''})</li>`;
    return `<div style="font-family:sans-serif;max-width:480px">
<h2>Tu día en SOLVITY</h2>
${today.length ? `<h3>Para hoy</h3><ul>${today.map(li).join('')}</ul>` : ''}
${overdue.length ? `<h3>Atrasadas</h3><ul>${overdue.map(li).join('')}</ul>` : ''}
</div>`;
  }
}
