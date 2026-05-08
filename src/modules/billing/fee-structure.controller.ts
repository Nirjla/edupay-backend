import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Query,
  Param,
  ParseUUIDPipe,
  UseGuards,
} from '@nestjs/common';
import { FeeStructureService } from './fee-structure.service';
import { CreateFeeStructureDto } from './dto/create-fee-structure.dto';
import { UpdateFeeStructureDto } from './dto/update-fee-structure.dto';
import { ListFeeStructuresDto } from './dto/list-fee-structures.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { TenantId } from '../../common/decorators/tenant-id.decorator';
import { UserRole } from '../user/entities/user.entity';
import { AuditService } from '../audit/audit.service';

@Controller('fee-structures')
@UseGuards(JwtAuthGuard, RolesGuard)
export class FeeStructureController {
  constructor(
    private readonly service: FeeStructureService,
    private readonly auditService: AuditService,
  ) {}

  @Post()
  @Roles(UserRole.SUPER_ADMIN)
  async create(
    @Body() dto: CreateFeeStructureDto,
    @CurrentUser() actor: JwtPayload,
    @TenantId() tenantId: string,
  ) {
    const data = await this.service.create(dto, tenantId);
    await this.auditService.record({
      actorId: actor.sub,
      tenantId,
      action: 'FEE_STRUCTURE_CREATED',
      resource: 'fee_structure',
      resourceId: data.id,
      metadata: { program: dto.program, semester: dto.semester, academicYear: dto.academicYear },
    });
    return { data };
  }

  @Get()
  @Roles(UserRole.SUPER_ADMIN, UserRole.ACCOUNTS_STAFF)
  async list(@Query() query: ListFeeStructuresDto, @TenantId() tenantId: string) {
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
  @Roles(UserRole.SUPER_ADMIN)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateFeeStructureDto,
    @CurrentUser() actor: JwtPayload,
    @TenantId() tenantId: string,
  ) {
    const data = await this.service.update(id, dto, tenantId);
    await this.auditService.record({
      actorId: actor.sub,
      tenantId,
      action: 'FEE_STRUCTURE_UPDATED',
      resource: 'fee_structure',
      resourceId: id,
      metadata: dto as Record<string, unknown>,
    });
    return { data };
  }
}
