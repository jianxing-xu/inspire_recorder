import { Controller, Post, Body, UseGuards } from '@nestjs/common'
import { IsString } from 'class-validator'
import { LlmService } from './llm.service'
import { RecordsService } from '../records/records.service'
import { JwtAuthGuard } from '../common/jwt.guard'
import { CurrentUser } from '../common/current-user.decorator'
import { User } from '../users/user.entity'

class SummarizeDto {
  @IsString()
  recordId: string

  @IsString()
  content: string

  @IsString()
  type: string
}

@Controller('llm')
@UseGuards(JwtAuthGuard)
export class LlmController {
  constructor(
    private readonly llmService: LlmService,
    private readonly recordsService: RecordsService
  ) {}

  @Post('summarize')
  async summarize(@Body() dto: SummarizeDto, @CurrentUser() user: User) {
    const summary = await this.llmService.summarizeRecord(
      { content: dto.content, type: dto.type },
      user
    )

    await this.recordsService.upsert({
      id: dto.recordId,
      userId: user.id,
      summary,
      llm_status: 'completed',
      is_locked: false,
      edit_source: 'auto'
    })

    return { summary }
  }
}
