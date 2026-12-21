import { afterEach, describe, expect, it, vi } from 'vitest';
import { RoleCode } from 'shared';
import { PrismaService } from '../prisma/prisma.service';
import { TakeoutService } from './takeout.service';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});
describe('外卖今日列表学校时区投影', () => {
  it.each(['Asia/Singapore', 'America/Los_Angeles'])(
    '返回学校配置 %s，日期与时区一致，读取不依赖学年或校历',
    async (timeZone) => {
      vi.stubEnv('SCHOOL_TIME_ZONE', timeZone);
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-18T01:00:00Z'));
      const prisma = {
        user: {
          findFirst: vi.fn().mockResolvedValue({ roles: [{ role: { code: 'PRINCIPAL' } }] }),
        },
        takeoutPermission: { findMany: vi.fn().mockResolvedValue([]) },
        takeoutPickup: { findMany: vi.fn().mockResolvedValue([]) },
      };
      const service = new TakeoutService(prisma as unknown as PrismaService);
      const result = await service.today('LUNCH', 'actor', RoleCode.Principal);
      expect(result).toEqual({
        date: timeZone === 'Asia/Singapore' ? '2026-11-18' : '2026-11-17',
        timeZone,
        meal: 'LUNCH',
        pending: [],
        confirmed: [],
      });
    },
  );
});
