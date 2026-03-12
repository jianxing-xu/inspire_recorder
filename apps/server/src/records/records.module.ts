import { Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { RecordEntity } from './record.entity'
import { RecordsService } from './records.service'
import { RecordsController } from './records.controller'

@Module({
  imports: [TypeOrmModule.forFeature([RecordEntity])],
  providers: [RecordsService],
  controllers: [RecordsController],
  exports: [RecordsService]
})
export class RecordsModule {}
