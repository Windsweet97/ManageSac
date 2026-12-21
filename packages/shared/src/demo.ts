import { RoleCode } from './enums';
import { DemoIdentity } from './types/auth';

// 固定虚构编号让种子脚本可重跑，登录入口只接受这组身份。
export function demoId(number: number) {
  return '00000000-0000-4000-8000-' + String(number).padStart(12, '0');
}

function identity(number: number, role: RoleCode, fullName: string): DemoIdentity {
  return { id: demoId(number), role, fullName };
}

export const demoUsers: DemoIdentity[] = [
  identity(1, RoleCode.Admin, '示例管理员'),
  identity(2, RoleCode.Principal, '示例校长'),
  identity(3, RoleCode.Coordinator, '示例协调员'),
  identity(4, RoleCode.Teacher, '示例教师 A'),
  identity(5, RoleCode.Teacher, '示例教师 B'),
  identity(6, RoleCode.Parent, '示例家长 A'),
  identity(7, RoleCode.Parent, '示例家长 B'),
  identity(8, RoleCode.DormManager, '示例宿管'),
  identity(9, RoleCode.SecurityGuard, '示例门岗'),
  ...Array.from({ length: 10 }, (_, index) =>
    identity(11 + index, RoleCode.Student, '示例学生 ' + String.fromCharCode(65 + index)),
  ),
];
