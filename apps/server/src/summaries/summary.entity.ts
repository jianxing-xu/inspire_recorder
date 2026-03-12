import { Entity, Column, PrimaryGeneratedColumn, CreateDateColumn, ManyToOne, JoinColumn } from 'typeorm'
import { User } from '../users/user.entity'

@Entity('summaries')
export class Summary {
  @PrimaryGeneratedColumn('uuid')
  id: string

  @Column()
  userId: string

  @ManyToOne(() => User)
  @JoinColumn({ name: 'userId' })
  user: User

  @Column()
  period_type: string

  @Column({ type: 'datetime' })
  period_start: Date

  @Column({ type: 'datetime' })
  period_end: Date

  @Column({ type: 'text', nullable: true })
  content: string | null

  @Column({ type: 'text', nullable: true })
  brief: string | null

  @Column({ default: 'pending' })
  status: string

  @CreateDateColumn()
  created_at: Date
}
