import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InvoiceEntity } from './entities/invoice.entity';

@Injectable()
export class InvoiceNumberService {
  constructor(
    @InjectRepository(InvoiceEntity)
    private readonly repo: Repository<InvoiceEntity>,
  ) {}

  async next(): Promise<string> {
    const year = new Date().getFullYear();
    const prefix = `INV-${year}-`;
    const last = await this.repo
      .createQueryBuilder('inv')
      .where('inv.invoice_number LIKE :p', { p: `${prefix}%` })
      .orderBy('inv.invoice_number', 'DESC')
      .limit(1)
      .getOne();

    let nextSeq = 1;
    if (last) {
      const seq = parseInt(last.invoiceNumber.slice(prefix.length), 10);
      nextSeq = seq + 1;
    }
    return `${prefix}${String(nextSeq).padStart(6, '0')}`;
  }
}
