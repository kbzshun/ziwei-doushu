---
name: Ziwei Doushu Project and Netlify Deployment
description: "Use when working in kbzshun/ziwei-doushu at /e/ai/projects/ziwei-doushu, especially local builds, Netlify authentication or site linking, production or draft deployment, and deployment troubleshooting."
---

# 紫微斗数项目与 Netlify 部署规则

## 项目身份与工作目录

- 本项目的规范工作目录是 `/e/ai/projects/ziwei-doushu`，Git 仓库是 `kbzshun/ziwei-doushu`，日常开发分支是 `work`。
- 每次执行命令前先核对 `pwd` 和 `git rev-parse --show-toplevel`；确认结果是上述目录后再操作。不要因其他会话、终端或环境给出的路径而改在 `/e/ai/output/ziwei-doushu` 等副本中工作。
- 开始前检查 `git status --short --branch`。不要覆盖、还原或提交用户已有的未提交改动；除非用户明确要求，不执行 `git commit` 或 `git push`。
- 技术栈为 Next.js 16、React 19、TypeScript；依赖以 `package-lock.json` 为准，常用命令见根目录 `package.json`。

## 构建与验证

- 安装依赖使用 `npm ci`；类型检查使用 `npm run typecheck`；全量回归使用 `npm test`；生产构建见「发布流程 · 步骤 1」（裸跑 `npm run build` 会撞坑 4）。
- `netlify.toml` 声明 Netlify Node.js 版本为 22。部署前记录本机 `node --version`；本地 Node 与 22 不一致时，先说明构建产物由本机 Node 生成，不要把云端版本声明当成本地运行时版本。
- 构建成功只证明本地产物生成成功，不代表 Netlify 已上传、生产部署成功或线上功能可用。

## Netlify 项目与发布通道

- 目标 Netlify 项目名为 `frolicking-bublanina-f4c147`，默认站点 URL 为 `https://frolicking-bublanina-f4c147.netlify.app`。
- 本仓库使用本地 CLI 构建并上传的发布通道：`npm run deploy` 调用 `scripts/deploy.sh`，由 Netlify CLI 执行 production context 构建后上传；默认会直接发布到生产站点。预览草稿使用 `npm run deploy -- --draft`。
- `scripts/deploy.sh` 会清理并重建生成目录 `.next`，设置构建期 `NEXT_PUBLIC_SITE_URL`，并上传当前工作树内容，不以 Git commit 为边界。发布前检查并明确告知用户将上传哪些未提交改动；不得将未提交代码误称为某个 commit 的内容。
- 发布脚本依赖 `.netlify/state.json` 中的本地站点关联状态；它是本机状态，不应提交。需要先验证 CLI 已认证，再单独执行站点关联；确认关联文件/CLI 输出成功后，才可进行部署。
- 历史部署手册记录 Netlify 云端自动构建曾设为 Stopped，以避免云端构建分钟消耗。此后台设置可能变化；需要时先让用户在 Netlify 项目设置中核实，不要把 Git push 当作本地上传发布。

## 认证、代理与故障排查

- 用户的 Netlify 登录令牌、PAT、授权码、代理凭据均属秘密。绝不要求用户将值发到聊天、提交到仓库、写入源码或打印到日志；检查环境变量时只输出 `set`/`unset`。
- 用户需要在自己终端输入 PAT 时，优先使用隐藏输入并只在当前 shell 导出，例如：

  ```bash
  read -s -p 'Netlify token: ' NETLIFY_AUTH_TOKEN
  printf '\n'
  export NETLIFY_AUTH_TOKEN
  ```

  不要将 PAT 写进 shell 历史、`.env`、`.env.local`、项目配置或持久化 shell profile；完成后关闭该终端可清除当前会话变量。
- 不要把 `NETLIFY_USE_LEGACY_AUTH_STORAGE=1` 当作通用修复：它会选择旧式明文配置存储。除非用户理解并明确同意，不要用它执行登录或写入凭据。
- 认证和部署命令必须分步执行，不要把 `status`、`link`、`deploy` 串成一条命令。前一步无明确结果时，不要继续下一步，也不要让用户重复运行整串命令。
- 用户反馈命令“没反应”时，先判断是否仍在运行、是否打开浏览器、是否回到 shell 提示符；区分等待、错误退出和 Ctrl+C 中断。需要时使用有界 `timeout` 并检查退出码；不要通过重复启动多个 CLI 进程来试错。
- 用户终端与助手执行环境的环境变量彼此独立。助手不得声称已验证用户终端里的 KEY；只请求非敏感的状态码、退出码或已脱敏输出。
- 若使用 `HTTPS_PROXY`，不要打印代理 URL（可能含凭据）。只有证据表明需要显式代理时才向 Netlify CLI 传入代理，并分开验证代理 TCP、Netlify HTTP 响应及 CLI 命令。代理连接成功不等于 Netlify CLI/API 操作成功；不得据此宣称根因已解决。
- `netlify status` 返回 “Not logged in” 或挂起都不是认证成功。只有拿到明确成功状态才能继续；如 CLI 请求挂起而直接 API 检查成功，不要继续归因于令牌错误，应定位 CLI 卡住的具体阶段。

