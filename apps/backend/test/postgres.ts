import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterAll, beforeAll, beforeEach } from 'vitest';
import { createTestDatabase } from '../../../scripts/isolated-database.mjs';
import { PrismaService } from '../src/prisma/prisma.service';

const root = resolve(__dirname, '../../..');
const unavailable = new Set(['P1000', 'P1001', 'P1002', 'P1003', 'P1017']);

export function usePostgres(ready: (db: PrismaService) => void) {
  let database: Awaited<ReturnType<typeof createTestDatabase>> | undefined;
  let db: PrismaService | undefined;

  beforeAll(async () => {
    if (process.env.DATABASE_URL) {
      try {
        database = await createTestDatabase(root);
      } catch (error) {
        const code = (error as { errorCode?: string }).errorCode;
        // 仅在本地允许数据库不可用。迁移、种子或查询出错必须中断测试。
        if (!code || !unavailable.has(code) || process.env.REQUIRE_DATABASE === '1') throw error;
      }
    }
    if (!database) {
      if (process.env.REQUIRE_DATABASE === '1')
        throw new Error('要求 PostgreSQL 集成测试，但无法连接');
      console.info('数据库未连接，跳过 PostgreSQL 集成测试。');
      return;
    }
    db = new PrismaService({ datasourceUrl: database.env.DATABASE_URL });
    ready(db);
  }, 60_000);
  beforeEach((ctx) => {
    if (!db) ctx.skip();
  });
  afterAll(async () => {
    try {
      await db?.$disconnect();
    } finally {
      await database?.dispose();
    }
  });

  return function reseed(zone: string) {
    if (!database) throw new Error('尚未初始化测试数据库');
    execFileSync('pnpm', ['run', 'seed'], {
      cwd: root,
      env: { ...database.env, SCHOOL_TIME_ZONE: zone },
      stdio: 'pipe',
    });
  };
}
