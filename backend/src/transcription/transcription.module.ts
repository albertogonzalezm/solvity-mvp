import { Module } from '@nestjs/common';
import { OpenAiModule } from '../openai/openai.module';
import { QuotaModule } from '../quota/quota.module';
import { TranslationModule } from '../translation/translation.module';
import { TranscriptionController } from './transcription.controller';
import { TranscriptionService } from './transcription.service';

@Module({
  imports: [OpenAiModule, TranslationModule, QuotaModule],
  controllers: [TranscriptionController],
  providers: [TranscriptionService],
})
export class TranscriptionModule {}