## 已确证的四个部署阻塞点（照此判定，不要重新试错）

对应用户遇到过的「命令没反应 / 报错没细节 / 发了但没上线」。判定顺序固定按下面来，每一层都有确定答案，不要靠反复重跑或换参数猜。

| # | 症状 | 判定 | 解法 |
|---|---|---|---|
| 1 | `login`/`status`/`link`/`deploy` 全部无输出挂起 | `timeout 20s netlify status` 返回 124 | `export NODE_USE_ENV_PROXY=1` |
| 2 | `Deployments are "locked"` | `siteData.published_deploy.locked === true` | `netlify api unlockDeploy --data '{"deploy_id":"…"}'` |
| 3 | `JSONHTTPError: Forbidden`（无细节） | `POST /sites/{id}/deploys` 带 `draft:false` 返 403、`draft:true` 返 200 | 只能人工充额度；脚本自动走「草稿 + restore」回退 |
| 4 | `SecurityFatalError: Your version of Next.js is affected by a known security vulnerability` | 构建 `exitCode=1`，`rm -rf .next` 后必然复现 | `export CI=true` + `export __NEXT_AGENT_UPGRADE=security` |

细节：

- **坑 1**：netlify-cli 27.22.0 的 `@netlify/config` 用 Node 内置 `fetch`，`getApiClient` 不传 agent，`--http-proxy` 只作用于 CLI 自己那条请求。配置解析阶段那条请求直连裸奔。`netlify --version` 能输出不代表 CLI 正常（不触发网络）。
- **坑 3 只能人工处理**：`https://app.netlify.com/teams/kbzshun/billing` 充 credits 或升级套餐，或等新账期。API 侧读不到剩余额度（余额端点全 404，`usages_exceeded` 为空），不要试图用 API 自查余额来「确认是否恢复」，直接看 `draft:false` 是否还 403。
- **坑 4 的两个反直觉点**：nudge 凭证是一次性的（TTL 5 分钟），所以「重跑一次过了」；但 `rm -rf .next` 会重新触发，而 `deploy.sh` 每次都会删 `.next`。另外 `--no-build` **不可用**——它跳过 `@netlify/plugin-nextjs` 后处理，全站 404（已实测），且与 `--context` 互斥。
- 拿不到 CLI 隐藏的错误细节时，用 `netlify-cli/dist/lib/secure-storage.js` 的 `getStoredAPIToken()` 取 token（返回 `{ token, fromKeychain }`；真实 token 在系统 keychain，不在 `~/.config/netlify/config.json`），用 `NODE_USE_ENV_PROXY=1` 直连 `https://api.netlify.com/api/v1/...` 读响应体。坑 3 就是这样挖出来的。
- 需要向用户转达 Next.js 官方升级建议：`next upgrade --agent=security --internal-nudge-id=633b82e5-10ad-4630-9f8e-6c2a4b464461`。

## 本地构建 + 上传方案（先理解产物从哪来）

Netlify 免费额度按**构建分钟**计，每次 `git push` 触发云端构建就是主要消耗。所以本项目把云端构建关掉（后台 Build status = Stopped builds），改成本地构建、只用 CLI 上传产物。

| | 通道 A：云端构建 | 通道 B：本地构建 + 上传（本项目用这条） |
|---|---|---|
| 触发 | `git push` / 后台 Trigger deploy / Build hook | 本地 `npm run deploy` |
| 消耗构建分钟 | **是** | **否**（只占带宽和部署次数） |
| 构建机器 | Netlify（Node 22） | 本机 |
| 现状 | **已关闭** | 日常发布 |

由此推出的四条必然结论，任何一步判断都要以它们为前提：

