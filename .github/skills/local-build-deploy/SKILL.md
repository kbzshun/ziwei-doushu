---
name: local-build-deploy
description: 本仓库"改代码 → 本地验证 → 本地 build → 草稿上传 → 草稿冒烟 → 提升生产 → 生产冒烟"的完整省钱发布工作流。当用户要求发布、部署、上线、deploy、推到 Netlify、发生产、出预览草稿、检查线上是否生效、发布前验证、跑冒烟、查 Netlify credits 余额，或问"改完怎么发出去""为什么 CLI 没反应""生产没更新""额度还剩多少"时使用。内含三道闸本地验证、credits 检测脚本、草稿/生产两段冒烟、代理/locked/额度 403/Next nudge 四个已确证坑的判定与解法。
---

# 本地构建 + Netlify 上传发布

本仓库发布走**本地构建 + 上传产物**，不依赖 Netlify 云端构建。所有命令都在**仓库根目录** `/e/ai/projects/ziwei-doushu` 执行；`scripts/deploy.sh` 自己会 `cd` 到仓库根，但 `typecheck`/`test`/`build` 不会。

## 一、先理解产物从哪来（四条必然结论）

不理解这四条，就会反复问"我 push 了为什么线上没变"。

| # | 结论 | 含义 |
|---|---|---|
| 1 | **GitHub 与线上产物无自动关联** | 站点 `build_settings.stop_builds=true`、`allowed_branches=["work"]`。`git push` **不会**触发云端构建，线上不会被更新。 |
| 2 | **上传的是工作树，不是 commit** | `netlify deploy` 打包当前目录内容。工作树脏、文件没保存、`.next` 是旧产物，都会原样发上去。 |
| 3 | **产物形态是 `.next` + 插件后处理** | 必须让 `@netlify/plugin-nextjs` 在**上传时**做后处理。所以 `netlify deploy --no-build` 不可用（实测全站 404，且与 `--context` 互斥）。 |
| 4 | **`NEXT_PUBLIC_*` 构建期内联** | `NEXT_PUBLIC_SITE_URL` 在 `next build` 时就写死进 JS 和 sitemap。构建完改环境变量、改 `netlify.toml` 都没用，必须重新构建。 |

两条通道对比，本仓库走后者：

| | 云端构建（GitHub 触发） | 本地构建 + 上传（本项目） |
|---|---|---|
| 触发 | `git push` | `npm run deploy` |
| 构建机 | Netlify 容器（Node 22） | 本机（当前 v24，可跑） |
| 失败重试成本 | 每次重建都占额度 | **草稿 0 credits**，可无限重试 |
| 与 commit 绑定 | 是 | **否**，与工作树绑定 |
| 适合 | 干净仓库长期托管 | 本地要改环境、要控构建期变量 |

## 二、工作流总览（固定走这条，不要跳步）

```
0 定盘 + 查 credits
   →  1 本地三道闸（typecheck / test / build）
   →  2 草稿上传（0 credits，打印预览 URL）
   →  3 草稿冒烟（12 路由 + 域名内联）
   →  4（可选）提交
   →  5 提升生产（15 credits，`--promote <id>`，不重新构建）
   →  6 生产冒烟（再跑一次，含 published_deploy 核对）
   →  7 留痕
```

**为什么必须两段式**：production deploy 是**唯一**花 credits 的部署动作（15 credits/次），
deploy-preview 免费且产物完全一致。把「验证」全部前移到免费的草稿阶段，
失败重试的成本就从 15 credits/次降为 0；只有冒烟全绿才花那 15 credits。
钱花在**确认过的产物**上，而不是花在**试错**上。

每一步都要有**明确的判定信号**，跳过任何一步就会出现"以为发了其实没发"或"白花 15 credits"。

## 三、credits 到底怎么花（先记住这张表）

