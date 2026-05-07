import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { StudentEntity } from './entities/student.entity';
import { StudentRepository } from './student.repository';
import { StudentService } from './student.service';
import { StudentController } from './student.controller';
import { AuditModule } from '../audit/audit.module';

@Module({
  imports: [TypeOrmModule.forFeature([StudentEntity]), AuditModule],
  providers: [StudentRepository, StudentService],
  controllers: [StudentController],
  exports: [StudentService],
})
export class StudentModule {}
