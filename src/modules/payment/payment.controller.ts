import { Controller, Post, Get, Body, Query, UseGuards, HttpCode, HttpStatus } from '@nestjs/common';
import { PaymentService } from './payment.service';
import { InitiatePaymentDto } from './dto/initiate-payment.dto';
import { VerifyPaymentDto } from './dto/verify-payment.dto';
import { ListPaymentsDto } from './dto/list-payments.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { TenantId } from '../../common/decorators/tenant-id.decorator';
import { UserRole } from '../user/entities/user.entity';

@Controller('payments')
@UseGuards(JwtAuthGuard, RolesGuard)
export class PaymentController {
  constructor(private readonly service: PaymentService) {}

  @Post('khalti/initiate')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ACCOUNTS_STAFF, UserRole.STUDENT)
  @HttpCode(HttpStatus.CREATED)
  async initiate(
    @Body() dto: InitiatePaymentDto,
    @TenantId() tenantId: string,
    @CurrentUser() actor: JwtPayload,
  ) {
    const data = await this.service.initiate(dto, tenantId, actor);
    return { data };
  }

  @Post('khalti/verify')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ACCOUNTS_STAFF, UserRole.STUDENT)
  @HttpCode(HttpStatus.OK)
  async verify(@Body() dto: VerifyPaymentDto, @TenantId() tenantId: string) {
    const data = await this.service.verify(dto, tenantId);
    return { data };
  }

  @Get()
  @Roles(UserRole.SUPER_ADMIN, UserRole.ACCOUNTS_STAFF)
  async list(@Query() query: ListPaymentsDto, @TenantId() tenantId: string) {
    const result = await this.service.list(query, tenantId);
    return {
      data: result.items,
      meta: { total: result.total, page: result.page, limit: result.limit },
    };
  }
}
