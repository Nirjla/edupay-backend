import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, FindOptionsWhere } from 'typeorm';
import { PaymentEntity, PaymentStatus } from './entities/payment.entity';
import { InvoiceEntity, InvoiceStatus } from '../invoice/entities/invoice.entity';
import { TenantService } from '../tenant/tenant.service';
import { KhaltiService } from './khalti.service';
import { InitiatePaymentDto } from './dto/initiate-payment.dto';
import { VerifyPaymentDto } from './dto/verify-payment.dto';
import { ListPaymentsDto } from './dto/list-payments.dto';
import { JwtPayload } from '../../common/decorators/current-user.decorator';
import { UserRole } from '../user/entities/user.entity';
import { StudentEntity } from '../student/entities/student.entity';

@Injectable()
export class PaymentService {
  constructor(
    @InjectRepository(PaymentEntity)
    private readonly repo: Repository<PaymentEntity>,
    @InjectRepository(InvoiceEntity)
    private readonly invoiceRepo: Repository<InvoiceEntity>,
    @InjectRepository(StudentEntity)
    private readonly studentRepo: Repository<StudentEntity>,
    private readonly tenantService: TenantService,
    private readonly khaltiService: KhaltiService,
  ) {}

  async initiate(
    dto: InitiatePaymentDto,
    tenantId: string,
    actor: JwtPayload,
  ): Promise<{ paymentUrl: string; pidx: string }> {
    const invoice = await this.invoiceRepo.findOne({ where: { id: dto.invoiceId, tenantId } });
    if (!invoice) throw new NotFoundException('Invoice not found');

    if (
      invoice.status !== InvoiceStatus.PENDING &&
      invoice.status !== InvoiceStatus.OVERDUE
    ) {
      throw new BadRequestException({ message: 'Invoice is not payable', code: 'INVOICE_NOT_PAYABLE' });
    }

    if (actor.role === UserRole.STUDENT) {
      const student = await this.studentRepo.findOne({ where: { userId: actor.sub, tenantId } });
      if (!student || invoice.studentId !== student.id) {
        throw new ForbiddenException('You can only pay your own invoices');
      }
    }

    const tenant = await this.tenantService.getById(tenantId);
    const khaltiCreds = tenant.settings?.paymentGateways?.khalti;
    if (!khaltiCreds?.secretKey) {
      throw new BadRequestException({ message: 'Khalti not configured for this tenant', code: 'GATEWAY_NOT_CONFIGURED' });
    }

    const testMode = khaltiCreds.mode !== 'live';
    const result = await this.khaltiService.initiate({
      secretKey: khaltiCreds.secretKey,
      testMode,
      invoiceId: invoice.id,
      invoiceNumber: invoice.invoiceNumber,
      netAmountNPR: Number(invoice.netAmount),
      returnUrl: dto.returnUrl,
    });

    const payment = this.repo.create({
      tenantId,
      invoiceId: invoice.id,
      pidx: result.pidx,
      transactionId: null,
      amount: (Math.round(Number(invoice.netAmount) * 100)).toFixed(2),
      status: PaymentStatus.INITIATED,
      gateway: 'khalti',
      rawResponse: result.rawResponse,
    });
    await this.repo.save(payment);

    return { paymentUrl: result.paymentUrl, pidx: result.pidx };
  }

  async verify(
    dto: VerifyPaymentDto,
    tenantId: string,
  ): Promise<{ status: string; invoiceId: string }> {
    const payment = await this.repo.findOne({ where: { pidx: dto.pidx, tenantId } });
    if (!payment) throw new NotFoundException('Payment not found');

    if (payment.status === PaymentStatus.COMPLETED) {
      return { status: 'COMPLETED', invoiceId: payment.invoiceId };
    }

    const tenant = await this.tenantService.getById(tenantId);
    const khaltiCreds = tenant.settings?.paymentGateways?.khalti;
    if (!khaltiCreds?.secretKey) {
      throw new BadRequestException({ message: 'Khalti not configured for this tenant', code: 'GATEWAY_NOT_CONFIGURED' });
    }
    const testMode = khaltiCreds.mode !== 'live';

    const lookup = await this.khaltiService.lookup({
      secretKey: khaltiCreds.secretKey,
      testMode,
      pidx: dto.pidx,
    });

    payment.rawResponse = lookup.rawResponse;

    if (lookup.status === 'Completed') {
      if (lookup.totalAmountPaisa !== Number(payment.amount)) {
        payment.status = PaymentStatus.FAILED;
        await this.repo.save(payment);
        throw new BadRequestException({ message: 'Payment amount mismatch', code: 'AMOUNT_MISMATCH' });
      }
      payment.status = PaymentStatus.COMPLETED;
      payment.transactionId = lookup.transactionId;
      await this.repo.save(payment);

      const invoice = await this.invoiceRepo.findOne({ where: { id: payment.invoiceId, tenantId } });
      if (invoice) {
        invoice.status = InvoiceStatus.PAID;
        invoice.paidAmount = invoice.netAmount;
        invoice.paidAt = new Date();
        await this.invoiceRepo.save(invoice);
      }
      return { status: 'COMPLETED', invoiceId: payment.invoiceId };
    }

    if (lookup.status === 'Failed' || lookup.status === 'Expired') {
      payment.status = PaymentStatus.FAILED;
      await this.repo.save(payment);
      return { status: 'FAILED', invoiceId: payment.invoiceId };
    }

    await this.repo.save(payment);
    return { status: lookup.status.toUpperCase(), invoiceId: payment.invoiceId };
  }

  async list(query: ListPaymentsDto, tenantId: string) {
    const where: FindOptionsWhere<PaymentEntity> = { tenantId };
    if (query.invoiceId) where.invoiceId = query.invoiceId;
    if (query.status) where.status = query.status;

    const [items, total] = await this.repo.findAndCount({
      where,
      skip: (query.page - 1) * query.limit,
      take: query.limit,
      order: { createdAt: 'DESC' },
    });
    return { items, total, page: query.page, limit: query.limit };
  }
}
