export enum RoleCode {
  Admin = 'Admin',
  Principal = 'Principal',
  Coordinator = 'Coordinator',
  Teacher = 'Teacher',
  Student = 'Student',
  Parent = 'Parent',
  DormManager = 'DormManager',
  SecurityGuard = 'SecurityGuard',
}

export const databaseRoles = {
  Admin: 'ADMIN',
  Principal: 'PRINCIPAL',
  Coordinator: 'COORDINATOR',
  Teacher: 'TEACHER',
  Student: 'STUDENT',
  Parent: 'PARENT',
  DormManager: 'DORM_MANAGER',
  SecurityGuard: 'SECURITY_GUARD',
} as const satisfies Record<RoleCode, string>;

export const roleLabels: Record<RoleCode, string> = {
  Admin: '管理员',
  Principal: '校长',
  Coordinator: '协调员',
  Teacher: '教师',
  Student: '学生',
  Parent: '家长',
  DormManager: '宿管',
  SecurityGuard: '门岗',
};
