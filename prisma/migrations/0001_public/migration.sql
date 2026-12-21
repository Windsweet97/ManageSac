-- 创建枚举
CREATE TYPE "RoleCode" AS ENUM ('ADMIN', 'PRINCIPAL', 'COORDINATOR', 'TEACHER', 'STUDENT', 'PARENT', 'DORM_MANAGER', 'SECURITY_GUARD');

-- 创建枚举
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INACTIVE', 'PENDING_PASSWORD_CHANGE');

-- 创建枚举
CREATE TYPE "ParentRelationship" AS ENUM ('FATHER', 'MOTHER', 'GUARDIAN', 'OTHER');

-- 创建枚举
CREATE TYPE "CoordinatorScopeType" AS ENUM ('GRADE', 'PROGRAM', 'COURSE');

-- 创建枚举
CREATE TYPE "AcademicYearStatus" AS ENUM ('PLANNING', 'ACTIVE', 'ARCHIVED');

-- 创建枚举
CREATE TYPE "ClassType" AS ENUM ('HOMEROOM', 'ADVISORY', 'SUBJECT_CLASS');

-- 创建表
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "aliasName" VARCHAR(120),
    "preferredName" VARCHAR(120),
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "tokenVersion" INTEGER NOT NULL DEFAULT 0,
    "mustChangePassword" BOOLEAN NOT NULL DEFAULT false,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- 创建表
CREATE TABLE "roles" (
    "id" TEXT NOT NULL,
    "code" "RoleCode" NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- 创建表
CREATE TABLE "user_roles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id")
);

-- 创建表
CREATE TABLE "student_profiles" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "studentNumber" TEXT NOT NULL,
    "gradeLevel" TEXT NOT NULL,

    CONSTRAINT "student_profiles_pkey" PRIMARY KEY ("id")
);

-- 创建表
CREATE TABLE "parent_students" (
    "id" TEXT NOT NULL,
    "parentId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "relationship" "ParentRelationship" NOT NULL,
    "isPrimaryContact" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,

    CONSTRAINT "parent_students_pkey" PRIMARY KEY ("id")
);

-- 创建表
CREATE TABLE "coordinator_scopes" (
    "id" TEXT NOT NULL,
    "coordinatorId" TEXT NOT NULL,
    "scopeType" "CoordinatorScopeType" NOT NULL,
    "scopeId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "coordinator_scopes_pkey" PRIMARY KEY ("id")
);

-- 创建表
CREATE TABLE "academic_years" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "status" "AcademicYearStatus" NOT NULL DEFAULT 'PLANNING',
    "isActive" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "academic_years_pkey" PRIMARY KEY ("id")
);

-- 创建表
CREATE TABLE "classes" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "classType" "ClassType" NOT NULL,
    "academicYearId" TEXT NOT NULL,
    "gradeLevel" TEXT,
    "homeroomKey" VARCHAR(255),
    "archivedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "createdById" TEXT NOT NULL,

    CONSTRAINT "classes_pkey" PRIMARY KEY ("id")
);

-- 创建表
CREATE TABLE "homeroom_teacher_assignments" (
    "id" TEXT NOT NULL,
    "homeroomClassId" TEXT NOT NULL,
    "teacherId" TEXT NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMP(3),
    "activeKey" VARCHAR(36),
    "createdById" TEXT NOT NULL,
    "endedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "homeroom_teacher_assignments_pkey" PRIMARY KEY ("id")
);

-- 创建表
CREATE TABLE "homeroom_student_enrollments" (
    "id" TEXT NOT NULL,
    "homeroomClassId" TEXT NOT NULL,
    "studentId" TEXT NOT NULL,
    "effectiveFrom" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effectiveTo" TIMESTAMP(3),
    "activeKey" VARCHAR(80),
    "createdById" TEXT NOT NULL,
    "endedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "homeroom_student_enrollments_pkey" PRIMARY KEY ("id")
);

