# 添加业务模块

脚手架由 NestJS、Next.js、Prisma 和共享包组成。以下用 `clubs` 演示如何接入学生名册。

## 复制模板

1. 复制 [后端模板](../apps/backend/src/modules/_template) 为同级 `clubs`，替换文件名、类名、导入和控制器路径中的 `template`、`Template`。在 [AppModule](../apps/backend/src/app.module.ts) 注册模块。
2. 复制 [前端模板](<../apps/frontend/src/app/(main)/_template>) 为同级 `clubs`。将页面请求改成 `/clubs/students`，公共客户端会加上 `/api`。Next.js 的下划线目录不会注册为路由。
3. 在 [导航](../apps/frontend/src/components/layout/navigation.ts) 给教师、家长、学生登记 `/clubs`。新增详情页时同时处理访问条件和面包屑。
4. 按下表验证模板的查询范围，再添加业务模型、写操作和测试。参考 [外卖规范](modules/takeout-spec.md) 记录模块契约。

## 权限与数据

入口显式声明 `@Roles`，操作者只取自验签后的请求。DTO 拒绝未知字段。服务端按当前关系限定查询，批量写入逐项检查，在事务内重新授权。越权统一返回 403。

| 身份         | 约束                                                    |
| ------------ | ------------------------------------------------------- |
| 教师         | 行政班业务取当前班主任与当前在班关系的交集              |
| 学生、家长   | 学生只能查询本人，家长通过 `ParentStudent` 查询关联孩子 |
| 协调员       | 只查询已授权范围，空范围返回空集                        |
| 管理员、校长 | 分别声明读、写权限                                      |
| 门岗、宿管   | 只开放职责需要的入口与字段                              |

复用 [八个角色及映射](../packages/shared/src/enums.ts)。表、模型、枚举使用业务前缀。学生外键指向 `User.id`，学号来自 `StudentProfile.studentNumber`。姓名、联系方式与头像按需关联读取。新增角色或修改公共表需书面申请，说明用途、替代方案、字段类型、默认值与迁移影响。

## 写入与时间

- 每次逻辑写入携带 UUID 型 `Idempotency-Key`。按操作者隔离，重放前复验权限。同键同参返回原回执，异参返回 409。
- 业务变更、逐条审计和回执在同一事务提交。审计只写事件、操作者、目标、请求编号和必要的变更字段。任一失败整批回滚。并发使用唯一约束、条件更新和有界重试。
- 预约采用左闭右开区间。先校验 `start < end`，同一资源满足 `new_start < existing_end AND new_end > existing_start` 时冲突。自然日单独约定学校时区与边界。

交付前按 [合入指南](merge-back-guide.md) 验证迁移、权限、并发和回滚。业务代码、测试和规范一起交付。
