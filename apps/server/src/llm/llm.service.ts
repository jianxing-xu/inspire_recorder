import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { AnthropicProvider } from './providers/anthropic.provider'
import { OpenAIProvider } from './providers/openai.provider'
import type { ILLMProvider, LLMSummarizeOptions, PeriodSummaryContext } from './llm.interface'
import type { User } from '../users/user.entity'

const TIMEOUT_MS = 30000

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`LLM timeout after ${ms}ms`)), ms)
    )
  ])
}

@Injectable()
export class LlmService {
  private readonly logger = new Logger(LlmService.name)
  private defaultPrimary: ILLMProvider | null = null
  private defaultFallback: ILLMProvider | null = null

  constructor(private readonly config: ConfigService) {
    const anthropicKey = config.get<string>('ANTHROPIC_API_KEY')
    const openaiKey = config.get<string>('OPENAI_API_KEY')

    if (anthropicKey) {
      this.defaultPrimary = new AnthropicProvider(anthropicKey)
    }
    if (openaiKey) {
      this.defaultFallback = new OpenAIProvider(openaiKey)
    }
    if (!this.defaultPrimary && this.defaultFallback) {
      this.defaultPrimary = this.defaultFallback
      this.defaultFallback = null
    }
  }

  private getProviders(user?: User): { primary: ILLMProvider | null; fallback: ILLMProvider | null } {
    if (user?.llmConfig?.apiKey) {
      const { provider, apiKey, baseUrl, model } = user.llmConfig
      let userProvider: ILLMProvider
      if (provider === 'openai' || provider === 'custom') {
        userProvider = new OpenAIProvider(apiKey, baseUrl, model)
      } else {
        userProvider = new AnthropicProvider(apiKey, model)
      }
      return { primary: userProvider, fallback: this.defaultPrimary }
    }
    return { primary: this.defaultPrimary, fallback: this.defaultFallback }
  }

  async summarizeRecord(options: LLMSummarizeOptions, user?: User): Promise<string> {
    const { primary, fallback } = this.getProviders(user)
    if (!primary) throw new Error('No LLM provider configured')

    try {
      return await withTimeout(primary.summarizeRecord(options), TIMEOUT_MS)
    } catch (err) {
      this.logger.warn(`Primary LLM failed: ${err}. Trying fallback...`)
      if (fallback) {
        return withTimeout(fallback.summarizeRecord(options), TIMEOUT_MS)
      }
      throw err
    }
  }

  async generatePeriodSummary(context: PeriodSummaryContext, user?: User): Promise<{ content: string; brief: string }> {
    const { primary, fallback } = this.getProviders(user)
    if (!primary) throw new Error('No LLM provider configured')

    try {
      return await withTimeout(primary.generatePeriodSummary(context), TIMEOUT_MS * 3)
    } catch (err) {
      this.logger.warn(`Primary LLM failed for period summary: ${err}. Trying fallback...`)
      if (fallback) {
        return withTimeout(fallback.generatePeriodSummary(context), TIMEOUT_MS * 3)
      }
      throw err
    }
  }
}
