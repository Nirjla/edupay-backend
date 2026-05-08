import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { UserRole } from '../user/entities/user.entity';
import { TenantService } from './tenant.service';
import { CreateTenantDto } from './dto/create-tenant.dto';
import { UpdateTenantDto } from './dto/update-tenant.dto';
import { ListTenantsDto } from './dto/list-tenants.dto';

@Controller('tenants')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(UserRole.PLATFORM_ADMIN)
export class TenantController {
  constructor(private readonly service: TenantService) {}

  @Post()
  async create(@Body() dto: CreateTenantDto) {
    return { data: await this.service.create(dto) };
  }

  @Get()
  async list(@Query() q: ListTenantsDto) {
    const { data, total, page, limit } = await this.service.list(q);
    return { data, meta: { total, page, limit } };
  }

  @Get(':id')
  async get(@Param('id', new ParseUUIDPipe()) id: string) {
    return { data: await this.service.getById(id) };
  }

  @Patch(':id')
  async update(@Param('id', new ParseUUIDPipe()) id: string, @Body() dto: UpdateTenantDto) {
    return { data: await this.service.update(id, dto) };
  }
}
