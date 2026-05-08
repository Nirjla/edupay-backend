import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { AppModule } from '../src/app.module';
import { GlobalExceptionFilter } from '../src/common/filters/http-exception.filter';
import { resetDb, disconnectDb, seedTenant } from './helpers/db.helper';
import { UserRole } from '../src/modules/user/entities/user.entity';
import { StudentStatus } from '../src/modules/student/entities/student.entity';

describe('Tenant Isolation (e2e)', () => {
  let app: INestApplication;
  let tokenA: string;
  let tokenB: string;
  let studentBId: string;
  let feeBId: string;

  beforeAll(async () => {
    const mod: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
  });

  beforeEach(async () => {
    await resetDb(app);
    const ds = app.get(DataSource);
    const hash = await bcrypt.hash('Secret123!', 12);
    const a = await seedTenant(app, 'AAA', 'aaa');
    const b = await seedTenant(app, 'BBB', 'bbb');
    const [adminA] = await ds.query(
      `INSERT INTO users (email, password_hash, full_name, role, tenant_id) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      ['admin@a.test', hash, 'A', UserRole.SUPER_ADMIN, a.id],
    );
    const [adminB] = await ds.query(
      `INSERT INTO users (email, password_hash, full_name, role, tenant_id) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      ['admin@b.test', hash, 'B', UserRole.SUPER_ADMIN, b.id],
    );
    const [stuUserB] = await ds.query(
      `INSERT INTO users (email, password_hash, full_name, role, tenant_id) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      ['stu@b.test', hash, 'StuB', UserRole.STUDENT, b.id],
    );
    const [stuB] = await ds.query(
      `INSERT INTO students (tenant_id, user_id, roll_number, program, department, semester, year_of_admission, scholarship_pct, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [b.id, stuUserB.id, 'BCA-2026-001', 'BCA', 'CS', 1, 2026, 0, StudentStatus.ACTIVE],
    );
    studentBId = stuB.id;
    const [feeB] = await ds.query(
      `INSERT INTO fee_structures (tenant_id, program, semester, academic_year, items, total_amount, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [b.id, 'BCA', 1, '2026-27', JSON.stringify([{ name: 'T', amount: 10000 }]), '10000.00', true],
    );
    feeBId = feeB.id;
    const jwt = app.get(JwtService);
    tokenA = jwt.sign({ sub: adminA.id, email: 'admin@a.test', role: UserRole.SUPER_ADMIN, tenantId: a.id }, { secret: process.env.JWT_ACCESS_SECRET });
    tokenB = jwt.sign({ sub: adminB.id, email: 'admin@b.test', role: UserRole.SUPER_ADMIN, tenantId: b.id }, { secret: process.env.JWT_ACCESS_SECRET });
  });

  afterAll(async () => { await disconnectDb(app); await app.close(); });

  it('tenant A cannot fetch tenant B student by id (404)', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/students/${studentBId}`).set('Authorization', `Bearer ${tokenA}`);
    expect(res.status).toBe(404);
  });

  it('tenant A list students returns empty (does not leak tenant B)', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/students').set('Authorization', `Bearer ${tokenA}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(0);
  });

  it('tenant A cannot fetch tenant B fee structure', async () => {
    const res = await request(app.getHttpServer())
      .get(`/api/v1/fee-structures/${feeBId}`).set('Authorization', `Bearer ${tokenA}`);
    expect(res.status).toBe(404);
  });

  it('tenant A cannot create invoice using tenant B student/fee', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/invoices').set('Authorization', `Bearer ${tokenA}`)
      .send({ studentId: studentBId, feeStructureId: feeBId, dueDate: '2026-12-31' });
    expect(res.status).toBe(404);
  });

  it('tenant A audit logs do not include tenant B records', async () => {
    await request(app.getHttpServer()).post('/api/v1/fee-structures').set('Authorization', `Bearer ${tokenB}`)
      .send({ program: 'BCA', semester: 2, academicYear: '2026-27', items: [{ name: 'T', amount: 5000 }] });
    const res = await request(app.getHttpServer())
      .get('/api/v1/audit-logs').set('Authorization', `Bearer ${tokenA}`);
    expect(res.status).toBe(200);
    expect(res.body.data.total).toBe(0);
  });
});
