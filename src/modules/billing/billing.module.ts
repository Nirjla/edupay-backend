import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { FeeStructureEntity } from './entities/fee-structure.entity';
import { FeeStructureService } from './fee-structure.service';
import { FeeStructureController } from './fee-structure.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([FeeStructureEntity]), AuditModule],
  providers: [FeeStructureService],
  controllers: [FeeStructureController],
  exports: [FeeStructureService],
})
export class BillingModule {}
