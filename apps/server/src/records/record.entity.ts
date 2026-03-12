import { Entity, Column, PrimaryColumn, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn } from 'typeorm'
import { User } from '../users/user.entity'

@Entity('records')
export class RecordEntity {
  @PrimaryColumn()
  id: string  // client-generated nanoid

  @Column({ nullable: true })
  userId: string

  @ManyToOne(() => User, { nullable: true })
  @JoinColumn({ name: 'userId' })
  user: User

  @Column('text')
  content: string

  @Column()
  type: string  // 'text' | 'image' | 'screenshot' | 'url'

  @Column({ default: 0 })
  size_bytes: number

  @Column({ default: 5 })
  weight: number

  @Column({ type: 'text', nullable: true })
  summary: string | null

  @Column({ type: 'simple-json', default: '[]' })
  tags: string[]

  @Column({ nullable: true })
  source_app: string | null

  @Column({ nullable: true })
  source_url: string | null

  @Column({ nullable: true })
  image_local_path: string | null

  @Column({ nullable: true })
  image_remote_url: string | null

  @Column({ default: 'auto' })
  edit_source: string

  @Column({ default: 'pending' })
  llm_status: string

  @Column({ default: 'pending' })
  sync_status: string

  @Column({ nullable: true })
  synced_at: Date | null

  @Column({ nullable: true })
  server_id: string | null

  @Column({ default: false })
  is_locked: boolean

  @Column({ default: false })
  is_deleted: boolean

  @CreateDateColumn()
  created_at: Date

  @UpdateDateColumn()
  updated_at: Date
}
