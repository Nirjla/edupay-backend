import { INestApplication } from '@nestjs/common';
import { DataSource } from 'typeorm';

export async function resetDb(app: INestApplication): Promise<void> {
  const ds = app.get(DataSource);
  await ds.query(
    `TRUNCATE audit_logs, refresh_tokens, students, users RESTART IDENTITY CASCADE`,
  );
}

export async function disconnectDb(app: INestApplication): Promise<void> {
  const ds = app.get(DataSource);
  if (ds.isInitialized) await ds.destroy();
}
