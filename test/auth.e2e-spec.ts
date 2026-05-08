import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { GlobalExceptionFilter } from '../src/common/filters/http-exception.filter';
import { resetDb, disconnectDb, seedTenant } from './helpers/db.helper';

describe('Auth (e2e)', () => {
  let app: INestApplication;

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
    await seedTenant(app, 'TEST', 'test');
  });

  afterAll(async () => {
    await disconnectDb(app);
    await app.close();
  });

  describe('POST /api/v1/auth/register', () => {
    it('registers and returns tokens', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ tenantCode: 'TEST', email: 'alice@test.com', password: 'Secret123!', fullName: 'Alice' });
      expect(res.status).toBe(201);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.refreshToken).toBeDefined();
      expect(res.body.data.user.email).toBe('alice@test.com');
      expect(res.body.data.user.role).toBe('STUDENT');
      expect(res.body.data.user.tenantId).toBeDefined();
    });

    it('rejects duplicate email with 409', async () => {
      const body = { tenantCode: 'TEST', email: 'a@test.com', password: 'Secret123!', fullName: 'Al' };
      await request(app.getHttpServer()).post('/api/v1/auth/register').send(body);
      const res = await request(app.getHttpServer()).post('/api/v1/auth/register').send(body);
      expect(res.status).toBe(409);
    });

    it('rejects short password with 400', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ tenantCode: 'TEST', email: 'b@test.com', password: '123', fullName: 'B' });
      expect(res.status).toBe(400);
    });

    it('rejects unknown tenantCode with 404', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ tenantCode: 'UNKNOWN', email: 'c@test.com', password: 'Secret123!', fullName: 'C' });
      expect(res.status).toBe(404);
    });
  });

  describe('POST /api/v1/auth/login', () => {
    it('returns tokens for valid credentials', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ tenantCode: 'TEST', email: 'c@test.com', password: 'Secret123!', fullName: 'CC' });
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ tenantCode: 'TEST', email: 'c@test.com', password: 'Secret123!' });
      expect(res.status).toBe(200);
      expect(res.body.data.accessToken).toBeDefined();
      expect(res.body.data.user.tenantId).toBeDefined();
    });

    it('rejects wrong password with 401', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ tenantCode: 'TEST', email: 'd@test.com', password: 'Secret123!', fullName: 'DD' });
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ tenantCode: 'TEST', email: 'd@test.com', password: 'wrong' });
      expect(res.status).toBe(401);
    });
  });

  describe('POST /api/v1/auth/refresh', () => {
    it('rotates refresh token and revokes old one', async () => {
      const reg = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ tenantCode: 'TEST', email: 'e@test.com', password: 'Secret123!', fullName: 'EE' });
      const oldRefresh = reg.body.data.refreshToken;
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: oldRefresh });
      expect(res.status).toBe(200);
      expect(res.body.data.refreshToken).not.toBe(oldRefresh);
      const reuse = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: oldRefresh });
      expect(reuse.status).toBe(401);
    });
  });

  describe('POST /api/v1/auth/logout', () => {
    it('revokes refresh token, subsequent refresh fails', async () => {
      const reg = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ tenantCode: 'TEST', email: 'f@test.com', password: 'Secret123!', fullName: 'FF' });
      const rt = reg.body.data.refreshToken;
      const out = await request(app.getHttpServer())
        .post('/api/v1/auth/logout')
        .send({ refreshToken: rt });
      expect(out.status).toBe(204);
      const reuse = await request(app.getHttpServer())
        .post('/api/v1/auth/refresh')
        .send({ refreshToken: rt });
      expect(reuse.status).toBe(401);
    });
  });
});
