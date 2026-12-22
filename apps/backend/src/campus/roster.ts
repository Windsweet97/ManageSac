import type { Prisma } from '@prisma/client';
import type { AuthenticatedRequest } from '../common/types/authenticated-request.type';
import {
  resolveHomeroomTeacherStudentIds,
  resolveHomeroomCoordinatorStudentIds,
} from '../common/utils/homeroom-scope';
type DB = Prisma.TransactionClient;
type Actor = AuthenticatedRequest['user'];
export async function roster(db: DB, u: Actor) {
  let ids: string[] = [];
  switch (u.role) {
    case 'Student':
      ids = [u.id];
      break;
    case 'Parent':
      ids = (await db.parentStudent.findMany({ where: { parentId: u.id } })).map(
        (x) => x.studentId,
      );
      break;
    case 'Teacher':
      ids = await resolveHomeroomTeacherStudentIds(db, u.id);
      break;
    case 'Coordinator':
      ids = await resolveHomeroomCoordinatorStudentIds(db, u.id);
      break;
    case 'SecurityGuard':
      ids = (
        await db.campusRecord.findMany({
          where: { kind: 'leave', state: { in: ['已批准', '已離校'] } },
        })
      ).map((x) => x.studentId!);
      break;
  }
  return db.user.findMany({
    where: {
      ...(['Admin', 'Principal'].includes(u.role) ? {} : { id: { in: ids } }),
      status: 'ACTIVE',
      deletedAt: null,
      roles: { some: { role: { code: 'STUDENT' } } },
    },
    select: { id: true, fullName: true, studentProfile: { select: { studentNumber: true } } },
    orderBy: { fullName: 'asc' },
  });
}
