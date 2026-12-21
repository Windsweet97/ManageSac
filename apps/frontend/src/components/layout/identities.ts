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
  DormManager: { icon: IconBuildingCommunity, scope: '进入宿管工作台，当前没有可用的业务模块。' },
  Student: { icon: IconSchool, scope: '进入学生工作台，当前没有可用的业务模块。' },
  Parent: { icon: IconUsersGroup, scope: '进入家长工作台，当前没有可用的业务模块。' },
} satisfies Record<Role, { icon: typeof IconSchool; scope: string }>;

export const identityRoles = Object.keys(identities) as RoleCode[];