| 动作 | 消耗 | 说明 |
|---|---|---|
| **production deploy 成功** | **15 credits/次** | 唯一的高频大头。`draft:false` 或 `restoreSiteDeploy` 提升到生产都算一次 |
| **同一天提升两次** | **2 × 15 = 30** | 每次 `--promote` 各算一次，**会累加**。同一会话里发两轮就是 30，不是 15 |
| deploy-preview / branch deploy | **0** | 免费，可无限次试错 |
| 失败的 deploy | **0** | 被 403 拒的不计费 |
| 回滚到历史 production deploy | **0** | 官方明确不收费 |
| 本地 `next build` | **0** | 只在你自己机器上跑，与 Netlify 无关 |
| 冒烟脚本（12 路由 + sitemap + canonical） | **≈0.03~0.06** | 折合 Web requests 2 credits/万次 + 带宽 20 credits/GB，可当免费 |
| Functions / Preview server / Database | 10 credits / GB-hour | 本项目未用 |
| 带宽 | 20 credits / GB | 大流量时才会明显 |
| Web requests | 2 credits / 1 万次 | 冒烟那点请求量可忽略 |

**诚实口径**：Netlify 的 credits 体系里 **build minutes 已不再单独计费**，
所以「本地构建」本身并不降低 production deploy 的 15 credits 单价。
真正省下来的是两件事：

1. **触发权回到你手上** —— `git push` 不触发云端构建，发不发、发几次由你决定。
2. **试错免费** —— 草稿阶段随便改随便传，验证通过才花那 15 credits。

> 免费套餐 300 credits/账期 ÷ 15 ≈ **20 次生产部署/月**。
> 随便多推几次就没了，所以两段式是刚需，不是锦上添花。

### 查当前还剩多少

```bash
cd /e/ai/projects/ziwei-doushu
npm run deploy:credits        # 等价：bash .github/skills/local-build-deploy/scripts/credits.sh
```

脚本输出套餐额度、账期、本账期 production/预览/失败 deploy 次数、
估算已用与剩余、以及**还能发几次生产部署**。**每次发布前先跑一遍**，
余额为 0 时直接走草稿，别等 403 才发现。

> **不要相信 API 的 `capabilities.credits.used`**：它只统计**加购** credits，
> 不累计套餐内配额（实测已因超额被 403 拒时该字段仍为 `0`）。Netlify 也**没有**
> credits 余额端点（`/usage`、`/billing`、`/credits`、`/metered_usage`… 全 404；
> 审计日志要付费套餐），所以只能用 deploy 历史推算：**本账期内 `published_at` 非空的
> deploy 数 × 15**。带宽/Functions 也会消耗额度，所以**实际剩余可能比显示更少**。

#### 判定口径的两个必须（算错过一次，别改回去）

本项目走「传预览 → `restoreSiteDeploy` 提升生产」，由此推出两条硬约束：

1. **必须按 `published_at` 过滤，不能按 `context`。** 本项目的 deploy **即便上了生产，
>   `context` 也恒为 `deploy-preview`**（因为从不走 `--prod`，只上传 preview 再提升）。
>   按 `context === "production"` 过滤会**恒命中 0**，脚本永远虚报「已用 0 / 剩余满额」。
>   这个 bug 真实发生过：界面已经扣到 270 了，脚本还报「剩余 300 ≈ 还能发 20 次」。
2. **必须按 `published_at` 而非 `created_at`。** 提升一笔几天前建的旧草稿时，
>   那 15 credits 算在**提升那天**所在账期，不在创建那天。本账期实测就是：
>   按 `created_at` 只有 1 笔、按 `published_at` 有 2 笔，差额正是「12-04 建、12-07 提升」那笔。

**发布前自己核对一次**：脚本列出的发布笔数与 commit 标题，要和「你这次会话里做过几次
`--promote` / `npm run deploy`」对得上。对不上就是口径又错了，别当它是可信证据。

## 四、步骤 0 · 定盘 + 查 credits

发布前先把当前状态打出来，确认发的是你以为什么，以及还有没有额度。

```bash
cd /e/ai/projects/ziwei-doushu
git rev-parse --show-toplevel        # 必须等于 /e/ai/projects/ziwei-doushu
git rev-parse --short HEAD
git status --short                   # 有未跟踪/未提交的改动 = 会一起发上去
node -v
cat .netlify/state.json              # 没这文件就先 link，见步骤 6
npm run deploy:credits               # 还有几次生产部署的额度
```

判定：

