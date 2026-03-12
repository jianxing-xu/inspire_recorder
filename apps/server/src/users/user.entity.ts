import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, UpdateDateColumn } from 'typeorm'

@Entity('users')
export class User {
  @PrimaryGeneratedColumn('uuid')
  id: string

  @Column({ unique: true })
  email: string

  @Column()
  passwordHash: string

  @Column({ default: 'free' })
  level: string  // 'free' | 'pro' | 'enterprise'

  @Column({ type: 'simple-json', nullable: true })
  llmConfig: {
    provider: string
    apiKey: string
    baseUrl?: string
    model?: string
  } | null

  @Column({ type: 'simple-json', default: '[]' })
  summarySubscriptions: string[]

  @Column({ nullable: true })
  userEmail: string  // For receiving summary emails (may differ from login email)

  @CreateDateColumn()
  createdAt: Date

  @UpdateDateColumn()
  updatedAt: Date
}
