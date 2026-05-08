import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere } from 'typeorm';
import { FeeStructureEntity } from './entities/fee-structure.entity';
import { CreateFeeStructureDto } from './dto/create-fee-structure.dto';
import { UpdateFeeStructureDto } from './dto/update-fee-structure.dto';
import { ListFeeStructuresDto } from './dto/list-fee-structures.dto';

@Injectable()
export class FeeStructureService {
  constructor(
    @InjectRepository(FeeStructureEntity)
    private readonly repo: Repository<FeeStructureEntity>,
  ) {}

  private computeTotal(items: { amount: number }[]): string {
    const total = items.reduce((sum, i) => sum + i.amount, 0);
    return total.toFixed(2);
  }

  async create(dto: CreateFeeStructureDto, tenantId: string): Promise<FeeStructureEntity> {
    const existing = await this.repo.findOne({
      where: { tenantId, program: dto.program, semester: dto.semester, academicYear: dto.academicYear },
    });
    if (existing) {
      throw new ConflictException(
        `Fee structure already exists for ${dto.program} sem ${dto.semester} ${dto.academicYear}`,
      );
    }
    const entity = this.repo.create({
      tenantId,
      program: dto.program,
      semester: dto.semester,
      academicYear: dto.academicYear,
      items: dto.items,
      totalAmount: this.computeTotal(dto.items),
      isActive: dto.isActive ?? true,
    });
    return this.repo.save(entity);
  }

  async list(query: ListFeeStructuresDto, tenantId: string) {
    const where: FindOptionsWhere<FeeStructureEntity> = { tenantId };
    if (query.program) where.program = query.program;
    if (query.semester !== undefined) where.semester = query.semester;
    if (query.academicYear) where.academicYear = query.academicYear;
    if (query.isActive !== undefined) where.isActive = query.isActive === 'true';

    const [items, total] = await this.repo.findAndCount({
      where,
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      order: { createdAt: 'DESC' },
    });
    return { items, total, page: query.page, limit: query.limit };
  }

  async getById(id: string, tenantId: string): Promise<FeeStructureEntity> {
    const entity = await this.repo.findOne({ where: { id, tenantId } });
    if (!entity) throw new NotFoundException('Fee structure not found');
    return entity;
  }

  async update(id: string, dto: UpdateFeeStructureDto, tenantId: string): Promise<FeeStructureEntity> {
    const entity = await this.getById(id, tenantId);
    if (dto.program !== undefined) entity.program = dto.program;
    if (dto.semester !== undefined) entity.semester = dto.semester;
    if (dto.academicYear !== undefined) entity.academicYear = dto.academicYear;
    if (dto.items !== undefined) {
      entity.items = dto.items;
      entity.totalAmount = this.computeTotal(dto.items);
    }
    if (dto.isActive !== undefined) entity.isActive = dto.isActive;
    return this.repo.save(entity);
  }
}
