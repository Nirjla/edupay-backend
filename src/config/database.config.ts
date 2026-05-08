import { registerAs } from '@nestjs/config';
import { TypeOrmModuleOptions } from '@nestjs/typeorm';
import { UserEntity } from '../modules/user/entities/user.entity';
import { RefreshTokenEntity } from '../modules/user/entities/refresh-token.entity';
import { StudentEntity } from '../modules/student/entities/student.entity';
import { AuditLogEntity } from '../modules/audit/entities/audit-log.entity';
import { FeeStructureEntity } from '../modules/billing/entities/fee-structure.entity';

export default registerAs('database', (): TypeOrmModuleOptions => ({
  type: 'postgres',
  host: process.env.DB_HOST || 'localhost',
  port: parseInt(process.env.DB_PORT || '5432', 10),
  username: process.env.DB_USERNAME || 'edupay',
  password: process.env.DB_PASSWORD || 'edupay',
  database: process.env.DB_NAME || 'edupay',
  entities: [UserEntity, RefreshTokenEntity, StudentEntity, AuditLogEntity, FeeStructureEntity],
  synchronize: process.env.NODE_ENV !== 'production',
  logging: process.env.NODE_ENV === 'development',
  ssl: process.env.NODE_ENV === 'production' ? { rejectUnauthorized: false } : false,
}));