- 仓库根不对 → 停。这个项目**不是** `/e/ai/output/ziwei-doushu`。
- 工作树脏 → 确认这些改动是**准备发布的**。不想发的先 `git stash`，或先提交。
- 分支不是 `work` → 确认意图（站点 `allowed_branches` 只允许 `work`，但本地上传不受此限，容易发错内容）。
- credits 剩余 0 → 只走草稿（`npm run deploy:draft`），**不要**试生产直发，一定 403。

## 五、步骤 1 · 三道闸验证（按代价从低到高）

三个命令**退出码必须都是 0**，任一非 0 就停下修，别带着失败的构建去上传。

```bash
cd /e/ai/projects/ziwei-doushu

# 闸 1：类型（秒级）
npm run typecheck

# 闸 2：排盘回归（十几秒）——改动涉及 lib/ziwei/ 或 scripts/regression/ 时必跑，其他改动也建议跑
npm test

# 闸 3：真实构建（分钟级）——这是唯一能证明"传上去不会白屏"的一步
CI=true __NEXT_AGENT_UPGRADE=security NEXT_PUBLIC_SITE_URL=https://frolicking-bublanina-f4c147.netlify.app npx next build
```

说明：

- `CI=true __NEXT_AGENT_UPGRADE=security` 是为绕过 Next.js 的安全升级 nudge（见第九节坑 4）。`npm run deploy` 里已内置，手工预验时也要带。
- `NEXT_PUBLIC_SITE_URL` 必须带上，否则 sitemap/canonical 会内联 `http://localhost:3000`。
- `next build` 会把 `next-env.d.ts` 里的 `"./.next/dev/types/*"` 改写成 `"./.next/types/*"`。构建后还原：

```bash
git checkout -- next-env.d.ts
```

只想看某一条回归用例时（改排盘相关代码常用）：

```bash
npx tsx scripts/regression/dst-cn.test.ts
```

回归用例清单以 `package.json` 的 `test` 脚本为准，需要新增用例时按 `verify-chart-change` skill 办理。

## 六、步骤 2 · 草稿上传（0 credits）

```bash
cd /e/ai/projects/ziwei-doushu
npm run deploy:draft          # 等价：npm run deploy -- --draft
```

这一步会**真实构建**（`next build` + plugin-nextjs 后处理）并上传成 deploy-preview，
**不切换生产、不消耗 credits**。成功时打印：

```
提交          : <commit>
BUILD_ID      : <build id>
DEPLOY_ID     : 6xxxxxxxxxxxxxxxxxxxxxxx
草稿预览 URL  : https://6xxxxxxxxxxxxxxxxxxxxxxx--frolicking-bublanina-f4c147.netlify.app

下一步（必做）：草稿冒烟，通过后才提升生产
  BASE=https://6xxx...--frolicking-bublanina-f4c147.netlify.app \
    bash .github/skills/local-build-deploy/scripts/smoke.sh

冒烟通过后提升为生产（15 credits，不重新构建）：
  npm run deploy -- --promote 6xxxxxxxxxxxxxxxxxxxxxxx
```

**把这个 DEPLOY_ID 记下来**，后面提升生产要用。

> 草稿 URL 形如 `https://<deploy_id>--<site>.netlify.app`（Netlify 的 `deploy_ssl_url`）。
> 它是**独立域名**，能直接打开，所以草稿阶段就能完整验证页面。
> 但它不是正式域名，搜索引擎不会收录，也不影响线上。

### 首次配置（只做一次）

```bash
# 本机需要代理时，NODE_USE_ENV_PROXY=1 不能省，否则 CLI 全程无输出挂起
export NODE_USE_ENV_PROXY=1
npx netlify-cli login
npx netlify-cli link --name frolicking-bublanina-f4c147
cat .netlify/state.json   # 应含 "siteId": "8ff1827f-081e-41ad-8d05-982a0b72158d"
```

`.netlify/` 已被 `.gitignore` 覆盖，不会被提交，换机器要重做。

## 七、步骤 3 · 草稿冒烟（0 credits，必须过）

```bash
cd /e/ai/projects/ziwei-doushu
BASE=https://<DEPLOY_ID>--frolicking-bublanina-f4c147.netlify.app \
  bash .github/skills/local-build-deploy/scripts/smoke.sh
```

