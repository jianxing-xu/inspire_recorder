import { Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { TypeOrmModule } from '@nestjs/typeorm'
import { ScheduleModule } from '@nestjs/schedule'
import { AuthModule } from './auth/auth.module'
import { RecordsModule } from './records/records.module'
import { LlmModule } from './llm/llm.module'
import { SyncModule } from './sync/sync.module'
import { SummariesModule } from './summaries/summaries.module'
import { EmailModule } from './email/email.module'
import { UploadModule } from './upload/upload.module'
import { UsersModule } from './users/users.module'

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    TypeOrmModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        type: 'better-sqlite3',
        database: config.get<string>('DATABASE_PATH') ?? 'data/server.db',
        autoLoadEntities: true,
        synchronize: process.env.NODE_ENV !== 'production',
        logging: process.env.NODE_ENV === 'development'
      })
    }),
    ScheduleModule.forRoot(),
    AuthModule,
    RecordsModule,
    LlmModule,
    SyncModule,
    SummariesModule,
    EmailModule,
    UploadModule,
    UsersModule
  ]
})
export class AppModule {}
