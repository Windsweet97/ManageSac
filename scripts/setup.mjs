import { spawnSync } from 'node:child_process';

for (const args of [
  ['install', '--frozen-lockfile'],
  ['prisma:generate'],
  ['exec', 'prisma', 'migrate', 'deploy', '--schema', 'prisma/schema.prisma'],
  ['seed'],
  ['--filter', 'shared', 'build'],
]) {
  const result = spawnSync('pnpm', args, { stdio: 'inherit' });
  if (result.status !== 0) process.exit(result.status ?? 1);
}