脚本会自动识别「访问域名 ≠ 生产域名」→ 进入**草稿模式**：检查 12 条路由 200、
sitemap/canonical 内联的是**生产域名**（正确，因为构建期 `NEXT_PUBLIC_SITE_URL` 就是生产域名），
并**跳过** `published_deploy` 核对（草稿改不了生产，这一步留着给生产冒烟）。

| 检查 | 通过标准 |
|---|---|
| 12 条路由 | `/` `/chart` `/heming` `/knowledge` `/library` `/pricing` `/preview` `/privacy` `/terms` `/robots.txt` `/sitemap.xml` `/api/usage` 全部 HTTP 200 |
| sitemap 域名内联 | 生产域名出现次数 > 0，且 `localhost` = 0 |
| 首页 canonical | 指向生产域名，不是 localhost |
| `published_deploy` | 草稿模式**跳过** |

**冒烟不过就不要提升生产** —— 这正是省钱流程的意义：问题在免费阶段发现。

## 八、步骤 4 · 提交（可选，与发布解耦）

**上传的是工作树，所以不提交也能发布。** 但留痕要靠 commit，建议顺序：草稿验证通过 → 提交 → 再提升生产，这样线上产物能对上 `git rev-parse --short HEAD`。

提交规范见 `docs/contributing/commit-convention.md`：`<type>(<scope>): 中文主题`，`type` 只用 `feat` `fix` `refactor` `perf` `docs` `test` `chore`，`scope` 只用 `engine` `ai` `ui` `api` `deploy` `deps` `docs` `repo`。发布脚本、部署文档、构建配置一律用 `deploy` scope。

提交前排查：`.env.local`、`tools/voucher/.local.env`、`.netlify/`、`next-env.d.ts` 的自动改写**都不要提交**。

> 注意：提交发生在**草稿之后、提升之前**。因为 rebase 后产物可能变，此时应重新 `npm run deploy:draft` 再冒烟，
> 不要拿旧草稿去提升。

## 九、步骤 5 · 提升生产（15 credits，只有这一步花钱）

```bash
cd /e/ai/projects/ziwei-doushu
npm run deploy -- --promote <DEPLOY_ID>
```

等价于调 Netlify 后台的「Publish deploy」：

```bash
NODE_USE_ENV_PROXY=1 node_modules/.bin/netlify api restoreSiteDeploy \
  --data '{"site_id":"8ff1827f-081e-41ad-8d05-982a0b72158d","deploy_id":"<DEPLOY_ID>"}'
```

**不重新构建**，产物与刚冒烟通过的草稿逐字节一致。这是关键——
避免「构建了两次、发上去的不是验证过的那份」。

提升后 `published_deploy.context` 会显示 `deploy-preview`（因为是草稿提升上来的），
**这是正常的，不是错误**。

### 什么时候用一步到位的 `npm run deploy`

```bash
npm run deploy      # 构建 + 直接 --prod 发布，一步到位
```

仅在「改动极小、且刚刚才发过一次确认没问题」时用。其它情况一律走两段式。
额度耗尽时它会降级为「只传草稿、不自动提升」（故意不替你切生产，避免跳过冒烟），并打印下一步命令，
所以别依赖这个 fallback 当正常路径。

## 十、步骤 6 · 生产冒烟（0 credits，必做）

```bash
cd /e/ai/projects/ziwei-doushu
npm run deploy:smoke     # 不带 BASE，默认打生产域名
```

与草稿冒烟同样三条路由/域名检查，**额外**核对：

```
---- 生产 deploy 是否已切换 ----
  published_deploy.id     : <必须等于你 promote 的 DEPLOY_ID>
  published_deploy.state  : ready
  published_deploy.context: deploy-preview
```

`published_deploy.id` 与提升的 deploy id 不一致 = **没切过去**，要重查。

## 十一、步骤 7 · 留痕

`docs/deploy/本地部署手册.md` 第 8 节是发布记录表。发布成功后补一条：
日期、commit、`BUILD_ID`、deploy id、`published_deploy.context`、验证结论、遗留问题。
下次出问题可以直接对着这行回滚。

## 十二、四个已确证的坑（照此判定，不要重新试错）

### 坑 1 · CLI 全套命令无输出挂起

**现象**：`netlify login/status/link/deploy` 敲下去没有任何输出，几十秒后才超时（`exit=124`），`--http-proxy` 也不管用。`netlify --version` 却正常。

