import { Injectable, Logger } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import * as nodemailer from 'nodemailer'
import type { Transporter } from 'nodemailer'

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name)
  private transporter: Transporter

  constructor(private readonly config: ConfigService) {
    this.transporter = nodemailer.createTransport({
      host: config.get<string>('SMTP_HOST') ?? 'smtp.gmail.com',
      port: config.get<number>('SMTP_PORT') ?? 587,
      secure: false,
      auth: {
        user: config.get<string>('SMTP_USER'),
        pass: config.get<string>('SMTP_PASS')
      }
    })
  }

  async sendSummaryEmail(params: {
    to: string
    periodType: string
    periodLabel: string
    content: string
    brief: string
  }): Promise<void> {
    const { to, periodLabel, content, brief } = params

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #333; }
          h1 { color: #4f46e5; font-size: 20px; }
          .brief { background: #f0f4ff; border-left: 3px solid #4f46e5; padding: 12px 16px; border-radius: 4px; margin: 16px 0; font-size: 14px; color: #555; }
          .content { line-height: 1.8; font-size: 15px; white-space: pre-wrap; }
          .footer { margin-top: 32px; font-size: 12px; color: #999; border-top: 1px solid #eee; padding-top: 16px; }
        </style>
      </head>
      <body>
        <h1>⚡ Inspire Recorder — ${periodLabel}总结</h1>
        <div class="brief">
          <strong>摘要：</strong>${brief}
        </div>
        <div class="content">${content}</div>
        <div class="footer">
          <p>由 Inspire Recorder 自动生成 · ${new Date().toLocaleDateString('zh-CN')}</p>
        </div>
      </body>
      </html>
    `

    try {
      await this.transporter.sendMail({
        from: `"Inspire Recorder" <${this.config.get('SMTP_USER')}>`,
        to,
        subject: `⚡ ${periodLabel}思维总结 — ${new Date().toLocaleDateString('zh-CN')}`,
        html
      })
      this.logger.log(`Summary email sent to ${to}`)
    } catch (err) {
      this.logger.error(`Failed to send email to ${to}: ${err}`)
      throw err
    }
  }
}
