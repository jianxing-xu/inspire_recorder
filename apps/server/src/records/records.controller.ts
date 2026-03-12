import { Controller, Get, Post, Patch, Delete, Param, Body, Query, UseGuards } from '@nestjs/common'
import { RecordsService } from './records.service'
import { JwtAuthGuard } from '../common/jwt.guard'
import { CurrentUser } from '../common/current-user.decorator'
import { User } from '../users/user.entity'

@Controller('records')
@UseGuards(JwtAuthGuard)
export class RecordsController {
  constructor(private readonly recordsService: RecordsService) {}

  @Get()
  findAll(
    @CurrentUser() user: User,
    @Query('limit') limit?: string,
    @Query('offset') offset?: string,
    @Query('keyword') keyword?: string
  ) {
    return this.recordsService.findAll(user.id, {
      limit: limit ? parseInt(limit) : undefined,
      offset: offset ? parseInt(offset) : undefined,
      keyword
    })
  }

  @Get(':id')
  findOne(@Param('id') id: string, @CurrentUser() user: User) {
    return this.recordsService.findOne(id, user.id)
  }

  @Post()
  create(@Body() body: Partial<import('./record.entity').RecordEntity> & { id: string }, @CurrentUser() user: User) {
    return this.recordsService.upsert({ ...body, userId: user.id })
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() body: Partial<import('./record.entity').RecordEntity>, @CurrentUser() user: User) {
    return this.recordsService.upsert({ ...body, id, userId: user.id })
  }

  @Delete(':id')
  delete(@Param('id') id: string, @CurrentUser() user: User) {
    return this.recordsService.delete(id, user.id)
  }
}
