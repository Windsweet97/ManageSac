import {
  IconBuildingCommunity,
  IconChalkboardTeacher,
  IconBooks,
  IconSchool,
  IconShieldCheck,
  IconUserCog,
  IconUsersGroup,
  IconBriefcase2,
} from '@tabler/icons-react';
import { RoleCode } from 'shared';
import type { Role } from '@/store/auth';

export const identities = {
  Teacher: { icon: IconChalkboardTeacher, scope: '管理本班学生的放行规则，查看今日领取情况。' },
  SecurityGuard: { icon: IconShieldCheck, scope: '核对当天各餐次的名单，确认或撤销领取。' },
  Admin: { icon: IconUserCog, scope: '查看全校学生的放行规则和领取记录。' },
  Principal: { icon: IconBriefcase2, scope: '查看全校各班的放行规则和今日领取情况。' },
  Coordinator: { icon: IconBooks, scope: '查看授权年级的放行规则和今日领取情况。' },
  DormManager: { icon: IconBuildingCommunity, scope: '查看校園公告。' },
  Student: { icon: IconSchool, scope: '申請請假，查看課表與作業。' },
  Parent: { icon: IconUsersGroup, scope: '確認請假，查看孩子的校園紀錄。' },
} satisfies Record<Role, { icon: typeof IconSchool; scope: string }>;

export const identityRoles = Object.keys(identities) as RoleCode[];
