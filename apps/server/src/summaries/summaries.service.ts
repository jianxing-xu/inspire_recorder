import { Injectable, Logger } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository, Between } from 'typeorm'
import { Summary } from './summary.entity'
import { LlmService } from '../llm/llm.service'
import { RecordsService } from '../records/records.service'
import { EmailService } from '../email/email.service'
import { UsersService } from '../users/users.service'

type PeriodType = 'daily' | '3day' | 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly'

const PERIOD_LABELS: Record<PeriodType, string> = {
  daily: '每日', '3day': '3日', weekly: '每周',
  biweekly: '半月', monthly: '月度', quarterly: '季度', yearly: '年度'
}

const PARENT_PERIOD: Partial<Record<PeriodType, PeriodType>> = {
  daily: 'weekly',
  weekly: 'biweekly',
  biweekly: 'monthly',
  monthly: 'quarterly',
  quarterly: 'yearly'
}

@Injectable()
export class SummariesService {
  private readonly logger = new Logger(SummariesService.name)

  constructor(
    @InjectRepository(Summary)
    private readonly summaryRepo: Repository<Summary>,
    private readonly llmService: LlmService,
    private readonly recordsService: RecordsService,
    private readonly emailService: EmailService,
    private readonly usersService: UsersService
  ) {}

  async generateForAllSubscribers(periodType: PeriodType, periodStart: Date, periodEnd: Date): Promise<void> {
    this.logger.log(`Generating ${periodType} summaries for period ${periodStart.toISOString()} - ${periodEnd.toISOString()}`)
  }

  async generateSummary(
    userId: string,
    periodType: PeriodType,
    periodStart: Date,
    periodEnd: Date
  ): Promise<Summary> {
    const existing = await this.summaryRepo.findOne({
      where: { userId, period_type: periodType, period_start: periodStart }
    })

    if (existing?.status === 'completed') return existing

    const summary = existing ?? this.summaryRepo.create({
      userId,
      period_type: periodType,
      period_start: periodStart,
      period_end: periodEnd,
      status: 'processing'
    })

    await this.summaryRepo.save(summary)

    try {
      let sourceSummaries: Array<{ brief: string; period: string }> = []
      let rawRecords: Array<{ content: string; summary?: string }> | undefined

      if (periodType === 'daily' || periodType === '3day') {
        const records = await this.recordsService.findAll(userId, {
          periodStart,
          periodEnd,
          limit: 200
        })
        rawRecords = records.map(r => ({
          content: r.content,
          summary: r.summary ?? undefined
        }))
      } else {
        const childPeriod = Object.entries(PARENT_PERIOD).find(([_, parent]) => parent === periodType)?.[0] as PeriodType | undefined
        if (childPeriod) {
          const childSummaries = await this.summaryRepo.find({
            where: {
              userId,
              period_type: childPeriod,
              period_start: Between(periodStart, periodEnd),
              status: 'completed'
            }
          })
          sourceSummaries = childSummaries
            .filter(s => s.brief)
            .map(s => ({ brief: s.brief!, period: s.period_start.toLocaleDateString('zh-CN') }))
        }
      }

      const recentHistory = await this.summaryRepo.find({
        where: { userId, period_type: periodType, status: 'completed' },
        order: { period_start: 'DESC' },
        take: 3
      })
      const historyBriefs = recentHistory
        .filter(s => s.brief)
        .map(s => ({ brief: s.brief!, period: s.period_start.toLocaleDateString('zh-CN') }))

      const user = await this.usersService.findById(userId)
      const result = await this.llmService.generatePeriodSummary({
        periodType,
        periodStart,
        periodEnd,
        sourceSummaries,
        rawRecords,
        historyBriefs
      }, user ?? undefined)

      summary.content = result.content
      summary.brief = result.brief
      summary.status = 'completed'
      await this.summaryRepo.save(summary)

      if (user?.userEmail) {
        await this.emailService.sendSummaryEmail({
          to: user.userEmail,
          periodType,
          periodLabel: PERIOD_LABELS[periodType],
          content: result.content,
          brief: result.brief
        }).catch(err => this.logger.error(`Email send failed: ${err}`))
      }

      return summary
    } catch (err) {
      summary.status = 'failed'
      await this.summaryRepo.save(summary)
      throw err
    }
  }
}
