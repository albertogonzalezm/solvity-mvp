import { Module } from '@nestjs/common';
import { QuotaService } from './quota.service';

// RedisModule es @Global() y ConfigModule es isGlobal, así que no hay que
// importar nada aquí para que QuotaService reciba sus dependencias.
@Module({
  providers: [QuotaService],
  exports: [QuotaService],
})
export class QuotaModule {}
