# 合入主项目指南

## 目录对位

| 交付位置                                 | 集成位置与处理方式                                                                                                     |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| apps/backend/src/modules/<模块>/         | 对齐主项目同级业务目录 apps/backend/src/<模块>/，调整相对导入，并在 apps/backend/src/app.module.ts 的 imports 注册模块 |
| apps/frontend/src/app/(main)/<模块>/     | 合入同名路由目录，继续使用主项目的 API 客户端、鉴权状态、按钮和反馈组件                                                |
| packages/shared/src/                     | 仅提交新模块实际需要的类型差异，复用已有 RoleCode                                                                      |
| prisma/schema.prisma、prisma/migrations/ | 抽取模块枚举、模型、外键、索引和必要反向关系，按目标库现状重排增量迁移                                                 |
| docs/modules/<模块>-spec.md              | 随同测试和角色矩阵交付，记录已批准的接口、字段和规则                                                                   |

开发登录、虚构账号、种子、公共表基线、脚手架布局和一键切换身份控件属于本地环境。合入时保留主项目已有认证、公共数据、布局与前端构建保护。主项目已有外卖模块，示例用于比对，新业务合入自己的模块目录。

## 迁移重排

1. 以目标分支最新 schema 和迁移序列为基准，逐字段比对公共模型、外键目标、枚举值、映射名和删除行为。公共表变更附书面申请。
2. 在集成分支加入本模块新增模型。脚手架的 `0001_public` 用于空库初始化，集成时跳过。已有外卖表也应跳过，按新业务重新生成目标分支上的下一条增量迁移。
3. 检查 SQL 仅创建获准的表、约束、索引或回填步骤。保留目标库已应用迁移的原始顺序与校验和。
4. 在一次性 PostgreSQL 16 库先应用旧版本迁移并写入虚构旧记录，再应用新迁移，验证旧记录、默认值、外键和唯一约束。另从空库回放完整序列，再生成 Prisma Client 并执行测试。

## 身份、路由与菜单

数据库枚举位于根 schema，会话角色位于 `packages/shared/src/enums.ts`。保持八种角色及原有大小写映射。后端对齐 `common/guards`、`common/decorators`、JWT 策略和行政班范围工具。全局鉴权后由控制器声明获准角色；门岗的任何新入口都必须显式评审最小投影。

脚手架的全局 API 前缀为 `/api`；主项目当前在 `apps/backend/src/main.ts` 挂载 `/api/v1`。控制器保留模块相对路径，前端交由 `apps/frontend/src/lib/api.ts` 的基础路径适配。主项目已有全局幂等拦截器，集成时核对键作用域、事务回执、重放前授权与并发结果，避免两套缓存分别返回不同结果。保留现有幂等响应约定，并对齐模块写回执。

脚手架菜单在 `apps/frontend/src/components/layout/navigation.ts`。主项目在 `components/layout/Sidebar.tsx` 注册角色菜单，在 `components/layout/breadcrumb-routes.ts` 注册路由标签；路径均相对 `apps/frontend/src`。需要专用落地页时检查 `app/(main)/layout.tsx` 的登录后跳转。使用主项目现有顶栏与角色来源。

## 交付验收

逐个角色验证侧栏、直接进入页面和直接调用 API 的结果。用两名班主任、不同家长及学生检验跨对象访问，确认敏感写操作带审计与幂等键。重复提交一次、并发提交一次，并在转班后重试旧请求。最后运行类型检查、静态检查、单元与组件测试、数据库集成测试及核心覆盖率门禁。前端通过受保护的包脚本构建，构建结束后再次执行保护脚本。

## 脚手架移植对照

这里的源路径和目标路径均相对于各自仓库根目录。可用这张表定位需要对比的实现。

| 主项目源路径                                                                                                                             | 脚手架目标路径                                                                                                  | 处理                                                                       |
| ---------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| 根及三个工作区的 package.json、各级 tsconfig、根 ESLint 和 Prettier 配置、turbo.json、pnpm-workspace.yaml                                | 各自同名位置                                                                                                    | 保留工具链版本，按实际使用裁剪依赖与任务                                   |
| apps/backend/vitest.config.ts、apps/frontend/vitest.config.ts、apps/frontend/eslint.config.mjs                                           | 各自同名位置                                                                                                    | 后端覆盖率改为示例核心，前端沿用 jsdom 与路径别名                          |
| packages/shared/src/enums.ts、types/auth.ts（位于同一 src 下）                                                                           | 同名文件                                                                                                        | 保留八角色与访问令牌字段，补充双向角色表示的登录适配                       |
| prisma/schema.prisma                                                                                                                     | prisma/schema.prisma                                                                                            | 按字段提取公共模型与外卖模型，新增模块幂等回执                             |
| apps/backend/src/common/decorators/{public,roles}.decorator.ts、common/guards/{jwt-auth,roles}.guard.ts、auth/strategies/jwt.strategy.ts | 后端 src 下同名位置                                                                                             | 保留 Passport、元数据与守卫顺序，使用本地示例登录                          |
| apps/backend/src/common/utils/{homeroom-scope,school-date}.ts、common/types/authenticated-request.type.ts                                | 后端 src 下同名位置                                                                                             | 保留当前行政班、年级与自然日语义                                           |
| apps/backend/src/takeout/ 的 controller、service、module、write guard、DTO、rules、rules.test、today.test                                | apps/backend/src/takeout/ 下同名文件                                                                            | 裁剪头像与外部依赖，幂等回执与业务写入同一事务                             |
| apps/backend/src/takeout/takeout.database.test.ts、common/guards/roles.guard.test.ts                                                     | 后端 src 下同名测试                                                                                             | 改用隔离数据库模式和外卖角色矩阵                                           |
| apps/frontend/src/app/(main)/layout.tsx、components/layout/{TopBar,Sidebar,AppBreadcrumb,breadcrumb-routes}                              | apps/frontend/src/app/(main)/layout.tsx、src/components/layout/{IdentityPicker.tsx,navigation.ts}（均位于前端） | 重写为共用会话的最小外壳                                                   |
| apps/frontend/src/app/(main)/takeout/                                                                                                    | 前端同名目录                                                                                                    | 保留列表、设置表单、确认弹窗、门岗、规则工具与对应测试；头像改为姓名首字符 |
| apps/frontend/src/components/ui/{Button,Input,Select,EmptyState,ErrorState,ForbiddenState,SkeletonLoader,Toast}.tsx                      | 前端同名组件                                                                                                    | 保留页面实际使用的反馈和表单组件                                           |
| apps/frontend/tailwind.config.ts、postcss.config.js、src/app/globals.css、src/test/setup.ts                                              | 前端同名位置                                                                                                    | 保留主题、布局变量和测试初始化                                             |
| apps/frontend/scripts/prepare-next-build.mjs、prepare-next-build.node-test.mjs（同目录）                                                 | 前端 scripts 下同名文件                                                                                         | 原样保留保护脚本及其本机回归测试                                           |
| docs/takeout-management-spec.md                                                                                                          | docs/modules/takeout-spec.md                                                                                    | 保留业务、权限、接口、并发和验收约定                                       |
| docs/ui-design-spec.md、docs/ui_ux_baseline.md                                                                                           | docs/ui-guidelines.md                                                                                           | 提炼适用于独立模块的布局和交互要求                                         |

种子与账号目录、开发登录入口、前端身份选择器、两端模板、初始化脚本、迁移以及接入文档均在脚手架中编写。
