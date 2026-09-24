import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { B2bLead } from './b2b-lead.entity';
import { LeadsController } from './leads.controller';

@Module({
  imports: [TypeOrmModule.forFeature([B2bLead])],
  controllers: [LeadsController],
})
export class LeadsModule {}
