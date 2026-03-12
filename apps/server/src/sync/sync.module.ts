import { Module } from '@nestjs/common'
import { SyncController } from './sync.controller'
import { RecordsModule } from '../records/records.module'

@Module({
  imports: [RecordsModule],
  controllers: [SyncController]
})
export class SyncModule {}
