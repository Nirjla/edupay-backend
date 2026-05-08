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
import { AuditService } from '../src/modules/audit/audit.service';

describe('Audit (e2e)', () => {
  let app: INestApplication;
  let superAdminToken: string;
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
      `INSERT INTO users (tenant_id, email, password_hash, full_name, role) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [tenantId, 'admin@test.com', hash, 'Admin', UserRole.SUPER_ADMIN],
    );
    const [staff] = await ds.query(
      `INSERT INTO users (tenant_id, email, password_hash, full_name, role) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [tenantId, 'staff@test.com', hash, 'Staff', UserRole.ACCOUNTS_STAFF],
    );

    const jwtService = app.get(JwtService);
    superAdminToken = jwtService.sign(
      { sub: admin.id, email: 'admin@test.com', role: UserRole.SUPER_ADMIN, tenantId },
      { secret: process.env.JWT_ACCESS_SECRET },
    );
    staffToken = jwtService.sign(
      { sub: staff.id, email: 'staff@test.com', role: UserRole.ACCOUNTS_STAFF, tenantId },
      { secret: process.env.JWT_ACCESS_SECRET },
    );

    const auditService = app.get(AuditService);
    await auditService.record({ actorId: admin.id, tenantId, action: 'USER_CREATED', resource: 'user', resourceId: admin.id });
    await auditService.record({ actorId: admin.id, tenantId, action: 'STUDENT_CREATED', resource: 'student' });
  });

  afterAll(async () => { await disconnectDb(app); await app.close(); });

  describe('GET /api/v1/audit-logs', () => {
    it('returns 401 without token', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/audit-logs');
      expect(res.status).toBe(401);
    });

    it('returns 403 for ACCOUNTS_STAFF', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/audit-logs')
        .set('Authorization', `Bearer ${staffToken}`);
      expect(res.status).toBe(403);
    });

    it('returns 200 with paginated logs for SUPER_ADMIN', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/audit-logs')
        .set('Authorization', `Bearer ${superAdminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.total).toBe(2);
      expect(res.body.data.items).toHaveLength(2);
    });

    it('filters by resource', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/audit-logs?resource=student')
        .set('Authorization', `Bearer ${superAdminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.total).toBe(1);
      expect(res.body.data.items[0].resource).toBe('student');
    });

    it('paginates results', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/audit-logs?page=1&limit=1')
        .set('Authorization', `Bearer ${superAdminToken}`);
      expect(res.status).toBe(200);
      expect(res.body.data.items).toHaveLength(1);
      expect(res.body.data.total).toBe(2);
      expect(res.body.data.limit).toBe(1);
    });
  });
});
