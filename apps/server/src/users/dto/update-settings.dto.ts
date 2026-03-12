import { IsEmail, IsOptional, IsArray, IsString, IsIn } from 'class-validator'

export type PeriodType = 'daily' | '3day' | 'weekly' | 'biweekly' | 'monthly' | 'quarterly' | 'yearly'

const VALID_PERIODS: PeriodType[] = ['daily', '3day', 'weekly', 'biweekly', 'monthly', 'quarterly', 'yearly']

export class UpdateSettingsDto {
  @IsOptional()
  @IsEmail()
  userEmail?: string

  @IsOptional()
  llmConfig?: {
    provider: string
    apiKey: string
    baseUrl?: string
    model?: string
  }

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @IsIn(VALID_PERIODS, { each: true })
  summarySubscriptions?: PeriodType[]
}
