// 对直达各页的预渲染 HTML 显式引用去重，不含跳转预取和按需加载。
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { resolve } from 'node:path';

const output = resolve('apps/frontend/.next');
const size = (path) => gzipSync(readFileSync(resolve(output, path))).length;
const routes = ['login', 'workspace', 'takeout', 'takeout/gate'];
for (const route of routes) {
  const path = 'server/app/' + route + '.html';
  const html = readFileSync(resolve(output, path), 'utf8');
  const files = new Set(
    Array.from(html.matchAll(/(?:src|href)="\/_next\/([^"]+\.(?:js|css))"/g), (match) => match[1]),
  );
  if (!files.size) throw new Error('未找到页面资源，请先运行 pnpm build');
  const total = (ext) =>
    [...files].filter((file) => file.endsWith(ext)).reduce((sum, file) => sum + size(file), 0);
  console.log(
    JSON.stringify({
      route: '/' + route,
      gzipBytes: { js: total('.js'), css: total('.css'), html: size(path) },
    }),
  );
}
