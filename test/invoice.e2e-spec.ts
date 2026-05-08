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

describe('Invoice (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let studentToken: string;
  let studentId: string;
  let feeStructureId: string;
  let tenantId: string;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
  });

  beforeEach(async () => {
    await resetDb(app);
    const t = await seedTenant(app, 'TEST', 'test');
    tenantId = t.id;
    const ds = app.get(DataSource);
    const hash = await bcrypt.hash('Secret123!', 12);

    const [admin] = await ds.query(
      `INSERT INTO users (tenant_id, email, password_hash, full_name, role) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [tenantId, 'admin@test.com', hash, 'Admin', UserRole.SUPER_ADMIN],
    );
    const [studentUser] = await ds.query(
      `INSERT INTO users (tenant_id, email, password_hash, full_name, role) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [tenantId, 'stu@test.com', hash, 'Stu', UserRole.STUDENT],
    );
    const [student] = await ds.query(
      `INSERT INTO students (tenant_id, user_id, roll_number, program, department, semester, year_of_admission, scholarship_pct, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING id`,
      [tenantId, studentUser.id, 'BCA-2026-001', 'BCA', 'CS', 1, 2026, 10, StudentStatus.ACTIVE],
    );
    studentId = student.id;

    const [fs] = await ds.query(
      `INSERT INTO fee_structures (tenant_id, program, semester, academic_year, items, total_amount, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [tenantId, 'BCA', 1, '2026-27', JSON.stringify([{ name: 'Tuition', amount: 50000 }]), '50000.00', true],
    );
    feeStructureId = fs.id;

    const jwt = app.get(JwtService);
    adminToken = jwt.sign(
      { sub: admin.id, email: 'admin@test.com', role: UserRole.SUPER_ADMIN, tenantId },
      { secret: process.env.JWT_ACCESS_SECRET },
    );
    studentToken = jwt.sign(
      { sub: studentUser.id, email: 'stu@test.com', role: UserRole.STUDENT, tenantId },
      { secret: process.env.JWT_ACCESS_SECRET },
    );
  });

  afterAll(async () => {
    await disconnectDb(app);
    await app.close();
  });

  describe('POST /api/v1/invoices', () => {
    it('creates with scholarship calc', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ studentId, feeStructureId, dueDate: '2026-06-30' });
      expect(res.status).toBe(201);
      expect(res.body.data.amount).toBe('50000.00');
      expect(res.body.data.scholarshipPct).toBe('10.00');
      expect(res.body.data.scholarshipAmount).toBe('5000.00');
      expect(res.body.data.netAmount).toBe('45000.00');
      expect(res.body.data.invoiceNumber).toMatch(/^INV-TEST-\d{4}-\d{6}$/);
      expect(res.body.data.status).toBe('PENDING');
    });

    it('returns 404 for unknown student', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          studentId: '00000000-0000-0000-0000-000000000000',
          feeStructureId,
          dueDate: '2026-06-30',
        });
      expect(res.status).toBe(404);
    });

    it('rejects inactive fee structure with 400', async () => {
      const ds = app.get(DataSource);
      await ds.query(`UPDATE fee_structures SET is_active = false WHERE id = $1`, [feeStructureId]);
      const res = await request(app.getHttpServer())
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ studentId, feeStructureId, dueDate: '2026-06-30' });
      expect(res.status).toBe(400);
    });
  });

  describe('GET /api/v1/invoices', () => {
    it('lists with status filter', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ studentId, feeStructureId, dueDate: '2026-06-30' });
      const res = await request(app.getHttpServer())
        .get('/api/v1/invoices?status=PENDING')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
    });

    it('projects OVERDUE lazily for past dueDate', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ studentId, feeStructureId, dueDate: '2020-01-01' });
      const res = await request(app.getHttpServer())
        .get('/api/v1/invoices')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.body.data[0].status).toBe('OVERDUE');
      const ds = app.get(DataSource);
      const [row] = await ds.query(`SELECT status FROM invoices LIMIT 1`);
      expect(row.status).toBe('PENDING');
    });
  });

  describe('PATCH /api/v1/invoices/:id', () => {
    it('updates dueDate and notes', async () => {
      const created = await request(app.getHttpServer())
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ studentId, feeStructureId, dueDate: '2026-06-30' });
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/invoices/${created.body.data.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ dueDate: '2026-07-31', notes: 'extension granted' });
      expect(res.status).toBe(200);
      expect(res.body.data.dueDate).toBe('2026-07-31');
      expect(res.body.data.notes).toBe('extension granted');
    });
  });

  describe('DELETE /api/v1/invoices/:id (cancel)', () => {
    it('cancels and prevents subsequent update', async () => {
      const created = await request(app.getHttpServer())
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ studentId, feeStructureId, dueDate: '2026-06-30' });
      const cancelled = await request(app.getHttpServer())
        .delete(`/api/v1/invoices/${created.body.data.id}`)
        .set('Authorization', `Bearer ${adminToken}`);
      expect(cancelled.status).toBe(200);
      expect(cancelled.body.data.status).toBe('CANCELLED');

      const update = await request(app.getHttpServer())
        .patch(`/api/v1/invoices/${created.body.data.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ notes: 'try again' });
      expect(update.status).toBe(400);
    });
  });

  describe('GET /api/v1/invoices/me', () => {
    it('returns own invoices for STUDENT', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/invoices')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ studentId, feeStructureId, dueDate: '2026-06-30' });
      const res = await request(app.getHttpServer())
        .get('/api/v1/invoices/me')
        .set('Authorization', `Bearer ${studentToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
    });

    it('rejects ADMIN with 403 (only STUDENT can hit /me)', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/invoices/me')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(403);
    });
  });

  describe('POST /api/v1/invoices/bulk', () => {
    it('creates one invoice per active student in cohort, skips duplicates', async () => {
      const ds = app.get(DataSource);
      const hash = await bcrypt.hash('Secret123!', 12);
      const [u2] = await ds.query(
        `INSERT INTO users (tenant_id, email, password_hash, full_name, role) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
        [tenantId, 'stu2@test.com', hash, 'Stu2', UserRole.STUDENT],
      );
      await ds.query(
        `INSERT INTO students (tenant_id, user_id, roll_number, program, department, semester, year_of_admission, scholarship_pct, status)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [tenantId, u2.id, 'BCA-2026-002', 'BCA', 'CS', 1, 2026, 0, StudentStatus.ACTIVE],
      );

      const first = await request(app.getHttpServer())
        .post('/api/v1/invoices/bulk')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ feeStructureId, program: 'BCA', semester: 1, dueDate: '2026-06-30' });
      expect(first.status).toBe(201);
      expect(first.body.data.created).toBe(2);
      expect(first.body.data.skipped).toBe(0);

      const second = await request(app.getHttpServer())
        .post('/api/v1/invoices/bulk')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ feeStructureId, program: 'BCA', semester: 1, dueDate: '2026-07-31' });
      expect(second.body.data.created).toBe(0);
      expect(second.body.data.skipped).toBe(2);
    });
  });
});
