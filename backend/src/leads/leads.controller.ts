import { Body, Controller, Logger, Post, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { IsEmail, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { Repository } from 'typeorm';
import { escapeHtml, MailService } from '../mail/mail.service';
import { B2bLead } from './b2b-lead.entity';

export class B2bLeadDto {
  @IsString() @MinLength(1) @MaxLength(200)
  company: string;

  @IsString() @MinLength(1) @MaxLength(50)
  employees: string;

  @IsString() @MinLength(1) @MaxLength(2000)
  process: string;

  @IsString() @MinLength(1) @MaxLength(200)
  name: string;

  @IsEmail() @MaxLength(200)
  email: string;

  @IsString()
  @Matches(/^[+\d][\d\s()-]{6,24}$/, { message: 'El WhatsApp no parece un número válido.' })
  whatsapp: string;
}

// Público (se llena sin cuenta), así que el throttler cuenta por IP y es estricto.
@UseGuards(ThrottlerGuard)
@Controller('leads')
export class LeadsController {
  private readonly logger = new Logger(LeadsController.name);
  private readonly notifyTo: string[];

  constructor(
    @InjectRepository(B2bLead) private readonly repo: Repository<B2bLead>,
    private readonly mail: MailService,
    config: ConfigService,
  ) {
    this.notifyTo = (config.get<string>('LEADS_NOTIFY_EMAIL') ?? '')
      .split(',')
      .map((e) => e.trim())
      .filter(Boolean);
    if (this.notifyTo.length === 0) {
      this.logger.warn('LEADS_NOTIFY_EMAIL no está configurada: los leads B2B solo se guardan, no llegan por correo.');
    }
  }

  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  @Post('b2b')
  async create(@Body() dto: B2bLeadDto) {
    const lead = await this.repo.save(this.repo.create({ ...dto, email: dto.email.toLowerCase() }));

    // El lead ya quedó guardado: si el correo falla no se le devuelve error a quien lo envió.
    if (this.notifyTo.length > 0 && this.mail.isConfigured) {
      const row = (label: string, value: string) => `<tr><td><b>${label}</b></td><td>${escapeHtml(value)}</td></tr>`;
      this.mail
        .send(
          this.notifyTo,
          `Nueva reunión B2B solicitada: ${lead.company}`,
          `<table cellpadding="4">${row('Empresa', lead.company)}${row('Empleados', lead.employees)}${row('Proceso a mejorar', lead.process)}${row('Nombre', lead.name)}${row('Correo', lead.email)}${row('WhatsApp', lead.whatsapp)}</table>`,
        )
        .catch((err) => this.logger.error(`No se pudo notificar el lead ${lead.id}: ${err}`));
    }
    return { received: true };
  }
}
