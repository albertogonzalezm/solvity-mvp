import { Column, CreateDateColumn, Entity, PrimaryGeneratedColumn } from 'typeorm';

/** Solicitud de diagnóstico B2B enviada desde la pestaña Planes. */
export const LEAD_STATUSES = ['nuevo', 'contactado', 'propuesta_enviada', 'ganado', 'perdido'] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

@Entity('b2b_leads')
export class B2bLead {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 200 })
  company: string;

  @Column({ type: 'varchar', length: 50 })
  employees: string;

  @Column({ type: 'text' })
  process: string;

  @Column({ type: 'varchar', length: 200 })
  name: string;

  @Column({ type: 'varchar', length: 200 })
  email: string;

  @Column({ type: 'varchar', length: 50 })
  whatsapp: string;

  @Column({ type: 'varchar', length: 30, default: 'nuevo' })
  status: LeadStatus;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;
}
