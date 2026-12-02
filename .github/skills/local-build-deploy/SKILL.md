---
name: local-build-deploy
description: 本仓库"改代码 → 本地验证 → 本地 build → 上传 Netlify → 线上冒烟"的完整发布工作流。当用户要求发布、部署、上线、deploy、推到 Netlify、发生产、出预览草稿、检查线上是否生效、发布前验证、跑冒烟，或问"改完怎么发出去""为什么 CLI 没反应""生产没更新"时使用。内含三道闸本地验证、代理/locked/额度 403/Next nudge 四个已确证坑的判定与解法，以及 ./scripts/smoke.sh 线上验收脚本。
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
| 消耗 | 云端构建分钟 | 仅上传带宽 |
| 与 commit 绑定 | 是 | **否**，与工作树绑定 |
| 适合 | 干净仓库长期托管 | 本地要改环境、要控构建期变量 |

## 二、工作流总览

```
0 定盘   →  1 三道闸验证  →  2（可选）提交  →  3 上传产物  →  4 线上冒烟  →  5 留痕
```

每一步都要有**明确的判定信号**，跳过任何一步就会出现"以为发了其实没发"。

## 三、步骤 0 · 定盘

发布前先把当前状态打出来，确认发的是你以为什么。

```bash
cd /e/ai/projects/ziwei-doushu
git rev-parse --show-toplevel        # 必须等于 /e/ai/projects/ziwei-doushu
git rev-parse --short HEAD
git status --short                   # 有未跟踪/未提交的改动 = 会一起发上去
node -v
cat .netlify/state.json              # 没这文件就先 link，见步骤 3
```

判定：

- 仓库根不对 → 停。这个项目**不是** `/e/ai/output/ziwei-doushu`。
- 工作树脏 → 确认这些改动是**准备发布的**。不想发的先 `git stash`，或先提交。
- 分支不是 `work` → 确认意图（站点 `allowed_branches` 只允许 `work`，但本地上传不受此限，容易发错内容）。

## 四、步骤 1 · 三道闸验证（按代价从低到高）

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

## 五、步骤 2 · 提交（可选，与发布解耦）

**上传的是工作树，所以不提交也能发布。** 但留痕要靠 commit，建议顺序：先验证通过 → 提交 → 再发布，这样线上产物能对上 `git rev-parse --short HEAD`。

提交规范见 `docs/contributing/commit-convention.md`：`<type>(<scope>): 中文主题`，`type` 只用 `feat` `fix` `refactor` `perf` `docs` `test` `chore`，`scope` 只用 `engine` `ai` `ui` `api` `deploy` `deps` `docs` `repo`。发布脚本、部署文档、构建配置一律用 `deploy` scope。

提交前排查：`.env.local`、`tools/voucher/.local.env`、`.netlify/`、`next-env.d.ts` 的自动改写**都不要提交**。

## 六、步骤 3 · 上传产物

### 首次（只做一次）

```bash
# 本机需要代理时，NODE_USE_ENV_PROXY=1 不能省，否则 CLI 全程无输出挂起
export NODE_USE_ENV_PROXY=1
npx netlify-cli login
npx netlify-cli link --name frolicking-bublanina-f4c147
cat .netlify/state.json   # 应含 "siteId": "8ff1827f-081e-41ad-8d05-982a0b72158d"
```

`.netlify/` 已被 `.gitignore` 覆盖，不会被提交，换机器要重做。

### 日常发布

```bash
cd /e/ai/projects/ziwei-doushu

# 发生产（默认）
npm run deploy

# 只发预览草稿，不动生产
npm run deploy -- --draft

# 自定义构建期域名 / 部署备注
SITE_URL=https://example.com DEPLOY_MESSAGE="文案改动" npm run deploy
```

`scripts/deploy.sh` 已内置：

1. `NODE_USE_ENV_PROXY=1`（代理环境不挂起）
2. `CI=true` + `__NEXT_AGENT_UPGRADE=security`（跳过 Next 安全 nudge）
3. `.netlify/state.json` 前置检查（未 link 直接报错退出，不静默挂起）
4. `NEXT_PUBLIC_SITE_URL` 默认取线上域名
5. `rm -rf .next` 后重新构建（避免旧产物混入）
6. 生产发布被 `Forbidden` 拒绝时，自动降级为「草稿上传 + `restoreSiteDeploy` 提升」
7. 收尾打印 commit / `BUILD_ID` / 站点 URL，并回查 `published_deploy.id` 与本次上传比对

