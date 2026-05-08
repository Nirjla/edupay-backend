import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

export async function resetDb(app: INestApplication): Promise<void> {
  const ds = app.get(DataSource);
  await ds.query(`DELETE FROM audit_logs`);
  await ds.query(`DELETE FROM refresh_tokens`);
  await ds.query(`DELETE FROM invoices`);
  await ds.query(`DELETE FROM fee_structures`);
  await ds.query(`DELETE FROM students`);
  await ds.query(`DELETE FROM users`);
}

export async function disconnectDb(app: INestApplication): Promise<void> {
  const ds = app.get(DataSource);
  if (ds.isInitialized) await ds.destroy();
}
