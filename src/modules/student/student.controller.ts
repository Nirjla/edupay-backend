import { Controller, Get, Post, Patch, Body, Query, Param, ParseUUIDPipe, UseGuards } from '@nestjs/common';
import { StudentService } from './student.service';
import { CreateStudentDto } from './dto/create-student.dto';
import { UpdateStudentDto } from './dto/update-student.dto';
import { ListStudentsDto } from './dto/list-students.dto';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RolesGuard } from '../../common/guards/roles.guard';
import { Roles } from '../../common/decorators/roles.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { TenantId } from '../../common/decorators/tenant-id.decorator';
import { UserRole } from '../user/entities/user.entity';
import { AuditService } from '../audit/audit.service';

@Controller('students')
@UseGuards(JwtAuthGuard, RolesGuard)
export class StudentController {
  constructor(
    private readonly studentService: StudentService,
    private readonly auditService: AuditService,
  ) {}

  @Post()
  @Roles(UserRole.SUPER_ADMIN, UserRole.ACCOUNTS_STAFF)
  async create(
    @Body() dto: CreateStudentDto,
    @CurrentUser() actor: JwtPayload,
    @TenantId() tenantId: string,
  ) {
    const data = await this.studentService.create(dto, tenantId);
    await this.auditService.record({
      actorId: actor.sub,
      tenantId,
      action: 'STUDENT_CREATED',
      resource: 'student',
      resourceId: data!.id,
      metadata: { rollNumber: dto.rollNumber, department: dto.department },
    });
    return { data };
  }

  @Get()
  @Roles(UserRole.SUPER_ADMIN, UserRole.ACCOUNTS_STAFF)
  async list(@Query() query: ListStudentsDto, @TenantId() tenantId: string) {
    const result = await this.studentService.list(query, tenantId);
    return { data: result.items, meta: { total: result.total, page: result.page, limit: result.limit } };
  }

  @Get(':id')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ACCOUNTS_STAFF)
  async getById(@Param('id', ParseUUIDPipe) id: string, @TenantId() tenantId: string) {
    const data = await this.studentService.getById(id, tenantId);
    return { data };
  }

  @Patch(':id')
  @Roles(UserRole.SUPER_ADMIN, UserRole.ACCOUNTS_STAFF)
  async update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateStudentDto,
    @CurrentUser() actor: JwtPayload,
    @TenantId() tenantId: string,
  ) {
    const data = await this.studentService.update(id, dto, tenantId);
    await this.auditService.record({
      actorId: actor.sub,
      tenantId,
      action: 'STUDENT_UPDATED',
      resource: 'student',
      resourceId: id,
      metadata: dto as Record<string, unknown>,
    });
    return { data };
  }
}
