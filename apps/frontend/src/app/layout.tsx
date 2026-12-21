import { LanguageProvider } from '@/lib/language';
import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'ManageSac · 校园工作台', template: '%s · ManageSac' },
  description: '校园模块开发与角色演示，管理学生放行规则和外卖领取。',
  icons: { icon: '/mark.svg' },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>
        <LanguageProvider>{children}</LanguageProvider>
      </body>
    </html>
  );
}
