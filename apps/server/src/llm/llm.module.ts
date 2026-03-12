import { Module } from '@nestjs/common'
import { LlmService } from './llm.service'
import { LlmController } from './llm.controller'
import { RecordsModule } from '../records/records.module'

@Module({
  imports: [RecordsModule],
  providers: [LlmService],
  controllers: [LlmController],
  exports: [LlmService]
})
export class LlmModule {}
