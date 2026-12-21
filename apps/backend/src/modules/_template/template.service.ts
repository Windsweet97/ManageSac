import { ForbiddenException, Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { RoleCode } from 'shared';
import { resolveHomeroomTeacherStudentIds } from '../../common/utils/homeroom-scope';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class TemplateService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async students(actorId: string, role: RoleCode, limit: number) {
    // 新模块照此编写：主体来自已验签的会话，范围条件跟随数据库查询。
    let scope: Prisma.UserWhereInput;
    switch (role) {
      case RoleCode.Teacher:
        scope = { id: { in: await resolveHomeroomTeacherStudentIds(this.prisma, actorId) } };
        break;
      case RoleCode.Parent:
        scope = { studentLinks: { some: { parentId: actorId } } };
        break;
      case RoleCode.Student:
        scope = { id: actorId };
        break;
      default:
        throw new ForbiddenException('权限不足');
    }
    return this.prisma.user.findMany({
      where: {
        ...scope,
        status: 'ACTIVE',
        deletedAt: null,
        roles: { some: { role: { code: 'STUDENT' } } },
      },
      select: { id: true, fullName: true },
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
      take: limit,
    });
  }
}
