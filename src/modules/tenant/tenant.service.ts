import { Injectable, ConflictException, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere } from 'typeorm';
import { TenantEntity } from './entities/tenant.entity';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { ListTenantsDto } from './dto/list-tenants.dto';

@Injectable()
export class TenantService {
  constructor(
    @InjectRepository(TenantEntity) private readonly repo: Repository<TenantEntity>,
  ) {}

  async create(dto: CreateTenantDto): Promise<TenantEntity> {
    const dup = await this.repo.findOne({ where: [{ code: dto.code }, { subdomain: dto.subdomain }] });
    if (dup) throw new ConflictException('Tenant code or subdomain already exists');
    const tenant = this.repo.create({
      name: dto.name,
      code: dto.code,
      subdomain: dto.subdomain,
      contactEmail: dto.contactEmail,
      settings: (dto.settings as object) ?? {},
      isActive: dto.isActive ?? true,
    });
    return this.repo.save(tenant);
  }

  async list(q: ListTenantsDto) {
    const page = q.page ?? 1;
    const limit = q.limit ?? 20;
    const where: FindOptionsWhere<TenantEntity> = {};
    if (q.code) where.code = q.code;
    if (q.isActive !== undefined) where.isActive = q.isActive === 'true';
    const [data, total] = await this.repo.findAndCount({
      where, skip: (page - 1) * limit, take: limit, order: { createdAt: 'DESC' },
    });
    return { data, total, page, limit };
  }

  async getById(id: string): Promise<TenantEntity> {
    const t = await this.repo.findOne({ where: { id } });
    if (!t) throw new NotFoundException('Tenant not found');
    return t;
  }

  async getByCode(code: string): Promise<TenantEntity> {
    const t = await this.repo.findOne({ where: { code } });
    if (!t) throw new NotFoundException('Tenant not found');
    return t;
  }

  async update(id: string, dto: UpdateTenantDto): Promise<TenantEntity> {
    const t = await this.getById(id);
    Object.assign(t, {
      name: dto.name ?? t.name,
      contactEmail: dto.contactEmail ?? t.contactEmail,
      settings: dto.settings !== undefined ? (dto.settings as object) : t.settings,
      isActive: dto.isActive ?? t.isActive,
    });
    return this.repo.save(t);
  }
}
