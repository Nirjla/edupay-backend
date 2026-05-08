import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere, QueryDeepPartialEntity } from 'typeorm';
import { StudentEntity } from './entities/student.entity';

@Injectable()
export class StudentRepository {
  constructor(
    @InjectRepository(StudentEntity)
    private readonly repo: Repository<StudentEntity>,
  ) {}

  async list(where: FindOptionsWhere<StudentEntity>, page: number, limit: number) {
    const [items, total] = await this.repo.findAndCount({
      where,
      relations: { user: true },
      select: {
        id: true, rollNumber: true, program: true, department: true,
        semester: true, yearOfAdmission: true, status: true, scholarshipPct: true,
        createdAt: true, updatedAt: true,
        user: { id: true, email: true, fullName: true, isActive: true },
      },
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });
    return { items, total };
  }

  findById(id: string, tenantId?: string) {
    const where: FindOptionsWhere<StudentEntity> = { id };
    if (tenantId !== undefined) where.tenantId = tenantId;
    return this.repo.findOne({
      where,
      relations: { user: true },
      select: {
        id: true, rollNumber: true, program: true, department: true,
        semester: true, yearOfAdmission: true, status: true, scholarshipPct: true,
        createdAt: true, updatedAt: true,
        user: { id: true, email: true, fullName: true, isActive: true },
      },
    });
  }

  update(id: string, data: QueryDeepPartialEntity<StudentEntity>) {
    return this.repo.update(id, data);
  }
}
