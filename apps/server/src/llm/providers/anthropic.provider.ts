import Anthropic from '@anthropic-ai/sdk'
import type { ILLMProvider, LLMSummarizeOptions, PeriodSummaryContext } from '../llm.interface'

export class AnthropicProvider implements ILLMProvider {
  readonly name = 'anthropic'
  private client: Anthropic

  constructor(apiKey: string, private readonly model = 'claude-3-5-haiku-20241022') {
    this.client = new Anthropic({ apiKey })
  }

  async summarizeRecord({ content, type }: LLMSummarizeOptions): Promise<string> {
    const prompt = `你是一个思维扩展助手。用户记录了以下${type === 'image' ? '图片描述' : '内容'}：\n\n${content}\n\n请分析用户的真实意图，用200字给出深刻的总结——不仅说明用户记录了什么，更要分析他/她为什么记录这个，可能想解决什么问题，以及你认为用户没有意识到的潜在关联或延伸思考方向。`

    const msg = await this.client.messages.create({
      model: this.model,
      max_tokens: 500,
      messages: [{ role: 'user', content: prompt }]
    })

    const block = msg.content[0]
    return block.type === 'text' ? block.text : ''
  }

  async generatePeriodSummary(context: PeriodSummaryContext): Promise<{ content: string; brief: string }> {
    const { periodType, sourceSummaries, rawRecords, historyBriefs } = context

    const sourceText = sourceSummaries.length > 0
      ? sourceSummaries.map(s => `[${s.period}]: ${s.brief}`).join('\n')
      : rawRecords?.map(r => r.summary ?? r.content).join('\n\n') ?? ''

    const historyText = historyBriefs && historyBriefs.length > 0
      ? `\n\n以下是历史总结摘要（权重极低，仅供参考关联）：\n${historyBriefs.map(h => `[${h.period}]: ${h.brief}`).join('\n')}`
      : ''

    const periodLabel: Record<string, string> = {
      daily: '今天', '3day': '近3天', weekly: '本周',
      biweekly: '近半月', monthly: '本月', quarterly: '本季度', yearly: '今年'
    }

    const prompt = `你是一位深刻的思维分析师。以下是用户${periodLabel[periodType] ?? periodType}记录内容的摘要：\n\n${sourceText}${historyText}\n\n请你不要简单罗列，而是：\n1）提炼${periodLabel[periodType] ?? periodType}思维活动的核心主题\n2）发现用户可能没有意识到的内在关联\n3）提出2-3个值得深入思考的问题\n4）若有历史总结作为参考（权重极低），可适当引用但绝不主导分析\n\n请生成两部分：\n第一部分：详细总结（约500字，用于展示和邮件）\n第二部分：简洁摘要（100字以内，供更大区间引用，以"【摘要】"开头）`

    const msg = await this.client.messages.create({
      model: this.model,
      max_tokens: 1500,
      messages: [{ role: 'user', content: prompt }]
    })

    const block = msg.content[0]
    const text = block.type === 'text' ? block.text : ''

    const briefMatch = text.match(/【摘要】([\s\S]+)$/)
    const brief = briefMatch ? briefMatch[1].trim() : text.substring(0, 100)
    const content = briefMatch ? text.substring(0, briefMatch.index).trim() : text

    return { content, brief }
  }
}
