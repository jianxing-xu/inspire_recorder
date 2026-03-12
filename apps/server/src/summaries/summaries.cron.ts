import { Injectable, Logger } from '@nestjs/common'
import { Cron } from '@nestjs/schedule'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import { SummariesService } from './summaries.service'
import { User } from '../users/user.entity'

type PeriodType = 'daily' | '3day' | 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly'

@Injectable()
export class SummariesCron {
  private readonly logger = new Logger(SummariesCron.name)

  constructor(
    private readonly summariesService: SummariesService,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>
  ) {}

  private async processUsersForPeriod(periodType: PeriodType, periodStart: Date, periodEnd: Date): Promise<void> {
    const users = await this.userRepo
      .createQueryBuilder('u')
      .where(':period = ANY(u.summarySubscriptions)', { period: periodType })
      .getMany()

    this.logger.log(`Processing ${periodType} summaries for ${users.length} users`)

    for (const user of users) {
      try {
        await this.summariesService.generateSummary(user.id, periodType, periodStart, periodEnd)
      } catch (err) {
        this.logger.error(`Failed to generate ${periodType} summary for user ${user.id}: ${err}`)
      }
    }
  }

  @Cron('0 2 * * *')
  async runDailySummary(): Promise<void> {
    const now = new Date()
    const yesterday = new Date(now)
    yesterday.setDate(yesterday.getDate() - 1)
    const start = new Date(yesterday.setHours(0, 0, 0, 0))
    const end = new Date(yesterday.setHours(23, 59, 59, 999))
    await this.processUsersForPeriod('daily', start, end)
  }

  @Cron('0 3 * * 1')
  async runWeeklySummary(): Promise<void> {
    const now = new Date()
    const monday = new Date(now)
    monday.setDate(monday.getDate() - 7)
    monday.setHours(0, 0, 0, 0)
    const sunday = new Date(monday)
    sunday.setDate(sunday.getDate() + 6)
    sunday.setHours(23, 59, 59, 999)
    await this.processUsersForPeriod('weekly', monday, sunday)
  }

  @Cron('0 3 1,15 * *')
  async runBiweeklySummary(): Promise<void> {
    const now = new Date()
    const end = new Date(now)
    end.setHours(0, 0, 0, 0)
    const start = new Date(end)
    start.setDate(start.getDate() - 14)
    await this.processUsersForPeriod('biweekly', start, end)
  }

  @Cron('0 4 1 * *')
  async runMonthlySummary(): Promise<void> {
    const now = new Date()
    const start = new Date(now.getFullYear(), now.getMonth() - 1, 1)
    const end = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59, 999)
    await this.processUsersForPeriod('monthly', start, end)
  }

  @Cron('0 4 1 1,4,7,10 *')
  async runQuarterlySummary(): Promise<void> {
    const now = new Date()
    const quarterMonth = Math.floor(now.getMonth() / 3) * 3
    const start = new Date(now.getFullYear(), quarterMonth - 3, 1)
    const end = new Date(now.getFullYear(), quarterMonth, 0, 23, 59, 59, 999)
    await this.processUsersForPeriod('quarterly', start, end)
  }

  @Cron('0 5 1 1 *')
  async runYearlySummary(): Promise<void> {
    const now = new Date()
    const start = new Date(now.getFullYear() - 1, 0, 1)
    const end = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59, 999)
    await this.processUsersForPeriod('yearly', start, end)
  }
}
