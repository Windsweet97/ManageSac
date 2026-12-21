-- 创建枚举
CREATE TYPE "Weekday" AS ENUM ('MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY', 'SUNDAY');

-- 创建枚举
CREATE TYPE "TakeoutMeal" AS ENUM ('BREAKFAST', 'LUNCH', 'DINNER');

-- 创建枚举
CREATE TYPE "TakeoutPermissionType" AS ENUM ('SINGLE_DAY', 'DATE_RANGE', 'WEEKLY', 'LONG_TERM');

-- 创建枚举
CREATE TYPE "TakeoutPermissionStatus" AS ENUM ('ACTIVE', 'REVOKED');

-- 创建枚举
CREATE TYPE "TakeoutPickupStatus" AS ENUM ('CONFIRMED', 'VOIDED');

-- 创建表
CREATE TABLE "takeout_permissions" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "homeroomClassId" TEXT NOT NULL,
    "type" "TakeoutPermissionType" NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "weekdays" "Weekday"[],
    "meals" "TakeoutMeal"[],
    "status" "TakeoutPermissionStatus" NOT NULL DEFAULT 'ACTIVE',
    "note" VARCHAR(200),
    "createdById" TEXT NOT NULL,
    "revokedById" TEXT,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "takeout_permissions_pkey" PRIMARY KEY ("id")
);

-- 创建表
CREATE TABLE "takeout_pickups" (
    "id" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "pickupDate" DATE NOT NULL,
    "meal" "TakeoutMeal" NOT NULL,
    "permissionId" TEXT NOT NULL,
    "status" "TakeoutPickupStatus" NOT NULL DEFAULT 'CONFIRMED',
    "activeKey" VARCHAR(80),
    "confirmedById" TEXT NOT NULL,
    "confirmedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "voidedById" TEXT,
    "voidedAt" TIMESTAMP(3),

    CONSTRAINT "takeout_pickups_pkey" PRIMARY KEY ("id")
);

-- 创建表
CREATE TABLE "takeout_commands" (
    "actorId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "recordIds" TEXT[],

    CONSTRAINT "takeout_commands_pkey" PRIMARY KEY ("actorId","key")
);

-- 创建索引
CREATE INDEX "takeout_permissions_studentId_status_startDate_endDate_idx" ON "takeout_permissions"("studentId", "status", "startDate", "endDate");

-- 创建索引
CREATE UNIQUE INDEX "takeout_pickups_activeKey_key" ON "takeout_pickups"("activeKey");

-- 创建索引
CREATE INDEX "takeout_pickups_pickupDate_meal_status_idx" ON "takeout_pickups"("pickupDate", "meal", "status");

-- 创建索引
CREATE INDEX "takeout_pickups_studentId_pickupDate_idx" ON "takeout_pickups"("studentId", "pickupDate");

-- 添加外键
ALTER TABLE "takeout_permissions" ADD CONSTRAINT "takeout_permissions_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "takeout_permissions" ADD CONSTRAINT "takeout_permissions_homeroomClassId_fkey" FOREIGN KEY ("homeroomClassId") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "takeout_permissions" ADD CONSTRAINT "takeout_permissions_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "takeout_permissions" ADD CONSTRAINT "takeout_permissions_revokedById_fkey" FOREIGN KEY ("revokedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "takeout_pickups" ADD CONSTRAINT "takeout_pickups_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "takeout_pickups" ADD CONSTRAINT "takeout_pickups_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "takeout_permissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "takeout_pickups" ADD CONSTRAINT "takeout_pickups_confirmedById_fkey" FOREIGN KEY ("confirmedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "takeout_pickups" ADD CONSTRAINT "takeout_pickups_voidedById_fkey" FOREIGN KEY ("voidedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