-- 创建表
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "event" TEXT NOT NULL,
    "actorId" TEXT,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT,
    "beforeSnapshot" JSONB,
    "afterSnapshot" JSONB,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- 创建索引
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- 创建索引
CREATE UNIQUE INDEX "roles_code_key" ON "roles"("code");

-- 创建索引
CREATE UNIQUE INDEX "user_roles_userId_roleId_key" ON "user_roles"("userId", "roleId");

-- 创建索引
CREATE UNIQUE INDEX "student_profiles_userId_key" ON "student_profiles"("userId");

-- 创建索引
CREATE UNIQUE INDEX "student_profiles_studentNumber_key" ON "student_profiles"("studentNumber");

-- 创建索引
CREATE UNIQUE INDEX "parent_students_parentId_studentId_key" ON "parent_students"("parentId", "studentId");

-- 创建索引
CREATE UNIQUE INDEX "coordinator_scopes_coordinatorId_scopeType_scopeId_key" ON "coordinator_scopes"("coordinatorId", "scopeType", "scopeId");

-- 创建索引
CREATE UNIQUE INDEX "academic_years_name_key" ON "academic_years"("name");

-- 创建索引
CREATE UNIQUE INDEX "classes_homeroomKey_key" ON "classes"("homeroomKey");

-- 创建索引
CREATE UNIQUE INDEX "homeroom_teacher_assignments_activeKey_key" ON "homeroom_teacher_assignments"("activeKey");

-- 创建索引
CREATE INDEX "homeroom_teacher_teacher_dates_idx" ON "homeroom_teacher_assignments"("teacherId", "effectiveFrom", "effectiveTo");

-- 创建索引
CREATE INDEX "homeroom_teacher_class_dates_idx" ON "homeroom_teacher_assignments"("homeroomClassId", "effectiveFrom", "effectiveTo");

-- 创建索引
CREATE UNIQUE INDEX "homeroom_student_enrollments_activeKey_key" ON "homeroom_student_enrollments"("activeKey");

-- 创建索引
CREATE INDEX "homeroom_student_student_dates_idx" ON "homeroom_student_enrollments"("studentId", "effectiveFrom", "effectiveTo");

-- 创建索引
CREATE INDEX "homeroom_student_class_dates_idx" ON "homeroom_student_enrollments"("homeroomClassId", "effectiveFrom", "effectiveTo");

-- 创建索引
CREATE INDEX "audit_logs_targetType_targetId_idx" ON "audit_logs"("targetType", "targetId");

-- 创建索引
CREATE INDEX "audit_logs_actorId_createdAt_idx" ON "audit_logs"("actorId", "createdAt" DESC);

-- 添加外键
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "parent_students" ADD CONSTRAINT "parent_students_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "parent_students" ADD CONSTRAINT "parent_students_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "coordinator_scopes" ADD CONSTRAINT "coordinator_scopes_coordinatorId_fkey" FOREIGN KEY ("coordinatorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "classes" ADD CONSTRAINT "classes_academicYearId_fkey" FOREIGN KEY ("academicYearId") REFERENCES "academic_years"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "homeroom_teacher_assignments" ADD CONSTRAINT "homeroom_teacher_assignments_homeroomClassId_fkey" FOREIGN KEY ("homeroomClassId") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "homeroom_teacher_assignments" ADD CONSTRAINT "homeroom_teacher_assignments_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "homeroom_teacher_assignments" ADD CONSTRAINT "homeroom_teacher_assignments_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "homeroom_teacher_assignments" ADD CONSTRAINT "homeroom_teacher_assignments_endedById_fkey" FOREIGN KEY ("endedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "homeroom_student_enrollments" ADD CONSTRAINT "homeroom_student_enrollments_homeroomClassId_fkey" FOREIGN KEY ("homeroomClassId") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "homeroom_student_enrollments" ADD CONSTRAINT "homeroom_student_enrollments_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "homeroom_student_enrollments" ADD CONSTRAINT "homeroom_student_enrollments_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- 添加外键
ALTER TABLE "homeroom_student_enrollments" ADD CONSTRAINT "homeroom_student_enrollments_endedById_fkey" FOREIGN KEY ("endedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

