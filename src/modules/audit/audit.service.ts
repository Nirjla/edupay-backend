import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere } from 'typeorm';
import { AuditLogEntity } from './entities/audit-log.entity';
import { ListAuditLogsDto } from './dto/list-audit-logs.dto';

interface RecordArgs {
  actorId?: string;
  tenantId?: string | null;
  action: string;
  resource: string;
  resourceId?: string;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLogEntity)
    private readonly repo: Repository<AuditLogEntity>,
  ) {}

  async record(args: RecordArgs): Promise<void> {
    const log = this.repo.create({
      actorId: args.actorId ?? null,
      tenantId: args.tenantId ?? null,
      action: args.action,
      resource: args.resource,
      resourceId: args.resourceId ?? null,
      metadata: args.metadata ?? null,
      ipAddress: args.ipAddress ?? null,
      userAgent: args.userAgent ?? null,
    });
    await this.repo.save(log);
  }

  async list(query: ListAuditLogsDto, tenantId: string | null) {
    const where: FindOptionsWhere<AuditLogEntity> = {};
    if (tenantId !== null) where.tenantId = tenantId;
    if (query.resource) where.resource = query.resource;
    const [items, total] = await this.repo.findAndCount({
      where,
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      order: { createdAt: 'DESC' },
    });
    return { items, total, page: query.page, limit: query.limit };
  }
}
