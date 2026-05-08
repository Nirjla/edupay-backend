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

describe('Student (e2e)', () => {
  let app: INestApplication;
  let adminToken: string;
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
    const jwtService = app.get(JwtService);
    adminToken = jwtService.sign(
      { sub: result[0].id, email: 'admin@test.com', role: UserRole.SUPER_ADMIN, tenantId },
      { secret: process.env.JWT_ACCESS_SECRET },
    );
  });

  afterAll(async () => { await disconnectDb(app); await app.close(); });

  const studentBody = () => ({
    email: 'stu@test.com', password: 'Secret123!', fullName: 'Stu',
    rollNumber: 'BCA-2024-001', program: 'BCA', department: 'CS',
    semester: 1, yearOfAdmission: 2024,
  });

  describe('POST /api/v1/students', () => {
    it('creates student with linked user', async () => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/students')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(studentBody());
      expect(res.status).toBe(201);
      expect(res.body.data.rollNumber).toBe('BCA-2024-001');
      expect(res.body.data.user.email).toBe('stu@test.com');
    });

    it('rejects duplicate rollNumber with 409', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/students')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(studentBody());
      const res = await request(app.getHttpServer())
        .post('/api/v1/students')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ ...studentBody(), email: 'stu2@test.com' });
      expect(res.status).toBe(409);
    });
  });

  describe('GET /api/v1/students', () => {
    it('filters by department', async () => {
      await request(app.getHttpServer())
        .post('/api/v1/students')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(studentBody());
      await request(app.getHttpServer())
        .post('/api/v1/students')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ email: 's2@test.com', password: 'Secret123!', fullName: 'S2', rollNumber: 'BBA-1', program: 'BBA', department: 'MGMT', semester: 1, yearOfAdmission: 2024 });
      const res = await request(app.getHttpServer())
        .get('/api/v1/students?department=CS')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.length).toBe(1);
      expect(res.body.data[0].department).toBe('CS');
    });
  });

  describe('GET /api/v1/students/:id', () => {
    it('returns 404 for unknown id', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/students/00000000-0000-0000-0000-000000000000')
        .set('Authorization', `Bearer ${adminToken}`);
      expect(res.status).toBe(404);
    });
  });
});
