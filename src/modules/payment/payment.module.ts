import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { HttpModule } from '@nestjs/axios';
import { PaymentEntity } from './entities/payment.entity';
import { InvoiceEntity } from '../invoice/entities/invoice.entity';
import { StudentEntity } from '../student/entities/student.entity';
import { KhaltiService } from './khalti.service';
import { PaymentService } from './payment.service';
import { PaymentController } from './payment.controller';
import { TenantModule } from '../tenant/tenant.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([PaymentEntity, InvoiceEntity, StudentEntity]),
    HttpModule,
    TenantModule,
  ],
  providers: [KhaltiService, PaymentService],
  controllers: [PaymentController],
})
export class PaymentModule {}
