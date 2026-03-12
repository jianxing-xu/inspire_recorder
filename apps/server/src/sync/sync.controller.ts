import { Controller, Post, Get, Body, Query, UseGuards, Req, Res } from '@nestjs/common'
import type { Request, Response } from 'express'
import { pack, unpack } from 'msgpackr'
import { RecordsService } from '../records/records.service'
import { JwtAuthGuard } from '../common/jwt.guard'
import { CurrentUser } from '../common/current-user.decorator'
import { User } from '../users/user.entity'

@Controller('sync')
@UseGuards(JwtAuthGuard)
export class SyncController {
  constructor(private readonly recordsService: RecordsService) {}

  @Post('push')
  async push(@Req() req: Request, @Res() res: Response, @CurrentUser() user: User) {
    let body: { records: any[]; lastSyncAt: string }

    const contentType = req.headers['content-type'] ?? ''
    if (contentType.includes('application/msgpack')) {
      const chunks: Buffer[] = []
      req.on('data', (c: Buffer) => chunks.push(c))
      await new Promise((resolve) => req.on('end', resolve))
      body = unpack(Buffer.concat(chunks))
    } else {
      body = req.body
    }

    const { records } = body
    const syncedAt = new Date().toISOString()

    for (const record of records) {
      await this.recordsService.upsert({ ...record, userId: user.id })
    }

    const responseData = { syncedAt, count: records.length }

    if (contentType.includes('application/msgpack')) {
      res.setHeader('Content-Type', 'application/msgpack')
      res.send(pack(responseData))
    } else {
      res.json(responseData)
    }
  }

  @Get('pull')
  async pull(@Query('since') since: string, @Res() res: Response, @CurrentUser() user: User, @Req() req: Request) {
    const sinceDate = since ? new Date(since) : new Date(0)
    const records = await this.recordsService.findSince(user.id, sinceDate)
    const syncedAt = new Date().toISOString()

    const responseData = { records, syncedAt }
    const accept = req.headers['accept'] ?? ''

    if (accept.includes('application/msgpack')) {
      res.setHeader('Content-Type', 'application/msgpack')
      res.send(pack(responseData))
    } else {
      res.json(responseData)
    }
  }
}
