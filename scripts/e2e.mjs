import { spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { randomBytes } from 'node:crypto';
import { withTestDatabase } from './isolated-database.mjs';

const PORT = process.env.PORT ?? '3000';
const BACKEND_PORT = process.env.BACKEND_PORT ?? '3001';
if (PORT === BACKEND_PORT) throw new Error('前后端需要不同的端口');
for (const port of [PORT, BACKEND_PORT]) {
  const server = createServer().listen(Number(port), 'localhost');
  try {
    await once(server, 'listening');
  } catch (error) {
    throw new Error('端口 ' + port + ' 不可用，请关闭开发服务或指定其他端口。', { cause: error });
  } finally {
    server.close();
  }
}

function run(args, env) {
  const result = spawnSync('pnpm', args, { env, stdio: 'inherit' });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

const build = run(['build'], { ...process.env, PORT, BACKEND_PORT });
if (build) process.exitCode = build;
else
  await withTestDatabase(async (env) => {
    process.exitCode = run(
      ['--filter', 'frontend', 'exec', 'playwright', 'test', ...process.argv.slice(2)],
      {
        ...env,
        PORT,
        BACKEND_PORT,
        JWT_SECRET: randomBytes(32).toString('hex'),
      },
    );
  });
