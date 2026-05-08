import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Query,
  Param,
  ParseUUIDPipe,
  UseGuards,
  ForbiddenException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { InvoiceService } from './invoice.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { BulkCreateInvoiceDto } from './dto/bulk-create-invoice.dto';
import { UpdateInvoiceDto } from './dto/update-invoice.dto';
import { ListInvoicesDto } from './dto/list-invoices.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { TenantId } from '../../common/decorators/tenant-id.decorator';
import { UserRole } from '../user/entities/user.entity';
import { AuditService } from '../audit/audit.service';
import { StudentEntity } from '../student/entities/student.entity';

@Controller('invoices')
@UseGuards(JwtAuthGuard, RolesGuard)
export class InvoiceController {
  constructor(
    private readonly service: InvoiceService,
    private readonly auditService: AuditService,
    @InjectRepository(StudentEntity)
    private readonly studentRepo: Repository<StudentEntity>,
  ) {}

  @Post()
  @Roles(UserRole.SUPER_ADMIN, UserRole.ACCOUNTS_STAFF)
  async create(
    @Body() dto: CreateInvoiceDto,
    @CurrentUser() actor: JwtPayload,
    @TenantId() tenantId: string,
  ) {
    const data = await this.service.create(dto, tenantId);
    await this.auditService.record({
      actorId: actor.sub,
      tenantId,
      action: 'INVOICE_CREATED',
      resource: 'invoice',
      resourceId: data.id,
      metadata: { invoiceNumber: data.invoiceNumber, studentId: dto.studentId },
    });
    return { data };
  }

  @Post('bulk')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ACCOUNTS_STAFF)
  async bulkCreate(
    @Body() dto: BulkCreateInvoiceDto,
    @CurrentUser() actor: JwtPayload,
    @TenantId() tenantId: string,
  ) {
    const data = await this.service.bulkCreate(dto, tenantId);
    await this.auditService.record({
      actorId: actor.sub,
      tenantId,
      action: 'INVOICE_BULK_CREATED',
      resource: 'invoice',
      metadata: { ...dto, ...data },
    });
    return { data };
  }

  @Get('me')
  @Roles(UserRole.STUDENT)
  async myInvoices(
    @Query() query: ListInvoicesDto,
    @CurrentUser() actor: JwtPayload,
    @TenantId() tenantId: string,
  ) {
    const student = await this.studentRepo.findOne({ where: { userId: actor.sub, tenantId } });
    if (!student) throw new ForbiddenException('No student profile linked to this user');
    const result = await this.service.listForStudent(student.id, query, tenantId);
    return {
      data: result.items,
      meta: { total: result.total, page: result.page, limit: result.limit },
    };
  }

  @Get()
  @Roles(UserRole.SUPER_ADMIN, UserRole.ACCOUNTS_STAFF)
  async list(@Query() query: ListInvoicesDto, @TenantId() tenantId: string) {
    const result = await this.service.list(query, tenantId);
    return {
      data: result.items,
      meta: { total: result.total, page: result.page, limit: result.limit },
    };
  }

  @Get(':id')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ACCOUNTS_STAFF)
  async getById(@Param('id', ParseUUIDPipe) id: string, @TenantId() tenantId: string) {
    const data = await this.service.getById(id, tenantId);
    return { data };
  }

  @Patch(':id')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ACCOUNTS_STAFF)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateInvoiceDto,
    @CurrentUser() actor: JwtPayload,
    @TenantId() tenantId: string,
  ) {
    const data = await this.service.update(id, dto, tenantId);
    await this.auditService.record({
      actorId: actor.sub,
      tenantId,
      action: 'INVOICE_UPDATED',
      resource: 'invoice',
      resourceId: id,
      metadata: dto as Record<string, unknown>,
    });
    return { data };
  }

  @Delete(':id')
  @Roles(UserRole.SUPER_ADMIN)
  async cancel(
    @Param('id', ParseUUIDPipe) id: string,
    @CurrentUser() actor: JwtPayload,
    @TenantId() tenantId: string,
  ) {
    const data = await this.service.cancel(id, tenantId);
    await this.auditService.record({
      actorId: actor.sub,
      tenantId,
      action: 'INVOICE_CANCELLED',
      resource: 'invoice',
      resourceId: id,
    });
    return { data };
  }
}
