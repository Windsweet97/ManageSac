import { describe, expect, it, vi } from 'vitest';
import { RoleCode } from 'shared';
import { PrismaService } from '../../prisma/prisma.service';
import { TemplateService } from './template.service';

describe('模板名册的对象范围', () => {
  it.each([
    [RoleCode.Parent, { studentLinks: { some: { parentId: 'actor' } } }],
    [RoleCode.Student, { id: 'actor' }],
    [
      RoleCode.Teacher,
      {
        homeroomStudentEnrollments: {
          some: {
            activeKey: { not: null },
            homeroomClass: {
              is: expect.objectContaining({
                classType: 'HOMEROOM',
                deletedAt: null,
                archivedAt: null,
                homeroomTeacherAssignments: {
                  some: { teacherId: 'actor', activeKey: { not: null } },
                },
              }),
            },
          },
        },
      },
    ],
  ])('%s 在查询中限定本人可见学生', async (role, where) => {
    const findMany = vi.fn().mockResolvedValue([]);
    const prisma = {
      user: { findMany },
    };
    await new TemplateService(prisma as unknown as PrismaService).students(
      'actor',
      role as RoleCode,
      25,
    );
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining(where), take: 25 }),
    );
  });
  it('未授权角色在读取前拒绝', async () => {
    await expect(
      new TemplateService({} as PrismaService).students('actor', RoleCode.SecurityGuard, 25),
    ).rejects.toThrow('权限不足');
  });
});
