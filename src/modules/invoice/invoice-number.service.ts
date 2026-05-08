import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Like } from 'typeorm';
import { InvoiceEntity } from './entities/invoice.entity';

@Injectable()
export class InvoiceNumberService {
  constructor(
    @InjectRepository(InvoiceEntity) private readonly repo: Repository<InvoiceEntity>,
  ) {}

  async next(tenantId: string, tenantCode: string): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `INV-${tenantCode}-${year}-`;
    const last = await this.repo.findOne({
      where: { tenantId, invoiceNumber: Like(`${prefix}%`) },
      order: { invoiceNumber: 'DESC' },
    });
    let seq = 1;
    if (last) {
      const tail = last.invoiceNumber.slice(prefix.length);
      seq = parseInt(tail, 10) + 1;
    }
    return `${prefix}${String(seq).padStart(6, '0')}`;
  }
}
