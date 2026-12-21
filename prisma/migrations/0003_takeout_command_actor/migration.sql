-- 添加回执操作者的外键
ALTER TABLE "takeout_commands" ADD CONSTRAINT "takeout_commands_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

