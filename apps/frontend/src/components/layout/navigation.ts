import { IconClipboardCheck, IconLayoutDashboard, IconToolsKitchen2 } from '@tabler/icons-react';
import type { SessionUser } from '@/store/auth';

const workspace = { href: '/workspace', label: '工作台', icon: IconLayoutDashboard };
const takeout = { href: '/takeout', label: '外卖管理', icon: IconToolsKitchen2 };
const gate = { href: '/takeout/gate', label: '外卖领取', icon: IconClipboardCheck };

export function canViewTakeout(user: SessionUser) {
  return (
    ['Admin', 'Principal', 'Coordinator'].includes(user.role) ||
    (user.role === 'Teacher' && !!user.isHomeroomTeacher)
  );
}

export function menuFor(user: SessionUser) {
  if (user.role === 'SecurityGuard') return [gate];
  return canViewTakeout(user) ? [workspace, takeout] : [workspace];
}
