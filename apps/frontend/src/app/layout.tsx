import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = { title: '模块开发工作台', description: '业务模块本地开发环境' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