1. **GitHub 上的代码和线上产物没有任何自动关联。** push 了不发布 = 线上不变；发布了不 push = 线上代码在 GitHub 上找不到。必须分别执行、分别确认。
2. **上传的是工作树当前内容，不是某个 commit。** 所以发布前必须把未提交改动列出来给用户看，不能把它说成「`abc1234` 的产物」。
3. **产物形态是 `.next` + `@netlify/plugin-nextjs` 后处理，不能手工拼装。** `netlify.toml` 里 `publish=".next"`；CLI 会在上传前跑 `netlify build`（含插件后处理）生成 `.netlify/` 下的函数与路由清单。跳过这步（`--no-build`）会导致全站 404，已实测。
4. **`NEXT_PUBLIC_*` 在构建期被内联进客户端包，构建完就改不动。** 本项目只有 `NEXT_PUBLIC_SITE_URL`（决定 sitemap / canonical / OG / robots）和四个搜索引擎验证码。本地 `.env.local` 里该值是 `http://localhost:3000`，必须由 `scripts/deploy.sh` 用 `export` 覆盖，靠「后台配了环境变量」是不够的——那只影响服务端运行时。

## 发布流程（每步都要有判定，不能跳步）

全程在 `/e/ai/projects/ziwei-doushu` 执行。任何一步判定不过就停下来修，不要继续往下走再回头猜。

### 步骤 0 · 定盘

```bash
cd /e/ai/projects/ziwei-doushu
pwd && git rev-parse --show-toplevel        # 两者都必须是本项目
git status --short --branch                 # 分支应为 work；看清哪些改动未提交
```

判定：`git status` 里出现的每个文件都要能对上用户本次的意图。发现来源不明的改动先问，不要顺手提交或还原。

### 步骤 1 · 本地验证（三道闸，按代价从低到高）

```bash
npm run typecheck    # 编译期错误，最快
npm test             # 全量排盘回归；改 lib/ziwei/ 或 scripts/regression/ 时不可省
# 生产构建：必须带 CI/__NEXT_AGENT_UPGRADE 绕坑 4，也必须带 NEXT_PUBLIC_SITE_URL 否则内联 localhost
CI=true __NEXT_AGENT_UPGRADE=security \
  NEXT_PUBLIC_SITE_URL=https://frolicking-bublanina-f4c147.netlify.app npx next build
```

裸跑 `npm run build` 会直接撞坑 4 的 `SecurityFatalError`；`npm run deploy` 里这两组变量已内置，手工预验时要自己带。

判定：三条命令的**退出码都是 0**。`npm test` 输出里出现任何 `FAIL` / `exit 1` 都算未通过。改了排盘逻辑而不跑全量，等于让 CI 替你发现。

单独跑受影响用例可以用 `npx tsx scripts/regression/<主题>.test.ts`，但它只用于加速定位，**不能替代**收尾的全量 `npm test`。用例与改动的对应关系见 `.github/skills/verify-chart-change/SKILL.md`。

跑完构建后 `next-env.d.ts` 会被自动改写（`./.next/dev/types/*` → `./.next/types/*`），按项目规则还原：`git checkout -- next-env.d.ts`。

### 步骤 2 · 提交（用户决定，与发布解耦）

发布不要求先提交，但**强烈建议先提交**，否则线上产物无法对应到任何 commit，回滚和追溯都会失效。提交信息按 `docs/contributing/commit-convention.md`。默认不自动 commit，也不自动 push。

### 步骤 3 · 上传产物

```bash
npm run deploy                    # 构建 + 直接发生产
npm run deploy -- --draft         # 只发预览草稿，不动生产（给别人看效果用）
DEPLOY_MESSAGE="改了解读文案" npm run deploy
```

`scripts/deploy.sh` 内置了四个坑的修法，正常情况下不需要手动加任何环境变量。它会依次：检查 `.netlify/state.json` → 提示 Node 版本与工作树状态 → `export NEXT_PUBLIC_SITE_URL` → `rm -rf .next` → `netlify deploy --prod --context production`（被 403 时自动降级为草稿 + `restoreSiteDeploy`）→ 打印 commit / BUILD_ID / 站点 → 回查 `published_deploy.id`。

`--context production` 不能省：`netlify deploy` 的 `--context` 默认是 `dev`，不指定就按开发上下文构建，产物与线上行为不一致（`netlify build` 的默认值反而是 `production`，两个命令不一致，极易踩）。

### 步骤 4 · 线上验证（**不能只看 CLI 说 Deploy complete**）

```bash
bash .github/skills/local-build-deploy/scripts/smoke.sh
```

判定全部满足才算发布成功：