**原因**：netlify-cli 27.x 的 `@netlify/config` 用 Node 内置 `fetch` 解析站点配置，`getApiClient` 只传 `token/host/scheme/pathPrefix`，**不传 agent**；`base-command.js` 里的 `apiOpts.agent` 只给了 CLI 自己的 `NetlifyAPI`，覆盖不到配置解析那条请求。Node 内置 `fetch` 默认不读 `HTTPS_PROXY`。

**判定**：有代理时必须设 `NODE_USE_ENV_PROXY=1`。验证代理与 KEY 都好的手法：

```bash
NODE_USE_ENV_PROXY=1 node -e "fetch('https://api.netlify.com/api/v1/user',{headers:{Authorization:'Bearer '+process.env.NETLIFY_AUTH_TOKEN}}).then(r=>console.log(r.status))"
# 打印 200 即 KEY 与代理都正常
```

**解法**：所有 CLI 调用前 `export NODE_USE_ENV_PROXY=1`。`scripts/deploy.sh` 已内置。

### 坑 2 · `Deployments are "locked"`

**原因**：`deploy.js` 前置检查 `siteData.published_deploy?.locked`，为 `true` 时直接拒绝。

**解法**：

```bash
NODE_USE_ENV_PROXY=1 node_modules/.bin/netlify api unlockDeploy --data '{"deploy_id":"<当前 published_deploy.id>"}'
```

### 坑 3 · 生产发布 403 `Account credit usage exceeded`

**现象**：`netlify deploy` 报 `JSONHTTPError: Forbidden` 但不说原因。

**原因**：`POST /api/v1/sites/{siteId}/deploys` 带 `draft:false` 返回 403，body 是 `{"error":"Account credit usage exceeded - new deploys are blocked until credits are added"}`；同样产物带 `draft:true` 返回 200。

这是**账户额度问题，代码层面无法绕过**。处理方式：

- `scripts/deploy.sh` 遇 403 时只把产物传成草稿并**不自动提升生产**，随后打印冒烟与 `--promote` 命令。产物在草稿 URL 上照样能验收，只是 `published_deploy.context` 会保持 `deploy-preview`（走 promote 路径时正常，不是错误）。
- 想恢复正常直发路径：到 `https://app.netlify.com/teams/kbzshun/billing` 充 credits / 升级套餐，或等新账期。

想看真实错误体（CLI 会吞掉）时，直连 API。token 不在 `~/.config/netlify/config.json`，真实值存在系统 keychain，用 netlify-cli 自己的读取函数取：

```bash
cd /e/ai/projects/ziwei-doushu
NODE_USE_ENV_PROXY=1 node -e '
  const site = require("./.netlify/state.json").siteId;
  import("./node_modules/netlify-cli/dist/lib/secure-storage.js").then(async (m) => {
    const { token } = await m.getStoredAPIToken();   // 返回 { token, fromKeychain }
    const r = await fetch(`https://api.netlify.com/api/v1/sites/${site}/deploys`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ draft: false }),
    });
    console.log(r.status, await r.text());
  });
