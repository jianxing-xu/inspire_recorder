import OpenAI from 'openai'
import type { ILLMProvider, LLMSummarizeOptions, PeriodSummaryContext } from '../llm.interface'

export class OpenAIProvider implements ILLMProvider {
  readonly name = 'openai'
  private client: OpenAI

  constructor(apiKey: string, baseURL?: string, private readonly model = 'gpt-4o-mini') {
    this.client = new OpenAI({ apiKey, baseURL })
  }

  async summarizeRecord({ content, type }: LLMSummarizeOptions): Promise<string> {
    const prompt = `你是一个思维扩展助手。用户记录了以下${type === 'image' ? '图片描述' : '内容'}：\n\n${content}\n\n请分析用户的真实意图，用200字给出深刻的总结——不仅说明用户记录了什么，更要分析他/她为什么记录这个，可能想解决什么问题，以及你认为用户没有意识到的潜在关联或延伸思考方向。`

    const res = await this.client.chat.completions.create({
      model: this.model,
      max_tokens: 500,
      messages: [{ role: 'user', content: prompt }]
    })

    return res.choices[0]?.message?.content ?? ''
  }

  async generatePeriodSummary(context: PeriodSummaryContext): Promise<{ content: string; brief: string }> {
    const { periodType, sourceSummaries, rawRecords } = context

    const sourceText = sourceSummaries.length > 0
      ? sourceSummaries.map(s => `[${s.period}]: ${s.brief}`).join('\n')
      : rawRecords?.map(r => r.summary ?? r.content).join('\n\n') ?? ''

    const prompt = `你是一位深刻的思维分析师。以下是用户${periodType}的内容摘要：\n\n${sourceText}\n\n请生成两部分：\n第一部分：详细总结（约500字）\n第二部分：简洁摘要（100字以内，以"【摘要】"开头）`

    const res = await this.client.chat.completions.create({
      model: this.model,
      max_tokens: 1500,
      messages: [{ role: 'user', content: prompt }]
    })

    const text = res.choices[0]?.message?.content ?? ''
    const briefMatch = text.match(/【摘要】([\s\S]+)$/)
    const brief = briefMatch ? briefMatch[1].trim() : text.substring(0, 100)
    const content = briefMatch ? text.substring(0, briefMatch.index).trim() : text

    return { content, brief }
  }
}
