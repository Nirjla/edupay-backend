import {
  Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, Index,
} from 'typeorm';

export interface TenantSettings {
  invoicePrefix?: string;
  currency?: string;
  academicYearFormat?: string;
  paymentGateways?: {
    khalti?: { publicKey?: string; secretKey?: string; mode?: 'test' | 'live' };
    esewa?: { merchantId?: string; secretKey?: string };
  };
  branding?: { primaryColor?: string; logoUrl?: string };
}

@Entity('tenants')
export class TenantEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ length: 200 })
  name: string;

  @Column({ unique: true, length: 20 })
  @Index()
  code: string;

  @Column({ unique: true, length: 100 })
  @Index()
  subdomain: string;

  @Column({ name: 'contact_email', length: 255 })
  contactEmail: string;

  @Column({ type: 'jsonb', default: () => "'{}'::jsonb" })
  settings: TenantSettings;

  @Column({ name: 'is_active', default: true })
  isActive: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
