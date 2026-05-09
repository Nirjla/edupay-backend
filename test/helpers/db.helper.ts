import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

export async function resetDb(app: INestApplication): Promise<void> {
  const ds = app.get(DataSource);
  await ds.query(`DELETE FROM audit_logs`);
  await ds.query(`DELETE FROM refresh_tokens`);
  await ds.query(`DELETE FROM payments`);
  await ds.query(`DELETE FROM invoices`);
  await ds.query(`DELETE FROM fee_structures`);
  await ds.query(`DELETE FROM students`);
  await ds.query(`DELETE FROM users`);
  await ds.query(`DELETE FROM tenants`);
}

export async function disconnectDb(app: INestApplication): Promise<void> {
  const ds = app.get(DataSource);
  if (ds.isInitialized) await ds.destroy();
}

export async function seedTenant(app: INestApplication, code = 'TEST', subdomain = 'test') {
  const ds = app.get(DataSource);
  const [t] = await ds.query(
    `INSERT INTO tenants (name, code, subdomain, contact_email, settings, is_active)
     VALUES ($1,$2,$3,$4,$5,$6) RETURNING id, code`,
    [`Tenant ${code}`, code, subdomain, `admin@${subdomain}.test`, '{}', true],
  );
  return t as { id: string; code: string };
}
