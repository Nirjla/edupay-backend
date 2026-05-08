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

describe('FeeStructure (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let staffToken: string;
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
    const [staff] = await ds.query(
      `INSERT INTO users (tenant_id, email, password_hash, full_name, role) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      [tenantId, 'staff@test.com', hash, 'Staff', UserRole.ACCOUNTS_STAFF],
    );
    const jwt = app.get(JwtService);
    adminToken = jwt.sign(
      { sub: admin.id, email: 'admin@test.com', role: UserRole.SUPER_ADMIN, tenantId },
      { secret: process.env.JWT_ACCESS_SECRET },
    );
    staffToken = jwt.sign(
      { sub: staff.id, email: 'staff@test.com', role: UserRole.ACCOUNTS_STAFF, tenantId },
      { secret: process.env.JWT_ACCESS_SECRET },
    );
  });

  afterAll(async () => {
    await disconnectDb(app);
    await app.close();
  });

  const validBody = () => ({
    program: 'BCA',
    semester: 1,
    academicYear: '2026-27',
    items: [
      { name: 'Tuition', amount: 40000 },
      { name: 'Lab', amount: 5000 },
      { name: 'Library', amount: 2000 },
    ],
  });

  describe('POST /api/v1/fee-structures', () => {
    it('returns 401 without token', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/fee-structures')
        .send(validBody());
      expect(res.status).toBe(401);
    });

    it('returns 403 for ACCOUNTS_STAFF', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/fee-structures')
        .set('Authorization', `Bearer ${staffToken}`)
        .send(validBody());
      expect(res.status).toBe(403);
    });

    it('creates with computed totalAmount for SUPER_ADMIN', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/fee-structures')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validBody());
      expect(res.status).toBe(201);
      expect(res.body.data.totalAmount).toBe('47000.00');
      expect(res.body.data.items).toHaveLength(3);
    });

    it('rejects duplicate program+semester+academicYear with 409', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/fee-structures')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validBody());
      const res = await request(app.getHttpServer())
        .post('/api/v1/fee-structures')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validBody());
      expect(res.status).toBe(409);
    });
  });

  describe('GET /api/v1/fee-structures', () => {
    it('lists for ACCOUNTS_STAFF, filters by program', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/fee-structures')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validBody());
      await request(app.getHttpServer())
        .post('/api/v1/fee-structures')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...validBody(), program: 'BBA' });
      const res = await request(app.getHttpServer())
        .get('/api/v1/fee-structures?program=BCA')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].program).toBe('BCA');
    });
  });

  describe('PATCH /api/v1/fee-structures/:id', () => {
    it('recomputes totalAmount when items change', async () => {
      const created = await request(app.getHttpServer())
        .post('/api/v1/fee-structures')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(validBody());
      const res = await request(app.getHttpServer())
        .patch(`/api/v1/fee-structures/${created.body.data.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ items: [{ name: 'Tuition', amount: 50000 }] });
      expect(res.status).toBe(200);
      expect(res.body.data.totalAmount).toBe('50000.00');
    });
  });
});
