import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, symlink, writeFile, readFile, lstat, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { prepareNextBuild } from './prepare-next-build.mjs';

test('仅断开产物软链接，源码目标与普通产物完整保留', async () => {
  const root = await mkdtemp(join(tmpdir(), 'next-build-safety-'));
  try {
    const source = join(root, 'source');
    const output = join(root, '.next');
    await mkdir(source);
    await mkdir(join(output, 'standalone'), { recursive: true });
    await writeFile(join(source, 'page.tsx'), '保留源码');
    await writeFile(join(output, 'compiled.js'), '保留普通产物');
    const link = join(output, 'standalone', 'node_modules');
    await symlink(source, link, 'dir');
    assert.equal(await prepareNextBuild(output), 1);
    assert.equal(await readFile(join(source, 'page.tsx'), 'utf8'), '保留源码');
    assert.equal(await readFile(join(output, 'compiled.js'), 'utf8'), '保留普通产物');
    await assert.rejects(lstat(link), { code: 'ENOENT' });
    assert.equal(await prepareNextBuild(output), 0);
    const unsafe = join(root, 'unsafe');
    await symlink(source, unsafe, 'dir');
    await assert.rejects(prepareNextBuild(unsafe), /真实目录/);
    assert.equal(await readFile(join(source, 'page.tsx'), 'utf8'), '保留源码');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
