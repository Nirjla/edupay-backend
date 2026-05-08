import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { DataSource } from 'typeorm';
import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import { AppModule } from '../src/app.module';
import { GlobalExceptionFilter } from '../src/common/filters/http-exception.filter';
import { resetDb, disconnectDb } from './helpers/db.helper';
import { UserRole } from '../src/modules/user/entities/user.entity';

describe('Tenant (e2e)', () => {
  let app: INestApplication;
  let platformToken: string;
  let tenantAdminToken: string;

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
    const [pa] = await ds.query(
      `INSERT INTO users (email, password_hash, full_name, role, tenant_id) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      ['platform@test.com', hash, 'Platform', UserRole.PLATFORM_ADMIN, null],
    );
    const [ta] = await ds.query(
      `INSERT INTO users (email, password_hash, full_name, role, tenant_id) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
      ['admin@test.com', hash, 'Tenant Admin', UserRole.SUPER_ADMIN, null],
    );
    const jwt = app.get(JwtService);
    platformToken = jwt.sign({ sub: pa.id, email: 'platform@test.com', role: UserRole.PLATFORM_ADMIN, tenantId: null }, { secret: process.env.JWT_ACCESS_SECRET });
    tenantAdminToken = jwt.sign({ sub: ta.id, email: 'admin@test.com', role: UserRole.SUPER_ADMIN, tenantId: null }, { secret: process.env.JWT_ACCESS_SECRET });
  });

  afterAll(async () => { await disconnectDb(app); await app.close(); });

  it('rejects non-PLATFORM_ADMIN with 403', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/tenants').set('Authorization', `Bearer ${tenantAdminToken}`);
    expect(res.status).toBe(403);
  });

  it('creates a tenant', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/v1/tenants').set('Authorization', `Bearer ${platformToken}`)
      .send({ name: 'Kantipur College', code: 'KCC', subdomain: 'kcc', contactEmail: 'a@kcc.edu' });
    expect(res.status).toBe(201);
    expect(res.body.data.code).toBe('KCC');
  });

  it('rejects duplicate code with 409', async () => {
    await request(app.getHttpServer()).post('/api/v1/tenants').set('Authorization', `Bearer ${platformToken}`)
      .send({ name: 'A', code: 'KCC', subdomain: 'a', contactEmail: 'a@a.edu' });
    const res = await request(app.getHttpServer()).post('/api/v1/tenants').set('Authorization', `Bearer ${platformToken}`)
      .send({ name: 'B', code: 'KCC', subdomain: 'b', contactEmail: 'b@b.edu' });
    expect(res.status).toBe(409);
  });

  it('lists and filters', async () => {
    await request(app.getHttpServer()).post('/api/v1/tenants').set('Authorization', `Bearer ${platformToken}`)
      .send({ name: 'A', code: 'AAA', subdomain: 'aaa', contactEmail: 'a@a.edu' });
    const res = await request(app.getHttpServer()).get('/api/v1/tenants?code=AAA').set('Authorization', `Bearer ${platformToken}`);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
  });

  it('updates tenant settings', async () => {
    const c = await request(app.getHttpServer()).post('/api/v1/tenants').set('Authorization', `Bearer ${platformToken}`)
      .send({ name: 'A', code: 'AAA', subdomain: 'aaa', contactEmail: 'a@a.edu' });
    const res = await request(app.getHttpServer())
      .patch(`/api/v1/tenants/${c.body.data.id}`).set('Authorization', `Bearer ${platformToken}`)
      .send({ settings: { currency: 'NPR', invoicePrefix: 'INV' } });
    expect(res.status).toBe(200);
    expect(res.body.data.settings.currency).toBe('NPR');
  });
});
