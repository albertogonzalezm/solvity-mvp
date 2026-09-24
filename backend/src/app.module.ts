import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiModule } from './ai/ai.module';
import { UsersModule } from './users/users.module';
import { AuthModule } from './auth/auth.module';
import { RedisModule } from './redis/redis.module';
import { ConversationsModule } from './conversations/conversations.module';
import { FilesModule } from './files/files.module';
import { TranslationModule } from './translation/translation.module';
import { TranscriptionModule } from './transcription/transcription.module';
import { QuotaModule } from './quota/quota.module';
import { TasksModule } from './tasks/tasks.module';
import { LeadsModule } from './leads/leads.module';
import { AdminModule } from './admin/admin.module';
import { MailModule } from './mail/mail.module';
import { buildDataSourceOptions } from './database.options';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: '.env',
    }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      // El esquema se maneja con migraciones (src/migrations/). La config
      // vive en database.options.ts, compartida con el CLI de TypeORM.
      useFactory: (config: ConfigService) =>
        buildDataSourceOptions(config.get<string>('DATABASE_URL')),
    }),
    // Freno de abuso por ráfagas. El límite general es amplio; los endpoints
    // que cuestan dinero (chat, traducción, subida) lo aprietan con @Throttle.
    // El conteo va por usuario autenticado y, si no hay sesión, por IP.
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 60 }],
      getTracker: (req: Record<string, any>) =>
        req.user?.id ? `user:${req.user.id}` : `ip:${req.ip}`,
      errorMessage: 'Vas muy rápido. Espera un momento antes de volver a intentar.',
    }),
    ScheduleModule.forRoot(),
    RedisModule,
    MailModule,
    UsersModule,
    AuthModule,
    ConversationsModule,
    FilesModule,
    QuotaModule,
    TasksModule,
    LeadsModule,
    AdminModule,
    TranslationModule,
    TranscriptionModule,
    AiModule,
  ],
})
export class AppModule {}
