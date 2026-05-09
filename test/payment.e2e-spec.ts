import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe, BadGatewayException } from '@nestjs/common';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { AppModule } from '../src/app.module';
import { GlobalExceptionFilter } from '../src/common/filters/http-exception.filter';
import { resetDb, disconnectDb, seedTenant } from './helpers/db.helper';
import { UserRole } from '../src/modules/user/entities/user.entity';
import { StudentStatus } from '../src/modules/student/entities/student.entity';
import { KhaltiService } from '../src/modules/payment/khalti.service';

describe('Payment (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let tenantId: string;
  let invoiceId: string;
  let khaltiService: KhaltiService;

  const KHALTI_SETTINGS = {
    paymentGateways: { khalti: { secretKey: 'test-secret', mode: 'test' } },
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();
    khaltiService = app.get(KhaltiService);
  });

  beforeEach(async () => {
    await resetDb(app);
    jest.restoreAllMocks();

    const t = await seedTenant(app, 'TEST', 'test');
    tenantId = t.id;
    const ds = app.get(DataSource);
    const hash = await bcrypt.hash('Secret123!', 12);

    await ds.query(
      `UPDATE tenants SET settings = $1 WHERE id = $2`,
      [JSON.stringify(KHALTI_SETTINGS), tenantId],
    );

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
      [tenantId, studentUser.id, 'BCA-2026-001', 'BCA', 'CS', 1, 2026, 0, StudentStatus.ACTIVE],
    );
    const studentId = student.id;

    const [fs] = await ds.query(
      `INSERT INTO fee_structures (tenant_id, program, semester, academic_year, items, total_amount, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
      [tenantId, 'BCA', 1, '2026-27', JSON.stringify([{ name: 'Tuition', amount: 50000 }]), '50000.00', true],
    );

    const [inv] = await ds.query(
      `INSERT INTO invoices (tenant_id, invoice_number, student_id, fee_structure_id, amount, scholarship_pct, scholarship_amount, net_amount, paid_amount, issue_date, due_date, status)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
      [tenantId, 'INV-TEST-2026-000001', studentId, fs.id, '50000.00', '0', '0', '50000.00', '0', '2026-05-01', '2026-06-01', 'PENDING'],
    );
    invoiceId = inv.id;

    const jwt = app.get(JwtService);
    adminToken = jwt.sign(
      { sub: admin.id, email: 'admin@test.com', role: UserRole.SUPER_ADMIN, tenantId },
      { secret: process.env.JWT_ACCESS_SECRET },
    );
  });

  afterAll(async () => {
    await disconnectDb(app);
    await app.close();
  });

  describe('POST /api/v1/payments/khalti/initiate', () => {
    it('returns 404 when invoice not found', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/payments/khalti/initiate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ invoiceId: '00000000-0000-0000-0000-000000000000', returnUrl: 'https://example.com/return' });
      expect(res.status).toBe(404);
    });

    it('returns 400 INVOICE_NOT_PAYABLE when invoice is PAID', async () => {
      const ds = app.get(DataSource);
      await ds.query(`UPDATE invoices SET status = 'PAID' WHERE id = $1`, [invoiceId]);
      const res = await request(app.getHttpServer())
        .post('/api/v1/payments/khalti/initiate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ invoiceId, returnUrl: 'https://example.com/return' });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('INVOICE_NOT_PAYABLE');
    });

    it('returns 400 GATEWAY_NOT_CONFIGURED when tenant has no Khalti creds', async () => {
      const ds = app.get(DataSource);
      await ds.query(`UPDATE tenants SET settings = '{}' WHERE id = $1`, [tenantId]);
      const res = await request(app.getHttpServer())
        .post('/api/v1/payments/khalti/initiate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ invoiceId, returnUrl: 'https://example.com/return' });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('GATEWAY_NOT_CONFIGURED');
    });

    it('returns 201 with paymentUrl and pidx on success', async () => {
      jest.spyOn(khaltiService, 'initiate').mockResolvedValue({
        pidx: 'test-pidx-001',
        paymentUrl: 'https://a.khalti.com/pay?pidx=test-pidx-001',
        expiresAt: '2026-05-09T12:00:00Z',
        rawResponse: { pidx: 'test-pidx-001', payment_url: 'https://a.khalti.com/pay?pidx=test-pidx-001' },
      });
      const res = await request(app.getHttpServer())
        .post('/api/v1/payments/khalti/initiate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ invoiceId, returnUrl: 'https://example.com/return' });
      expect(res.status).toBe(201);
      expect(res.body.data.pidx).toBe('test-pidx-001');
      expect(res.body.data.paymentUrl).toContain('khalti.com');
    });

    it('returns 502 GATEWAY_ERROR when Khalti is unreachable', async () => {
      jest.spyOn(khaltiService, 'initiate').mockRejectedValue(
        new BadGatewayException({ message: 'Khalti gateway error', code: 'GATEWAY_ERROR' }),
      );
      const res = await request(app.getHttpServer())
        .post('/api/v1/payments/khalti/initiate')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ invoiceId, returnUrl: 'https://example.com/return' });
      expect(res.status).toBe(502);
      expect(res.body.error.code).toBe('GATEWAY_ERROR');
    });
  });

  describe('POST /api/v1/payments/khalti/verify', () => {
    let pidx: string;

    beforeEach(async () => {
      const ds = app.get(DataSource);
      pidx = 'test-pidx-verify';
      await ds.query(
        `INSERT INTO payments (tenant_id, invoice_id, pidx, amount, status, gateway)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [tenantId, invoiceId, pidx, '5000000.00', 'INITIATED', 'khalti'],
      );
    });

    it('returns 404 when pidx not found', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/payments/khalti/verify')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ pidx: 'nonexistent-pidx' });
      expect(res.status).toBe(404);
    });

    it('marks invoice PAID on Completed with matching amount', async () => {
      jest.spyOn(khaltiService, 'lookup').mockResolvedValue({
        status: 'Completed',
        transactionId: 'tx-abc-123',
        totalAmountPaisa: 5000000,
        rawResponse: { status: 'Completed', transaction_id: 'tx-abc-123', total_amount: 5000000 },
      });
      const res = await request(app.getHttpServer())
        .post('/api/v1/payments/khalti/verify')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ pidx });
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('COMPLETED');
      const ds = app.get(DataSource);
      const [inv] = await ds.query(`SELECT status, paid_at FROM invoices WHERE id = $1`, [invoiceId]);
      expect(inv.status).toBe('PAID');
      expect(inv.paid_at).not.toBeNull();
    });

    it('is idempotent when payment already COMPLETED', async () => {
      const ds = app.get(DataSource);
      await ds.query(`UPDATE payments SET status = 'COMPLETED' WHERE pidx = $1`, [pidx]);
      const res = await request(app.getHttpServer())
        .post('/api/v1/payments/khalti/verify')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ pidx });
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('COMPLETED');
    });

    it('marks payment FAILED on Khalti Failed status', async () => {
      jest.spyOn(khaltiService, 'lookup').mockResolvedValue({
        status: 'Failed',
        transactionId: null,
        totalAmountPaisa: 0,
        rawResponse: { status: 'Failed' },
      });
      const res = await request(app.getHttpServer())
        .post('/api/v1/payments/khalti/verify')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ pidx });
      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('FAILED');
      const ds = app.get(DataSource);
      const [pmt] = await ds.query(`SELECT status FROM payments WHERE pidx = $1`, [pidx]);
      expect(pmt.status).toBe('FAILED');
    });

    it('returns 400 AMOUNT_MISMATCH on amount discrepancy', async () => {
      jest.spyOn(khaltiService, 'lookup').mockResolvedValue({
        status: 'Completed',
        transactionId: 'tx-mismatch',
        totalAmountPaisa: 9999999,
        rawResponse: { status: 'Completed', total_amount: 9999999 },
      });
      const res = await request(app.getHttpServer())
        .post('/api/v1/payments/khalti/verify')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ pidx });
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('AMOUNT_MISMATCH');
    });
  });

  describe('GET /api/v1/payments', () => {
    it('returns only payments for caller tenant', async () => {
      const ds = app.get(DataSource);
      await ds.query(
        `INSERT INTO payments (tenant_id, invoice_id, pidx, amount, status, gateway)
         VALUES ($1,$2,$3,$4,$5,$6)`,
        [tenantId, invoiceId, 'scoped-pidx', '5000000.00', 'INITIATED', 'khalti'],
      );
      const res = await request(app.getHttpServer())
        .get('/api/v1/payments')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].tenantId).toBe(tenantId);
      expect(res.body.meta.total).toBe(1);
    });
  });
});
