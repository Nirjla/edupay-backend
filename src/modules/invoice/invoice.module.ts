import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { InvoiceEntity } from './entities/invoice.entity';
import { StudentEntity } from '../student/entities/student.entity';
import { FeeStructureEntity } from '../billing/entities/fee-structure.entity';
import { InvoiceService } from './invoice.service';
import { InvoiceNumberService } from './invoice-number.service';
import { InvoiceController } from './invoice.controller';
import { AuditModule } from '../audit/audit.module';
import { TenantModule } from '../tenant/tenant.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([InvoiceEntity, StudentEntity, FeeStructureEntity]),
    AuditModule,
    TenantModule,
  ],
  providers: [InvoiceService, InvoiceNumberService],
  controllers: [InvoiceController],
  exports: [InvoiceService],
})
export class InvoiceModule {}
