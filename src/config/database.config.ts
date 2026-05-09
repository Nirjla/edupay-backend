import { registerAs } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { TenantEntity } from '../modules/tenant/entities/tenant.entity';
import { UserEntity } from '../modules/user/entities/user.entity';
import { RefreshTokenEntity } from '../modules/user/entities/refresh-token.entity';
import { StudentEntity } from '../modules/student/entities/student.entity';
import { AuditLogEntity } from '../modules/audit/entities/audit-log.entity';
import { FeeStructureEntity } from '../modules/billing/entities/fee-structure.entity';
import { InvoiceEntity } from '../modules/invoice/entities/invoice.entity';
import { PaymentEntity } from '../modules/payment/entities/payment.entity';

export default registerAs('database', (): TypeOrmModuleOptions => ({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USERNAME || 'edupay',
  password: process.env.DB_PASSWORD || 'edupay',
  database: process.env.DB_NAME || 'edupay',
  entities: [TenantEntity, UserEntity, RefreshTokenEntity, StudentEntity, AuditLogEntity, FeeStructureEntity, InvoiceEntity, PaymentEntity],
  synchronize: process.env.NODE_ENV !== 'production',
  logging: process.env.NODE_ENV === 'development',
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
}));
