import { lstat, readdir, unlink } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Next 14 清理旧产物会遍历目录软链接；外置 pnpm 依赖可链接回源码。
// 构建前只移除产物中的链接本身，绝不遍历或删除链接目标。
export async function prepareNextBuild(buildDirectory) {
  let root;
  try {
    root = await lstat(buildDirectory);
  } catch (error) {
    if (error.code === 'ENOENT') return 0;
    throw error;
  }
  if (root.isSymbolicLink() || !root.isDirectory())
    throw new Error('构建目录必须是本机真实目录，请先处理 .next 软链接。');
  let count = 0;
  async function visit(directory) {
    for (const name of await readdir(directory)) {
      const target = join(directory, name);
      const stat = await lstat(target);
      if (stat.isSymbolicLink()) {
        await unlink(target);
        count++;
      } else if (stat.isDirectory()) await visit(target);
    }
  }
  await visit(buildDirectory);
  return count;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const count = await prepareNextBuild(
    resolve(dirname(fileURLToPath(import.meta.url)), '../.next'),
  );
  console.log(`构建安全检查通过：已断开 ${count} 个旧产物软链接（目标文件保留）。`);
}
