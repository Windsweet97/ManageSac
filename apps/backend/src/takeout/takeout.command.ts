import { createHash } from 'node:crypto';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { Prisma, type TakeoutPermission, type TakeoutPickup } from '@prisma/client';
import type { PrismaService } from '../prisma/prisma.service';

import { UUID } from '../common/utils/request-id';
const MAX_ATTEMPTS = 3;

type Command<T> = {
  actorId: string;
  key: string;
  action: 'create' | 'revoke' | 'confirm' | 'void';
  input: object;
  authorize: (tx: Prisma.TransactionClient) => Promise<T>;
  write: (tx: Prisma.TransactionClient, context: T) => Promise<string[]>;
};

export function validateKey(key: string) {
  if (!key || !UUID.test(key)) throw new BadRequestException('Idempotency-Key 必须是合法 UUID');
}

// 沿用原有指纹格式，旧回执升级后仍可重放。每次重试都在新事务中复验权限。
export async function runCommand<T>(
  db: PrismaService,
  { actorId, key, action, input, authorize, write }: Command<T>,
) {
  validateKey(key);
  const fields = Object.entries(input).sort(([a], [b]) => a.localeCompare(b));
  const fingerprint = createHash('sha256')
    .update(JSON.stringify([action, fields]))
    .digest('hex');

  for (let attempt = 1; ; attempt++) {
    try {
      return await db.$transaction(
        async (tx) => {
          const context = await authorize(tx);
          const previous = await tx.takeoutCommand.findUnique({
            where: { actorId_key: { actorId, key } },
            select: { fingerprint: true, recordIds: true },
          });
          if (previous) {
            if (previous.fingerprint !== fingerprint)
              throw new ConflictException('此幂等键已用于其他请求');
            return { recordIds: previous.recordIds };
          }
          const recordIds = await write(tx, context);
          await tx.takeoutCommand.create({
            data: { actorId, key, fingerprint, recordIds },
            select: { key: true },
          });
          return { recordIds };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.Serializable },
      );
    } catch (error) {
      if (
        !(error instanceof Prisma.PrismaClientKnownRequestError) ||
        !['P2034', 'P2002'].includes(error.code)
      )
        throw error;
      if (attempt === MAX_ATTEMPTS) throw new ConflictException('领取状态并发变化，请刷新后重试');
    }
  }
}

type PermissionRecord = Pick<
  TakeoutPermission,
  'id' | 'studentId' | 'type' | 'startDate' | 'endDate' | 'meals' | 'weekdays'
>;
type PickupRecord = Pick<
  TakeoutPickup,
  'id' | 'studentId' | 'permissionId' | 'pickupDate' | 'meal'
>;

export function permissionAudit(
  event: 'TAKEOUT_PERMISSION_CREATED' | 'TAKEOUT_PERMISSION_REVOKED',
  row: PermissionRecord,
  actorId: string,
  requestId: string,
): Prisma.AuditLogCreateManyInput {
  return {
    event,
    actorId,
    targetType: 'TakeoutPermission',
    targetId: row.id,
    metadata: {
      requestId,
      studentId: row.studentId,
      type: row.type,
      startDate: row.startDate.toISOString().slice(0, 10),
      endDate: row.endDate.toISOString().slice(0, 10),
      meals: row.meals,
      weekdays: row.weekdays,
    },
  };
}

export function pickupAudit(
  event: 'TAKEOUT_PICKUP_CONFIRMED' | 'TAKEOUT_PICKUP_VOIDED',
  row: PickupRecord,
  actorId: string,
  requestId: string,
): Prisma.AuditLogCreateManyInput {
  return {
    event,
    actorId,
    targetType: 'TakeoutPickup',
    targetId: row.id,
    metadata: {
      requestId,
      studentId: row.studentId,
      permissionId: row.permissionId,
      pickupDate: row.pickupDate.toISOString().slice(0, 10),
      meal: row.meal,
    },
  };
}
