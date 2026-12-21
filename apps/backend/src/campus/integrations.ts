import { BadRequestException } from '@nestjs/common';
import type { CampusRecord } from '@prisma/client';

// Local exchange format. Vendor authentication and delivery live outside this module.
const feeds: Record<string, string[]> = {
  managebac: ['schedule', 'attendance', 'homework', 'leave'],
  feishu: ['leave', 'notice', 'homework'],
  lark: ['leave', 'notice', 'homework'],
  led: ['notice'],
  radio: ['notice'],
};
export function feedKinds(provider: string) {
  if (!Object.prototype.hasOwnProperty.call(feeds, provider))
    throw new BadRequestException('不支援此平台');
  return feeds[provider];
}
export function project(provider: string, r: CampusRecord, time: string) {
  const data = r.data as Record<string, string>;
  if (r.kind === 'notice') {
    if (r.state !== '已發布' || time < data.開始 || time >= data.結束) return [];
    if (
      (provider === 'led' && data.渠道 !== 'LED') ||
      (provider === 'radio' && data.渠道 !== '午間廣播')
    )
      return [];
  }
  if (
    r.kind === 'leave' &&
    provider === 'managebac' &&
    !['已批准', '已離校', '已返校', '已撤回'].includes(r.state)
  )
    return [];
  const payload = r.kind === 'leave' ? { 開始: data.開始, 結束: data.結束 } : data;
  return [
    {
      key: r.id + ':' + r.revision,
      id: r.id,
      kind: r.kind,
      studentId: r.studentId,
      state: r.state,
      updatedAt: r.updatedAt,
      payload,
    },
  ];
}
