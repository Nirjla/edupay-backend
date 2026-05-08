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

describe('User (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
  let adminId: string;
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
    const result = await ds.query(
      `INSERT INTO users (tenant_id, email, password_hash, full_name, role) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [tenantId, 'admin@test.com', hash, 'Admin', UserRole.SUPER_ADMIN],
    );
    adminId = result[0].id;
    const jwtService = app.get(JwtService);
    adminToken = jwtService.sign(
      { sub: adminId, email: 'admin@test.com', role: UserRole.SUPER_ADMIN, tenantId },
      { secret: process.env.JWT_ACCESS_SECRET },
    );
  });

  afterAll(async () => {
    await disconnectDb(app);
    await app.close();
  });

  describe('GET /api/v1/users', () => {
    it('requires auth', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/users');
      expect(res.status).toBe(401);
    });
    it('returns paginated users for SUPER_ADMIN', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/users')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.meta.total).toBeGreaterThan(0);
    });
    it('forbids STUDENT role', async () => {
      const reg = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ tenantCode: 'TEST', email: 's@test.com', password: 'Secret123!', fullName: 'Stu' });
      const stuToken = reg.body.data.accessToken;
      const res = await request(app.getHttpServer())
        .get('/api/v1/users')
        .set('Authorization', `Bearer ${stuToken}`);
      expect(res.status).toBe(403);
    });
  });

  describe('POST /api/v1/users', () => {
    it('SUPER_ADMIN creates ACCOUNTS_STAFF', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/users')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ email: 'staff@test.com', password: 'Secret123!', fullName: 'Staff', role: 'ACCOUNTS_STAFF' });
      expect(res.status).toBe(201);
      expect(res.body.data.role).toBe('ACCOUNTS_STAFF');
    });
  });

  describe('GET /api/v1/users/me', () => {
    it('returns current user', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/users/me')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.id).toBe(adminId);
    });
  });
});
