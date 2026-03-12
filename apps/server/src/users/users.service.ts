import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common'
import { InjectRepository } from '@nestjs/typeorm'
import { Repository } from 'typeorm'
import * as bcrypt from 'bcrypt'
import { User } from './user.entity'
import type { PeriodType } from './dto/update-settings.dto'

@Injectable()
export class UsersService {
  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>
  ) {}

  async findById(id: string): Promise<User | null> {
    return this.userRepo.findOne({ where: { id } })
  }

  async findByEmail(email: string): Promise<User | null> {
    return this.userRepo.findOne({ where: { email } })
  }

  async create(email: string, password: string): Promise<User> {
    const existing = await this.findByEmail(email)
    if (existing) throw new BadRequestException('Email already registered')
    const passwordHash = await bcrypt.hash(password, 10)
    const user = this.userRepo.create({ email, passwordHash })
    return this.userRepo.save(user)
  }

  async validatePassword(user: User, password: string): Promise<boolean> {
    return bcrypt.compare(password, user.passwordHash)
  }

  async updateSettings(userId: string, dto: {
    userEmail?: string
    llmConfig?: User['llmConfig']
    summarySubscriptions?: PeriodType[]
  }): Promise<User> {
    const user = await this.findById(userId)
    if (!user) throw new NotFoundException('User not found')

    if (dto.userEmail !== undefined) user.userEmail = dto.userEmail
    if (dto.llmConfig !== undefined) user.llmConfig = dto.llmConfig
    if (dto.summarySubscriptions !== undefined) {
      const maxSubs = user.level === 'enterprise' ? Infinity : user.level === 'pro' ? 3 : 1
      if (dto.summarySubscriptions.length > maxSubs) {
        throw new BadRequestException(`Your plan allows at most ${maxSubs} summary subscriptions`)
      }
      user.summarySubscriptions = dto.summarySubscriptions
    }
    return this.userRepo.save(user)
  }
}
