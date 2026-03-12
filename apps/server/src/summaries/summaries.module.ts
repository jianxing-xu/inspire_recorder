import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { Summary } from './summary.entity'
import { SummariesService } from './summaries.service'
import { SummariesCron } from './summaries.cron'
import { LlmModule } from '../llm/llm.module'
import { RecordsModule } from '../records/records.module'
import { EmailModule } from '../email/email.module'
import { UsersModule } from '../users/users.module'
import { User } from '../users/user.entity'

@Module({
  imports: [
    TypeOrmModule.forFeature([Summary, User]),
    LlmModule,
    RecordsModule,
    EmailModule,
    UsersModule
  ],
  providers: [SummariesService, SummariesCron],
  exports: [SummariesService]
})
export class SummariesModule {}
