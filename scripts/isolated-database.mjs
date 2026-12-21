import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

// 模式名只由本进程生成。只有 CREATE 成功后才有权限在清理阶段删除该模式。
export async function createTestDatabase(cwd = process.cwd()) {
  const url = new URL(process.env.DATABASE_URL);
  const schema = 'manage_test_' + randomUUID().replaceAll('-', '');
  url.searchParams.set('schema', schema);
  const env = { ...process.env, DATABASE_URL: url.href };
  const admin = new PrismaClient();
  let created = false;

  async function dispose() {
    try {
      if (created) {
        await admin.$executeRawUnsafe('DROP SCHEMA "' + schema + '" CASCADE');
        created = false;
      }
    } finally {
      await admin.$disconnect();
    }
  }

  try {
    await admin.$executeRawUnsafe('CREATE SCHEMA "' + schema + '"');
    created = true;
    for (const args of [
      ['exec', 'prisma', 'migrate', 'deploy'],
      ['run', 'seed'],
    ]) {
      execFileSync('pnpm', args, { cwd, env, stdio: 'pipe' });
    }
    return { env, dispose };
  } catch (error) {
    await dispose();
    throw error;
  }
}

export async function withTestDatabase(run) {
  const database = await createTestDatabase();
  try {
    return await run(database.env);
  } finally {
    await database.dispose();
  }
}
