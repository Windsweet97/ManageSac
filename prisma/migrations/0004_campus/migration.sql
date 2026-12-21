CREATE TABLE "campus_records" (
 "id" TEXT PRIMARY KEY, "kind" TEXT NOT NULL, "studentId" TEXT,
 "authorId" TEXT NOT NULL, "data" JSONB NOT NULL, "state" TEXT NOT NULL,
 "history" JSONB NOT NULL, "revision" INTEGER NOT NULL DEFAULT 0,
 "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "updatedAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "campus_records_kind_studentId_state_idx" ON "campus_records" ("kind","studentId","state");
