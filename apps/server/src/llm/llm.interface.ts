export interface LLMSummarizeOptions {
  content: string
  type: string
  model?: string
}

export interface PeriodSummaryContext {
  periodType: string
  periodStart: Date
  periodEnd: Date
  sourceSummaries: Array<{ brief: string; period: string }>
  rawRecords?: Array<{ content: string; summary?: string }>
  historyBriefs?: Array<{ brief: string; period: string }>
}

export interface ILLMProvider {
  readonly name: string
  summarizeRecord(options: LLMSummarizeOptions): Promise<string>
  generatePeriodSummary(context: PeriodSummaryContext): Promise<{ content: string; brief: string }>
}
