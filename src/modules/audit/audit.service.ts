import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere } from 'typeorm';
import { AuditLogEntity } from './entities/audit-log.entity';

interface RecordArgs {
  actorId?: string;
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
      action: args.action,
      resource: args.resource,
      resourceId: args.resourceId ?? null,
      metadata: args.metadata ?? null,
      ipAddress: args.ipAddress ?? null,
      userAgent: args.userAgent ?? null,
    });
    await this.repo.save(log);
  }

  async list(page: number, limit: number, where: FindOptionsWhere<AuditLogEntity>) {
    const [items, total] = await this.repo.findAndCount({
      where,
      skip: (page - 1) * limit,
      take: limit,
      order: { createdAt: 'DESC' },
    });
    return { items, total, page, limit };
  }
}
