import {
  IconListCheck,
  IconSchool,
  IconClipboardCheck,
  IconLayoutDashboard,
  IconToolsKitchen2,
} from '@tabler/icons-react';
import type { SessionUser } from '@/store/auth';

const workspace = { href: '/workspace', label: '工作台', icon: IconLayoutDashboard };
const takeout = { href: '/takeout', label: '外卖管理', icon: IconToolsKitchen2 };
const campus = { href: '/campus', label: '校園服務', icon: IconSchool };
const gate = { href: '/takeout/gate', label: '外卖领取', icon: IconClipboardCheck };

export function canViewTakeout(user: SessionUser) {
  return (
    ['Admin', 'Principal', 'Coordinator'].includes(user.role) ||
    (user.role === 'Teacher' && !!user.isHomeroomTeacher)
  );
}

export function menuFor(user: SessionUser) {
  if (user.role === 'SecurityGuard') return [gate, { ...campus, label: '請假核驗' }];
  const items = [workspace, campus];
  if (user.role !== 'DormManager')
    items.push({ href: '/attendance', label: '考勤', icon: IconListCheck });
  if (canViewTakeout(user)) items.push(takeout);
  return items;
}
