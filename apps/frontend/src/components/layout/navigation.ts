import type { SessionUser } from '@/store/auth';

export function menuFor(user: SessionUser) {
  const workspace = { href: '/workspace', label: '工作台' };
  if (user.role === 'SecurityGuard')
    return [
      { ...workspace, label: '請假核驗' },
      { href: '/takeout/gate', label: '外卖领取' },
    ];
  const canRead =
    ['Admin', 'Principal', 'Coordinator'].includes(user.role) ||
    (user.role === 'Teacher' && user.isHomeroomTeacher);
  return canRead ? [workspace, { href: '/takeout', label: '外卖管理' }] : [workspace];
}
