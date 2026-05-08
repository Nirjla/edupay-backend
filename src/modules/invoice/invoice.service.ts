import { Injectable, NotFoundException, BadRequestException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, QueryFailedError, LessThanOrEqual, MoreThanOrEqual, FindOptionsWhere } from 'typeorm';
import { InvoiceEntity, InvoiceStatus } from './entities/invoice.entity';
import { InvoiceNumberService } from './invoice-number.service';
import { StudentEntity, StudentStatus } from '../student/entities/student.entity';
import { FeeStructureEntity } from '../billing/entities/fee-structure.entity';
import { TenantService } from '../tenant/tenant.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { BulkCreateInvoiceDto } from './dto/bulk-create-invoice.dto';
import { ListInvoicesDto } from './dto/list-invoices.dto';
import { UpdateInvoiceDto } from './dto/update-invoice.dto';

@Injectable()
export class InvoiceService {
  constructor(
    @InjectRepository(InvoiceEntity)
    private readonly repo: Repository<InvoiceEntity>,
    @InjectRepository(StudentEntity)
    private readonly studentRepo: Repository<StudentEntity>,
    @InjectRepository(FeeStructureEntity)
    private readonly feeRepo: Repository<FeeStructureEntity>,
    private readonly numberService: InvoiceNumberService,
    private readonly tenantService: TenantService,
  ) {}

  async create(dto: CreateInvoiceDto, tenantId: string): Promise<InvoiceEntity> {
    const tenant = await this.tenantService.getById(tenantId);

    const student = await this.studentRepo.findOne({ where: { id: dto.studentId, tenantId } });
    if (!student) throw new NotFoundException('Student not found');

    const fee = await this.feeRepo.findOne({ where: { id: dto.feeStructureId, tenantId } });
    if (!fee) throw new NotFoundException('Fee structure not found');
    if (!fee.isActive) throw new BadRequestException('Fee structure is inactive');

    const amount = Number(fee.totalAmount);
    const scholarshipPct = Number(student.scholarshipPct ?? 0);
    const scholarshipAmount = +(amount * scholarshipPct / 100).toFixed(2);
    const netAmount = +(amount - scholarshipAmount).toFixed(2);

    const today = new Date().toISOString().slice(0, 10);

    for (let attempt = 0; attempt < 3; attempt++) {
      const invoiceNumber = await this.numberService.next(tenantId, tenant.code);
      try {
        const entity = this.repo.create({
          tenantId,
          invoiceNumber,
          studentId: student.id,
          feeStructureId: fee.id,
          amount: amount.toFixed(2),
          scholarshipPct: scholarshipPct.toFixed(2),
          scholarshipAmount: scholarshipAmount.toFixed(2),
          netAmount: netAmount.toFixed(2),
          paidAmount: '0',
          issueDate: today,
          dueDate: dto.dueDate,
          status: InvoiceStatus.PENDING,
          notes: dto.notes ?? null,
        });
        return await this.repo.save(entity);
      } catch (err) {
        if (
          err instanceof QueryFailedError &&
          (err as QueryFailedError & { code?: string }).code === '23505'
        ) {
          continue;
        }
        throw err;
      }
    }
    throw new Error('Failed to allocate invoice number after 3 attempts');
  }

  async bulkCreate(dto: BulkCreateInvoiceDto, tenantId: string): Promise<{ created: number; skipped: number; invoiceIds: string[] }> {
    const fee = await this.feeRepo.findOne({ where: { id: dto.feeStructureId, tenantId } });
    if (!fee) throw new NotFoundException('Fee structure not found');
    if (!fee.isActive) throw new BadRequestException('Fee structure is inactive');

    const students = await this.studentRepo.find({
      where: { tenantId, program: dto.program, semester: dto.semester, status: StudentStatus.ACTIVE },
    });

    const invoiceIds: string[] = [];
    let skipped = 0;

    for (const student of students) {
      const existing = await this.repo.findOne({
        where: { tenantId, studentId: student.id, feeStructureId: fee.id },
      });
      if (existing) {
        skipped++;
        continue;
      }
      const invoice = await this.create({
        studentId: student.id,
        feeStructureId: fee.id,
        dueDate: dto.dueDate,
      }, tenantId);
      invoiceIds.push(invoice.id);
    }

    return { created: invoiceIds.length, skipped, invoiceIds };
  }

  private applyLazyOverdue(inv: InvoiceEntity): InvoiceEntity {
    if (
      inv.status === InvoiceStatus.PENDING &&
      Number(inv.paidAmount) === 0 &&
      inv.dueDate < new Date().toISOString().slice(0, 10)
    ) {
      return { ...inv, status: InvoiceStatus.OVERDUE };
    }
    return inv;
  }

  async list(query: ListInvoicesDto, tenantId: string) {
    const where: FindOptionsWhere<InvoiceEntity> = { tenantId };
    if (query.studentId) where.studentId = query.studentId;
    if (query.status) where.status = query.status;
    if (query.dueBefore) where.dueDate = LessThanOrEqual(query.dueBefore);
    if (query.dueAfter) where.dueDate = MoreThanOrEqual(query.dueAfter);

    const [items, total] = await this.repo.findAndCount({
      where,
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      order: { createdAt: 'DESC' },
    });
    return {
      items: items.map((i) => this.applyLazyOverdue(i)),
      total,
      page: query.page,
      limit: query.limit,
    };
  }

  async getById(id: string, tenantId: string): Promise<InvoiceEntity> {
    const inv = await this.repo.findOne({ where: { id, tenantId } });
    if (!inv) throw new NotFoundException('Invoice not found');
    return this.applyLazyOverdue(inv);
  }

  async listForStudent(studentId: string, query: ListInvoicesDto, tenantId: string) {
    return this.list({ ...query, studentId }, tenantId);
  }

  async update(id: string, dto: UpdateInvoiceDto, tenantId: string): Promise<InvoiceEntity> {
    const inv = await this.repo.findOne({ where: { id, tenantId } });
    if (!inv) throw new NotFoundException('Invoice not found');
    if (inv.status === InvoiceStatus.PAID || inv.status === InvoiceStatus.CANCELLED) {
      throw new BadRequestException(`Cannot update invoice in ${inv.status} state`);
    }
    if (dto.dueDate !== undefined) inv.dueDate = dto.dueDate;
    if (dto.notes !== undefined) inv.notes = dto.notes;
    return this.repo.save(inv);
  }

  async cancel(id: string, tenantId: string): Promise<InvoiceEntity> {
    const inv = await this.repo.findOne({ where: { id, tenantId } });
    if (!inv) throw new NotFoundException('Invoice not found');
    if (inv.status === InvoiceStatus.PAID) {
      throw new BadRequestException('Cannot cancel a paid invoice');
    }
    if (inv.status === InvoiceStatus.CANCELLED) {
      return inv;
    }
    inv.status = InvoiceStatus.CANCELLED;
    return this.repo.save(inv);
  }
}