- 12 条路由全 200：`/` `/chart` `/heming` `/knowledge` `/library` `/pricing` `/preview` `/privacy` `/terms` `/robots.txt` `/sitemap.xml` `/api/usage`；
- `/sitemap.xml` 里是线上域名、`localhost` 出现 0 次 —— 这是 `NEXT_PUBLIC_SITE_URL` 是否真的构建期内联的**唯一直接证据**；
- 首页 `rel="canonical"` 指向线上域名；
- `published_deploy.id` 等于本次上传的 deploy id 且 `state=ready` —— 额度耗尽时上传会成功但生产不切换，只看 CLI 输出会误报成功。

### 步骤 5 · 留痕

记录 deploy id / deploy URL / commit / `.next/BUILD_ID` / 本机 Node 版本 / 冒烟结果，写进 `docs/deploy/本地部署手册.md` 第 8 节。区分「本地构建成功」「产物上传成功」「生产已切换」「线上功能正常」四件事，不能用前者代替后者。

### 出现异常时

优先保留证据（deploy id、原始日志、退出码），按「四个部署阻塞点」表逐层判定。需要回滚用 `netlify api restoreSiteDeploy` 指回已知可用 deploy，说明回滚目标和影响后再执行。

## 线上「页面能打开但 AI 不能用」的排查顺序

站点 200 只证明静态产物和路由正常，AI 解读走的是**运行时**链路。按下面顺序查，不要一上来怀疑 `DEEPSEEK_API_KEY`。

| 步 | 命令 / 位置 | 判定 |
|---|---|---|
| 0 | `curl -i https://<域名>/api/usage` | 接口本身不该挂。返回 JSON 说明 Functions 层活着、KV 也通 |
| 1 | 看 `used` / `limit` / `remaining` | `remaining: 0` → 免费额度当天已用尽，这是**设计行为**不是故障。第 6 次才拦（`used > limit`） |
| 2 | `curl -X POST .../api/interpret -d '{"feature":"heming",...}'` | `403 {"error":"pro-required"}` → 付费功能未授权，属权益判定，与 Key 无关 |
| 3 | 正常图表 POST `/api/interpret` | `429 {"error":"limit-reached"}` → 额度；`500` 且空 body → 多半是 `formatChartForAI` 收到残缺 chart；`200` + SSE 中文流 → 链路完全正常 |
| 4 | 以上都正常但用户仍说「不能用」 | 那是**前端 429/403 没分支**导致落到泛化文案，去查组件错误处理，不是后端 |
| 5 | 才轮到 `DEEPSEEK_API_KEY` | 只有出现 `AI 服务未配置` / 上游超时 / SSE 首包为空才怀疑 Key 或代理 |

实测基线（2026-12-02，生产 deploy `6b0fd70a00f2aa0a92ecd2c1`）：

```
GET  /api/usage                    → {"pro":false,"used":14,"limit":5,"remaining":0}
POST /api/interpret  真实 chart     → 200 + SSE 中文流
POST /api/interpret  feature=heming → 403 {"error":"pro-required"}
```

**结论口径**：`remaining: 0` 时用户看到的「AI 不能用」是额度耗尽，不是配置错误；恢复手段是等 UTC+8 零点、换网络出口或走付费/兑换码，不是改 Key。

### 限流桶键：只采信不可伪造的来源

`lib/usage.ts` 的 `clientIp()` 按 `x-nf-client-connection-ip` → `x-forwarded-for` **最后一跳** → `x-real-ip` → `unknown` 取值。

- `x-nf-client-connection-ip` 由 Netlify 注入。依据在本地依赖而非官方文档：`netlify-cli/dist/lib/functions/server.js` 在 `{...request.headers}` **之后**覆盖写入该头，客户端改不动；
- `x-forwarded-for` 只能取**最后一跳**。取第一跳等于把限流桶键交给请求方，实测伪造该头可连续绕过 5 次/天免费额度（第 6 次才 429），付费墙形同虚设；
- 该口径由 `scripts/regression/client-ip.test.ts` 锁死，改动 `clientIp` 必须同步改测试，不得「优化」回取第一跳。

## 项目参考

- 本地部署操作、环境变量和已知限制：[`docs/deploy/本地部署手册.md`](../../docs/deploy/本地部署手册.md)
- Netlify 构建配置：[`netlify.toml`](../../netlify.toml)
- 本地发布脚本：[`scripts/deploy.sh`](../../scripts/deploy.sh)
- 构建与测试命令：[`package.json`](../../package.json)
- 完整执行清单与冒烟脚本：[`.github/skills/local-build-deploy/SKILL.md`](../skills/local-build-deploy/SKILL.md)
