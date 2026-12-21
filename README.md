# ManageSac

[校園服務與請假流程](docs/campus.md) · [合併與雙語介面](docs/bilingual.md)

校园业务模块开发脚手架。用外卖领取跑通班主任设置规则、门岗确认领取、管理人员查看进度的完整流程。内置 8 种身份、19 个虚构账号和两个行政班。

## 本地运行

准备 Node.js 24 或 22.9+（22.x）、pnpm 9.15.4 和 Docker Compose。在仓库根目录执行以下命令。

```sh
docker compose up -d --wait
pnpm run setup
pnpm dev
```

打开 [本地登录页](http://localhost:3000/login)，选择「教师」并点「一键登录」。

1. 用示例教师 A 进入「外卖管理」，勾选学生 B、C，设置今天的午餐。
2. 在右上角切换到示例门岗，选「午餐」，点学生 B 并确认领取。
3. 切回教师查看「今日领取」。撤销放行规则后，已领取记录仍保留。门岗可在当天撤销确认。

学生 A、F 已有三餐规则，也可直接用门岗体验。教师 A 管一班 A–E，教师 B 管二班 F–J。管理员、校长只读全校，协调员只读九年级。学生、家长和宿管没有外卖入口。

## 环境与数据

- 已有 PostgreSQL 16 时，可导出专用开发库的 `DATABASE_URL` 并省略 Docker。环境变量优先于 [示例配置](.env.example)。默认数据库端口为 55432，学校时区为 `Asia/Singapore`。
- `pnpm run setup` 按锁文件安装、生成 Prisma Client、应用迁移、构建共享包并导入示例数据。请保留 `run`，裸命令 `pnpm setup` 会配置 pnpm 自身。
- 改端口可用 `PORT=3100 BACKEND_PORT=3101 pnpm dev`。热更新默认监听文件，网络盘可设置 `WATCHPACK_POLLING=1200`。按 Ctrl+C 停止开发服务，`docker compose stop` 保留数据库卷。
- 登录仅用于本地演示。会话在当前标签页保留一小时。生产模式关闭示例登录，接入时使用主项目认证和独立密钥。

## 验证

| 命令                 | 作用                               |
| -------------------- | ---------------------------------- |
| `pnpm check`         | 格式、类型、ESLint、单元与集成测试 |
| `pnpm test:coverage` | 前端与后端核心覆盖率，需连接数据库 |
| `pnpm build`         | 构建共享包、后端和前端             |
| `pnpm bench`         | 用 1,000 名虚构学生做服务层基准    |
| `pnpm assets`        | 按页面统计首屏资源的 gzip 字节数   |

首次运行浏览器测试前，安装 Playwright 的浏览器。

```sh
pnpm --filter frontend exec playwright install --only-shell chromium webkit firefox
pnpm test:e2e
```

数据库测试在独立的临时 schema 中执行，账号需有建 schema 权限。数据库不可用时，普通测试会跳过集成用例，验收时运行 `REQUIRE_DATABASE=1 pnpm check`。前端构建、资源统计和端到端测试使用构建目录，先停止同一目录的开发服务。始终使用包脚本，以执行构建目录的软链接保护。

## 开发文档

[添加模块](docs/module-integration-contract.md) · [外卖接口与权限](docs/modules/takeout-spec.md) · [界面规范](docs/ui-guidelines.md) · [性能对照](docs/performance.md) · [合入主项目](docs/merge-back-guide.md)
