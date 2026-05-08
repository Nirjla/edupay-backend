import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  OneToOne, JoinColumn, Index,
} from 'typeorm';
import { UserEntity } from '../../user/entities/user.entity';

export enum StudentStatus {
  ACTIVE = 'ACTIVE',
  INACTIVE = 'INACTIVE',
  GRADUATED = 'GRADUATED',
  DROPPED = 'DROPPED',
}

@Entity('students')
export class StudentEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'tenant_id', type: 'uuid' })
  @Index()
  tenantId: string;

  @Column({ name: 'user_id', unique: true })
  userId: string;

  @OneToOne(() => UserEntity, (u) => u.student, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: UserEntity;

  @Column({ name: 'roll_number', unique: true, length: 50 })
  @Index()
  rollNumber: string;

  @Column({ length: 80 })
  program: string;

  @Column({ length: 80 })
  @Index()
  department: string;

  @Column({ type: 'int' })
  @Index()
  semester: number;

  @Column({ name: 'year_of_admission', type: 'int' })
  yearOfAdmission: number;

  @Column({ type: 'enum', enum: StudentStatus, default: StudentStatus.ACTIVE })
  @Index()
  status: StudentStatus;

  @Column({ name: 'scholarship_pct', type: 'decimal', precision: 5, scale: 2, default: '0.00' })
  scholarshipPct: string;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
