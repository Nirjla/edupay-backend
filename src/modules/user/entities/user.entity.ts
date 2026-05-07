import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn,
  OneToOne, OneToMany, Index,
} from 'typeorm';
import { RefreshTokenEntity } from './refresh-token.entity';
import { AuditLogEntity } from '../../audit/entities/audit-log.entity';
import { StudentEntity } from '../../student/entities/student.entity';

export enum UserRole {
  SUPER_ADMIN = 'SUPER_ADMIN',
  ACCOUNTS_STAFF = 'ACCOUNTS_STAFF',
  STUDENT = 'STUDENT',
}

@Entity('users')
export class UserEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ unique: true, length: 255 })
  @Index()
  email: string;

  @Column({ name: 'password_hash' })
  passwordHash: string;

  @Column({ name: 'full_name', length: 120 })
  fullName: string;

  @Column({ type: 'enum', enum: UserRole })
  @Index()
  role: UserRole;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @Column({ name: 'last_login_at', type: 'timestamptz', nullable: true })
  lastLoginAt: Date | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @OneToOne(() => StudentEntity, (s) => s.user, { nullable: true })
  student?: StudentEntity;

  @OneToMany(() => RefreshTokenEntity, (rt) => rt.user)
  refreshTokens: RefreshTokenEntity[];

  @OneToMany(() => AuditLogEntity, (al) => al.actor)
  auditLogs: AuditLogEntity[];
}
