import { Injectable } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository, MoreThan } from 'typeorm'
import { RecordEntity } from './record.entity'

@Injectable()
export class RecordsService {
  constructor(
    @InjectRepository(RecordEntity)
    private readonly repo: Repository<RecordEntity>
  ) {}

  async findAll(userId: string, options: {
    limit?: number
    offset?: number
    since?: Date
    keyword?: string
    periodStart?: Date
    periodEnd?: Date
  } = {}) {
    const query = this.repo.createQueryBuilder('r')
      .where('r.userId = :userId', { userId })
      .andWhere('r.is_deleted = false')
      .orderBy('r.created_at', 'DESC')
      .take(options.limit ?? 100)
      .skip(options.offset ?? 0)

    if (options.since) {
      query.andWhere('r.updated_at > :since', { since: options.since })
    }
    if (options.periodStart) {
      query.andWhere('r.created_at >= :start', { start: options.periodStart })
    }
    if (options.periodEnd) {
      query.andWhere('r.created_at <= :end', { end: options.periodEnd })
    }
    if (options.keyword) {
      query.andWhere(
        '(r.content ILIKE :kw OR r.summary ILIKE :kw)',
        { kw: `%${options.keyword}%` }
      )
    }

    return query.getMany()
  }

  async findOne(id: string, userId: string) {
    return this.repo.findOne({ where: { id, userId } })
  }

  async upsert(data: Partial<RecordEntity> & { id: string; userId: string }) {
    const existing = await this.repo.findOne({ where: { id: data.id } })

    if (existing) {
      // Conflict resolution: manual > auto
      if (
        data.edit_source === 'auto' &&
        existing.edit_source === 'manual' &&
        data.updated_at &&
        existing.updated_at > new Date(data.updated_at as unknown as string)
      ) {
        return existing
      }
      await this.repo.update(data.id, { ...data, userId: data.userId })
      return this.repo.findOne({ where: { id: data.id } })
    } else {
      const record = this.repo.create({ ...data })
      return this.repo.save(record)
    }
  }

  async delete(id: string, userId: string) {
    await this.repo.update({ id, userId }, { is_deleted: true })
  }

  async findSince(userId: string, since: Date) {
    return this.repo.find({
      where: { userId, updated_at: MoreThan(since) }
    })
  }
}