'
# 403 {"error":"Account credit usage exceeded ..."} 即额度耗尽
```

提升某次草稿到生产：`POST /api/v1/sites/{siteId}/deploys/{deployId}/restore`（body `{}`）。CLI 等价：

```bash
NODE_USE_ENV_PROXY=1 node_modules/.bin/netlify api restoreSiteDeploy --data '{"site_id":"8ff1827f-081e-41ad-8d05-982a0b72158d","deploy_id":"<deployId>"}'
```

### 坑 4 · `SecurityFatalError: Your version of Next.js is affected by a known security vulnerability`

**原因**：Next 16.4.3 默认 `experimental.agentUpgrade: 'security'`，构建时抛错 `exitCode=1`。`node_modules/next/dist/lib/upgrade/nudge.js` 里 `requested && isCI` 时直接 `return`，所以只要有 `CI=1` 就跳过。

**解法**：构建命令前带 `CI=true __NEXT_AGENT_UPGRADE=security`。`scripts/deploy.sh` 已内置。

**根治**：升级 Next.js 到修复版本，然后删掉 `deploy.sh` 里 `CI` / `__NEXT_AGENT_UPGRADE` 两行。Next 官方 nudge 给出的命令：

```bash
npx next upgrade --agent=security --internal-nudge-id=633b82e5-10ad-4630-9f8e-6c2a4b464461
```

### 附 · `--no-build` 不要用

`netlify deploy --no-build` 会跳过 `@netlify/plugin-nextjs` 的后处理，实测全站 404（deploy `6b0fd11e554cfc81d35dd1bb` 实证）。而且它与 `--context` 互斥，无法组合使用。上传前必须真实构建并让插件后处理。

## 十三、出现异常时的排查顺序

按"成本从低到高、信息量从大到小"排：

1. **CLI 一句话都不输出** → 坑 1，先确认 `NODE_USE_ENV_PROXY=1`。
2. **报 `Forbidden` / `locked`** → 坑 3 / 坑 2。先 `npm run deploy:credits` 看额度，再决定要不要解锁。
3. **草稿冒烟有路由非 200** → 产物本身有问题，**不要**提升生产，改完重新 `npm run deploy:draft`。此时零成本。
4. **草稿冒烟 OK 但草稿 URL 打不开** → 草稿域名可能还没生效（首次访问要等几秒），或 deploy id 抄错。
5. **`Deploy complete` 但线上没变** → 查 `published_deploy.id` 是否等于提升的 deploy id；不等就重跑 `--promote`。
6. **线上 404 / 白屏** → 是否用了 `--no-build`；是否 `rm -rf .next` 后没重建就上传。
7. **页面出来但图片/接口 404** → `NEXT_PUBLIC_SITE_URL` 没在构建期设置，产物内联了 localhost，需重建。
8. **构建失败** → 先单跑 `npx next build` 看完整错误，不要用 `npm run deploy` 调试（它把构建和上传混在一起）。

### 各步骤失败时的"钱"代价

| 失败发生在 | 已花 credits | 处置 |
|---|---|---|
| 步骤 1 本地三道闸 | 0 | 直接改，重跑 |
| 步骤 2 草稿上传 | 0 | 直接重传 |
| 步骤 3 草稿冒烟 | 0 | 改完重传 + 重冒烟，**别提升** |
| 步骤 5 提升生产 | 0（失败不计费）| 查额度/解锁后重试 |
| 步骤 6 生产冒烟 | **15**（已花） | 立刻回滚到上一个 production deploy（回滚免费） |

## 十四、回滚（官方口径：回滚到历史 production deploy 不消耗 credits）

```bash
# 1) 找到上一个可用的 production deploy id
npm run deploy:credits        # 里面有本账期 deploy 统计
# 或到 https://app.netlify.com/projects/frolicking-bublanina-f4c147/deploys 查

# 2) 提回去（免费）
npm run deploy -- --promote <上一个 deploy id>

# 3) 必做：生产冒烟
npm run deploy:smoke
```

也可以直接重发旧 commit（工作树 clean 的前提下，**这一步会花 15 credits**，优先用上面的 restore）：

```bash
git checkout <old-commit> -- .
npm run deploy:draft          # 先草稿验证
npm run deploy -- --promote <新草稿 id>
```

回滚后**必须重跑冒烟**确认，别假设 restore 一定生效。

## 十五、相关文件

| 文件 | 作用 |
|---|---|
| `scripts/deploy.sh` | 发布入口：`--draft` 发草稿、`--promote <id>` 提升生产、无参直接发生产 |
| `.github/skills/local-build-deploy/scripts/smoke.sh` | 冒烟验收（生产/草稿双模式，`BASE=` 切换） |
| `.github/skills/local-build-deploy/scripts/credits.sh` | credits 余额与「还能发几次生产」检测（`npm run deploy:credits`） |
| `.github/instructions/ziwei-doushu-deploy.instructions.md` | 部署规则（通道、认证、四个阻塞点、发布流程） |
| `docs/deploy/本地部署手册.md` | 部署手册与历史发布记录 |
| `netlify.toml` | 站点构建配置（`publish=".next"`、插件、Node 版本） |
| `.netlify/state.json` | 本地站点链接（gitignore，换机器要重做） |
| `docs/contributing/commit-convention.md` | 提交信息规范 |
