import { Body, Controller, Get, Inject, Post, Request } from '@nestjs/common';
import { RoleCode, type SchoolCalendar, type CalendarEntry } from 'shared';
import { Roles } from '../common/decorators/roles.decorator';
import { AuthenticatedRequest } from '../common/types/authenticated-request.type';
import { schoolDateKey, schoolTimeZone } from '../common/utils/school-date';
import { PrismaService } from '../prisma/prisma.service';
import { parseCalendar, saieCalendar } from './school-calendar';
const id = 'managebac-calendar-2026-27';
@Controller('campus')
export class CalendarController {
  constructor(@Inject(PrismaService) private db: PrismaService) {}
  @Get('calendar')
  @Roles(...Object.values(RoleCode))
  async read(): Promise<SchoolCalendar> {
    const row = await this.db.campusRecord.findUnique({ where: { id } });
    return {
      today: schoolDateKey(),
      zone: schoolTimeZone(),
      source: row ? 'ManageBac' : 'SAIE',
      events: row ? (row.data as unknown as CalendarEntry[]) : saieCalendar,
    };
  }
  @Post('import/managebac/calendar')
  @Roles(RoleCode.Admin)
  async replace(@Body() body: { events: unknown }, @Request() req: AuthenticatedRequest) {
    const data = parseCalendar(body?.events);
    const actorId = req.user.id;
    return this.db.$transaction(async (db) => {
      const result = await db.campusRecord.upsert({
        where: { id },
        create: {
          id,
          kind: 'schoolCalendar',
          authorId: actorId,
          data,
          state: 'active',
          history: [],
        },
        update: { data, revision: { increment: 1 } },
      });
      await db.auditLog.create({
        data: {
          event: 'calendar.import',
          actorId,
          targetType: 'CampusRecord',
          targetId: id,
          metadata: { revision: result.revision, count: data.length },
        },
      });
      return { revision: result.revision, count: data.length };
    });
  }
}
