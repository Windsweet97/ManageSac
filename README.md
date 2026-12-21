# ManageSac

請先閱讀 [校園工作台、請假示範及整合契約](docs/campus.md)。下方為原 ChenIT 腳手架說明，工作台及門衛導覽已擴充。

# managesaie 模块开发脚手架

这个仓库供外部开发者独立开发新业务模块。示例业务是外卖领取，班主任为本班学生设置放行规则，门岗按当天餐次确认领取。仓库包含前后端、数据库迁移和虚构账号，运行时只需要本机 PostgreSQL。

## 五分钟上手

准备 Node.js 22（22.9 及以上）或 24、pnpm 9 和 Docker Compose。以下命令都在仓库根目录执行。首次下载依赖和镜像的时间取决于网络。

```sh
docker compose up -d --wait
pnpm run setup
pnpm dev
```

打开 <http://localhost:3000/login>，选择「教师」并点「一键登录」。在「外卖管理」为示例学生 B 设置今天的午餐。用顶栏切换到「示例门岗」，选「午餐」，点学生卡片确认领取，再到「已领取」查看或撤销。种子中示例学生 A、F 已有三餐放行规则，可直接体验门岗流程。

根项目的 `setup` 脚本依次执行依赖安装、Prisma Client 生成、增量迁移、种子导入及共享包构建。**请完整输入 `pnpm run setup`**。pnpm 9 将裸命令 `pnpm setup` 用于配置 pnpm 自身。重复初始化会保留已经创建的业务记录。停止开发服务用 Ctrl+C，停止数据库用 `docker compose stop`，数据保存在本项目专用卷中。

本地配置由根脚本读取 `.env.example`，无需复制配置文件。PostgreSQL 监听本机 55432，后端默认 3001。浏览器通过同源 `/api` 访问后端。需要避开本机已用端口时，例如运行 `PORT=3100 BACKEND_PORT=3101 pnpm dev`。传入的环境变量优先于示例配置。前端开发默认轮询文件变化，避免共享目录的文件监听数量限制。

**严禁直接运行 `next dev` 或 `next build`。** 前端开发、构建脚本会先执行保护脚本，检查构建目录，断开旧产物中的软链接并保留链接目标。保持各级 `node_modules` 为本机真实目录。

## 项目结构

```text
apps/backend/       NestJS 10、全局鉴权、公共范围查询、外卖模块、后端模板
apps/frontend/      Next.js App Router、React、Tailwind、Zustand、模块页面及组件测试
packages/shared/    八种角色、数据库角色映射、JWT 类型、虚构账号目录
prisma/             公共表和业务表、分开的迁移、可重复执行的种子
scripts/            项目初始化
docs/               接入契约、界面规范、示例规范、合并指南
```

## 测试身份

每个角色均可一键登录。按角色进入时选中该角色的第一个种子用户，也可以指定具体用户。每次切换都重新签发一小时访问令牌，页面按新身份重新加载。当前会话保存在本标签页的会话存储中。

| 数据库角色     | 测试账号      | 可体验的范围                         |
| -------------- | ------------- | ------------------------------------ |
| ADMIN          | 示例管理员    | 全校规则和今日领取，只读             |
| PRINCIPAL      | 示例校长      | 全校规则和今日领取，只读             |
| COORDINATOR    | 示例协调员    | 示例一班所属年级，只读               |
| TEACHER        | 示例教师 A、B | A 管一班学生 A–E，B 管二班学生 F–J   |
| STUDENT        | 示例学生 A–J  | 工作台，名册模板仅本人               |
| PARENT         | 示例家长 A、B | 工作台，名册模板分别关联学生 A、F    |
| DORM_MANAGER   | 示例宿管      | 工作台                               |
| SECURITY_GUARD | 示例门岗      | 直接进入今日门岗名单，确认或撤销领取 |

开发登录为 `POST /api/auth/dev-login`。请求体可用 `{"role":"Teacher"}`、`{"role":"TEACHER"}` 或 `{"userId":"00000000-0000-4000-8000-000000000005"}`。前两种选择示例教师 A，编号示例选择教师 B。一次只传一个选择器。数据库存大写角色码，JWT 的 `role` 使用共享枚举，例如 `SecurityGuard`。接口返回 `accessToken`、`expiresIn` 和用户，后续请求使用 Bearer 认证。生产模式移除开发登录路由。

## 开发与验证

```sh
pnpm --filter backend exec prisma generate
pnpm typecheck
pnpm lint
pnpm test
pnpm --filter backend test:coverage
pnpm --filter frontend build
node apps/frontend/scripts/prepare-next-build.mjs
```

数据库测试先探测 `DATABASE_URL`。可连接时会创建独立的临时数据库模式，执行实际迁移和种子，完成后清理该模式。数据库无法连接时仅跳过数据库用例。覆盖率验收需要运行数据库，覆盖外卖规则、服务、行政班范围及模板服务。前端组件测试使用 jsdom。

## 复制一个新模块

1. 将 `apps/backend/src/modules/_template` 复制为同级新目录，例如 `clubs`。将文件名、类名、导入和控制器路径中的 `template/Template` 替换为 `clubs/Clubs`，将模块加入 `AppModule.imports`。
2. 将 `apps/frontend/src/app/(main)/_template` 复制为同级 `clubs`，把页面的 API 路径改为 `/clubs/students`。下划线目录是 Next.js 私有目录，复制为普通目录后才生成页面路由。
3. 在 `apps/frontend/src/components/layout/navigation.ts` 向教师、家长、学生注册 `/clubs`，与模板控制器的角色一致。主布局使用该菜单登记入口。新模块若有详情页，应同时登记相应路由的访问规则与面包屑。
4. 先验收模板中的本人、亲子和班主任范围，再添加模块自己的表、写操作和测试。以示例规范的结构记录需求、角色矩阵、接口与验收条件。

接入前阅读 [模块接入契约](docs/module-integration-contract.md) 和 [界面规范](docs/ui-guidelines.md)。可运行的业务范本见 [外卖领取规范](docs/modules/takeout-spec.md)，交付步骤见 [合入主项目指南](docs/merge-back-guide.md)。
