import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { StudentRepository } from './student.repository';
import { CreateStudentDto } from './dto/create-student.dto';
import { UpdateStudentDto } from './dto/update-student.dto';
import { ListStudentsDto } from './dto/list-students.dto';
import { UserRole } from '../user/entities/user.entity';

@Injectable()
export class StudentService {
  constructor(
    private readonly studentRepository: StudentRepository,
    @InjectDataSource() private readonly dataSource: DataSource,
  ) {}

  async create(dto: CreateStudentDto) {
    const qr = this.dataSource.createQueryRunner();
    await qr.connect();
    await qr.startTransaction();
    try {
      const passwordHash = await bcrypt.hash(dto.password, 12);
      const userResult = await qr.query(
        `INSERT INTO users (email, password_hash, full_name, role) VALUES ($1, $2, $3, $4) RETURNING id`,
        [dto.email, passwordHash, dto.fullName, UserRole.STUDENT],
      );
      const userId = userResult[0].id;
      const studentResult = await qr.query(
        `INSERT INTO students (user_id, roll_number, program, department, semester, year_of_admission, scholarship_pct)
         VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
        [userId, dto.rollNumber, dto.program, dto.department, dto.semester, dto.yearOfAdmission, dto.scholarshipPct ?? 0],
      );
      await qr.commitTransaction();
      return this.studentRepository.findById(studentResult[0].id);
    } catch (e: any) {
      await qr.rollbackTransaction();
      if (e?.code === '23505') {
        const detail: string = e.detail ?? '';
        if (detail.includes('roll_number')) throw new ConflictException('Duplicate roll number');
        if (detail.includes('email')) throw new ConflictException('Duplicate email');
        throw new ConflictException('Duplicate unique field');
      }
      throw e;
    } finally {
      await qr.release();
    }
  }

  async list(dto: ListStudentsDto) {
    const where: any = {};
    if (dto.department) where.department = dto.department;
    if (dto.semester) where.semester = dto.semester;
    if (dto.status) where.status = dto.status;
    const { items, total } = await this.studentRepository.list(where, dto.page, dto.limit);
    return { items, total, page: dto.page, limit: dto.limit };
  }

  async getById(id: string) {
    const student = await this.studentRepository.findById(id);
    if (!student) throw new NotFoundException('Student not found');
    return student;
  }

  async update(id: string, dto: UpdateStudentDto) {
    await this.getById(id);
    await this.studentRepository.update(id, dto as any as import('typeorm').QueryDeepPartialEntity<import('./entities/student.entity').StudentEntity>);
    return this.getById(id);
  }
}