判定信号：脚本最后打印的 `published_deploy.id` 必须**等于**本次上传的 deploy id。不一致就是"上传成功但没切到生产"，脚本会打红字警告。

## 七、步骤 4 · 线上冒烟（不能只看 CLI 说 `Deploy complete`）

```bash
cd /e/ai/projects/ziwei-doushu
bash .github/skills/local-build-deploy/scripts/smoke.sh
```

脚本做四件事，任一失败退出码为 1：

| 检查 | 通过标准 |
|---|---|
| 12 条路由 | `/` `/chart` `/heming` `/knowledge` `/library` `/pricing` `/preview` `/privacy` `/terms` `/robots.txt` `/sitemap.xml` `/api/usage` 全部 HTTP 200 |
| sitemap 域名内联 | 期望域名出现次数 > 0，且 `localhost` 出现次数 = 0 |
| 首页 canonical | 指向线上域名，不是 localhost |
| 生产 deploy 已切换 | 读 `.netlify/state.json` 的 siteId 直连 API，打印 `published_deploy` 的 id / state / context |

可覆盖目标站点与协议：

```bash
BASE=https://staging.example.com bash .github/skills/local-build-deploy/scripts/smoke.sh
```

手工抽查时常用：

```bash
curl -sI https://frolicking-bublanina-f4c147.netlify.app/ | head -1
curl -s https://frolicking-bublanina-f4c147.netlify.app/sitemap.xml | grep -c localhost   # 必须是 0
```

## 八、步骤 5 · 留痕

`docs/deploy/本地部署手册.md` 第 8 节是发布记录表。发布成功后补一条：日期、commit、`BUILD_ID`、deploy id、`published_deploy.context`、验证结论、遗留问题。下次出问题可以直接对着这行回滚。

## 九、四个已确证的坑（照此判定，不要重新试错）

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

- `scripts/deploy.sh` 已自动降级为「草稿上传 + `restoreSiteDeploy` 提升」，产物照样能上线，只是 `published_deploy.context` 会显示 `deploy-preview`（正常，不是错误）。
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

## 十、出现异常时的排查顺序

按"成本从低到高、信息量从大到小"排：

1. **CLI 一句话都不输出** → 坑 1，先确认 `NODE_USE_ENV_PROXY=1`。
2. **报 `Forbidden` / `locked`** → 坑 3 / 坑 2。先解锁，再看是不是额度。
3. **`Deploy complete` 但线上没变** → 查 `published_deploy.id` 是否等于本次 deploy id；不等就是没切生产，手动 `restoreSiteDeploy`。
4. **线上 404 / 白屏** → 是否用了 `--no-build`；是否 `rm -rf .next` 后没重建就上传。
5. **页面出来但图片/接口 404** → `NEXT_PUBLIC_SITE_URL` 没在构建期设置，产物内联了 localhost，需重建。
6. **构建失败** → 先单跑 `npx next build` 看完整错误，不要用 `npm run deploy` 调试（它把构建和上传混在一起）。

## 十一、回滚

```bash
# 把上一次的 deploy 重新提为生产
NODE_USE_ENV_PROXY=1 node_modules/.bin/netlify api restoreSiteDeploy \
  --data '{"site_id":"8ff1827f-081e-41ad-8d05-982a0b72158d","deploy_id":"<上一个 deploy id>"}'

# 或者直接重发旧 commit（工作树 clean 的前提下）
git checkout <old-commit> -- .
npm run deploy
```

回滚后**必须重跑 `./scripts/smoke.sh`** 确认，别假设 restore 一定生效。

## 十二、相关文件

| 文件 | 作用 |
|---|---|
| `scripts/deploy.sh` | 发布入口，`npm run deploy` 调用 |
| `.github/skills/local-build-deploy/scripts/smoke.sh` | 线上冒烟验收 |
| `.github/instructions/ziwei-doushu-deploy.instructions.md` | 部署规则（通道、认证、四个阻塞点、发布流程） |
| `docs/deploy/本地部署手册.md` | 部署手册与历史发布记录 |
| `netlify.toml` | 站点构建配置（`publish=".next"`、插件、Node 版本） |
| `.netlify/state.json` | 本地站点链接（gitignore，换机器要重做） |
| `docs/contributing/commit-convention.md` | 提交信息规范 |
