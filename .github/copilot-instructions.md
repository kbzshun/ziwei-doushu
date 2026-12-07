# ziwei-doushu（work 分支）项目约定

紫微斗数排盘 + AI 解读站点（Next.js 16 + React 19 + TypeScript）。本仓库是 [`Renhuai123/ziwei-doushu`](https://github.com/Renhuai123/ziwei-doushu) 的 **fork**，所有自研功能都在 fork 的 `work` 分支上做。

## 分支纪律（先看这条）

| 分支 | 是什么 | 能不能改 |
|---|---|---|
| `work` | **开发分支**，自研功能、支付、后台都在这里 | 日常提交都提到这里 |
| `main` | 上游开源快照，只跟上游走 | 不在 `main` 上开发 |

```bash
git fetch upstream && git log --oneline HEAD..upstream/main   # 上游多了什么
git log --oneline upstream/main..HEAD                        # 自己比上游多了什么
```

上游 `main` 领先 `work` 的提交不要丢。上游持续在动引擎（格局四化、真太阳时入口、十二神展示层等），合并后**排盘结果会变**，必须跑全量 `npm test`。截至 2026-12-07，上游 `main` = `85209225`，已完全追平（`0 84`，`work` 领先上游 84 个提交）。同步用 merge 或 rebase，**不要**用 `work` 覆盖 `main`，也不要反向强推上游；`git pull` 只会从自己的 fork 拉，拉不到上游。

## 目录地图

| 路径 | 放什么 |
|---|---|
| `lib/ziwei/` | 排盘引擎核心：历法换算、四化、格局、十二神、大限流年 |
| `lib/ai/` | 大模型调用与提示词：`llm.ts` 流式解读、`markdown-lite.ts`、`radar.ts` |
| `lib/auth.ts`、`claim.ts`、`entitlements.ts`、`plans.ts`、`store.ts`、`usage.ts` | GitHub 登录、兑换码核销、套餐权益、次数限流、KV 存储 |
| `lib/analytics.ts` | 自建访问统计（PV/UV/IP 明细） |
| `lib/nihai/` | 倪海厦《天纪/人纪/地纪》体系整理 |
| `lib/classics/` | 古籍原文数据与索引 |
| `app/` | 页面：`chart/` `heming/` `knowledge/` `library/` `preview/` `pricing/` `claim/` |
| `app/api/` | 后端接口：`interpret` `heming` `claim` `redeem` `usage` `track`、`auth/*`、`admin/*` |
| `components/` | React 组件，`ChartBoard.tsx` 命盘主视图、`InsightPanel.tsx` 解读面板 |
| `scripts/regression/` | 排盘回归测试，`tsx` 直跑，无测试框架 |
| `tools/voucher/` | 兑换码发货脚本（台账、`.local.env` 属私有，已 gitignore） |
| `docs/tianji-ziwei/` | 倪师原话逐讲 Markdown + `entries.jsonl` |
| `docs/contributing/commit-convention.md` | 提交信息规范，**必须遵守** |
| `docs/deploy/本地部署手册.md` | 本地 / 内网部署说明 |
| `docs/README.md` | 全仓文档索引，不确定文档放哪先看它 |
| `.github/` | CI、issue/PR 模板、本文件、`skills/` |

## 命令

```bash
npm ci                                      # 按 package-lock.json 安装（与 CI 一致）
npm run typecheck                           # tsc --noEmit
npm test                                    # 全量排盘回归（串联用例，以 package.json 为准）
npx tsx scripts/regression/dst-cn.test.ts   # 只跑单个用例
npm run dev                                 # 本地开发
npm run build                               # 构建（直跑会撞 Next 安全 nudge，见 deploy skill）
npm run deploy:credits                      # 查 Netlify credits 余额与「还能发几次生产」
npm run deploy:draft                        # 上传草稿（0 credits），打印预览 URL
npm run deploy:smoke                        # 生产冒烟（12 路由 + 域名内联 + published_deploy）
npm run deploy -- --promote <deploy_id>     # 把冒烟过的草稿提升为生产（15 credits）
npm run deploy                              # 构建 + 直接发生产（仅在改动极小且刚发过时用）
```

**发布固定四段式：本地验证 → 草稿验证 → 草稿冒烟 → 再生产**，不跳步。原因是 production deploy 是唯一花 credits 的动作（15 credits/次），deploy-preview 免费且产物逐字节一致；失败重试放在草稿阶段成本为 0。免费套餐 300 credits/账期 ÷ 15 ≈ 20 次/月。完整清单见 [`.github/skills/local-build-deploy/SKILL.md`](skills/local-build-deploy/SKILL.md)，部署规则见 [`.github/instructions/ziwei-doushu-deploy.instructions.md`](instructions/ziwei-doushu-deploy.instructions.md)。**`git push` 不会触发线上构建**，站点已关闭云端构建。

改完至少跑 `npm run typecheck` + 受影响的那个回归用例；**凡改动排盘结果的，必须跑全量 `npm test`**。

## 版本基线（同步上游前先核对）

本仓库跟随上游 `Renhuai123/ziwei-doushu`，**代码**与**数据集**是两条独立的版本线，不要混为一谈。

| 线 | 锚点 | 查询方式 |
|---|---|---|
| 代码 | 上游 `origin/main` head | `git rev-list --left-right --count upstream/main...HEAD` |
| 数据集 | `data/ziwei-v4/MANIFEST.json` 的 `releaseTag` / `contentVersion` | `jq -r '.releaseTag,.contentVersion' data/ziwei-v4/MANIFEST.json` |

**最近一次核对（2026-12-07）**：上游 head `85209225`，追平状态 `0 84`；数据集 `v4.0-13d` / `contentVersion=ca268829f7a9` / `engineCommit=c25dd495` / `MANIFEST.json` SHA256 `770c64da…66`，与 Release asset `digest` 逐字节一致。

### 判定「本地数据集是不是最新」三步法

```bash
# 1. 上游最新 release 是哪个 tag
gh release list --repo Renhuai123/ziwei-doushu --limit 5

# 2. 本地数据集声明的版本
jq -r '.releaseTag, .contentVersion, .engineCommit' data/ziwei-v4/MANIFEST.json

# 3. 本体是否被改过：本地 sha256 vs 远端 asset digest（必须一致）
sha256sum data/ziwei-v4/MANIFEST.json
gh api repos/Renhuai123/ziwei-doushu/releases/tags/<tag> \
  --jq '.assets[]|select(.name=="MANIFEST.json")|.digest'
```

三步全一致 = 已是最新，**不要重下 161 MB**。任何一步对不上才按 [`docs/dataset-attribution.md`](../docs/dataset-attribution.md) 的 `gh release download` + `sha256sum -c SHA256SUMS.txt`（期望 77/77 OK）重新拉取。

### 三条必须记住的边界

1. **数据集不在 git 里**，落在 `data/ziwei-v4/`（已 gitignore），是**离线语料不是运行时依赖** —— `lib/` 里没有任何代码读它。
2. **v4 按旧亮度口径（现代修正 v2）生成**，`ccb409c` 之后默认亮度已改为《斗数全书》，所以同一张盘的亮度字可能与数据集不同；引用数据集内容时以数据集口径为准，不要拿当前引擎「纠正」它。
3. **数据集的许可要求保留署名**（CC BY 4.0，作者：王多鱼AI）。页脚署名文案已改为 v4.0，改动这三处要保留 `勿删除` 注释：`app/page.tsx`、`app/library/page.tsx`、`app/knowledge/[star]/[topic]/page.tsx`。

`docs/tianji-ziwei/`（倪师原话）是 **CC BY-NC-SA 4.0**，比数据集严格，接入页面需加非商业说明。
`research/` 与其 `docs/tianji-ziwei/` 目前**没有任何代码消费者**，站内检索只覆盖 `lib/classics/` 的 3 本书 75 段。

## 硬规则

1. **提交信息照 `docs/contributing/commit-convention.md`。** 格式 `<type>(<scope>): 中文主题`，type 只用 `feat` `fix` `refactor` `perf` `docs` `test` `chore`，scope 只用 `engine` `ai` `ui` `api` `deploy` `deps` `docs` `repo`。内网代理、本机 IP、`.env.local`、私有 key 这类本地私有改动一律归 `deploy` / `deps`，与功能改动**分开提交**，便于与上游 rebase 时整条丢弃。上游同步带来的提交保留原文，不改写。
2. **改排盘结果必须有出处。** 口径变更要附对照证据（古籍原文、倪师原话所在集数 + 时间点、其他排盘软件结果），并在 `scripts/regression/` 加回归测试、登记进 `package.json` 的 `test` 脚本。没有出处的口径改动不收（见 `CONTRIBUTING.md`）。
3. **流派差异不是 bug。** 辅星亮度、闰月归属、晚子时是否换日等各流派本就不同，引擎已做成可切换口径（`school-config.ts` / `school-data.ts` / `school-tables.generated.ts`），不要"顺手统一"成一种。
4. **历法口径不能漂移**：
   - 晚子时换日按**真太阳时**判断，与时辰支同一口径；不填出生地不做校正，结果与旧版逐位一致。
   - 中国夏令时**只判定、从不自动扣除**；把钟表读数换成标准时间要交给用户可撤销的操作（`clock-adjust.ts`），不要自动改。
   - 闰月归属参数非法时**当场报错**，不能静默按「归本月」排盘。
5. **密钥与私有数据不进 git。** Key 只放 `.env.local` 或 `tools/voucher/.local.env`；兑换码台账 `ledger.csv`、`orders.csv` 已 gitignore，不要 `git add -f`。历史上出现过脚本里硬编码 `ADMIN_TOKEN`（`bd2b47e` 已修），新增脚本一律走环境变量，不要把 token 写进代码或日志。
6. **额度与权益是钱。** 改 `app/api/*` 时同时检查 `lib/entitlements.ts`（免费/付费）与 `lib/usage.ts`（免费 5 次 / 付费 50 次限流）的口径，不要出现"付费内容被免费分支放出去"的路径；核销、停用、吊销要幂等且可重放。
7. **不落真实个人生辰信息**：issue、commit、测试夹具、日志里都不要出现真实手机号、身份证或未经同意的他人生辰。测试用虚构数据或公开资料（`lib/ziwei/famous.ts`）。
8. **发布只走四段式，不跳步。** 本地验证（typecheck / test / build）→ 草稿上传（0 credits）→ 草稿冒烟 → 提升生产（15 credits）→ 生产冒烟。发布前先 `npm run deploy:credits` 查余额，剩余 0 时只发草稿、不试生产直发。禁止为了「快一点」在草稿冒烟未过时切生产，也禁止把 `git push` 当作发版。
9. **古籍与倪师原话是数据，不是文案**：`lib/classics/`、`docs/tianji-ziwei/` 里的原文逐字保留，不改写、不润色、不"优化"措辞。

## 症状 → 先看哪个文件

| 症状 | 先看 |
|---|---|
| 命盘排错、宫位/星曜不对 | `lib/ziwei/algorithm.ts`、`pan-integrity.test.ts` |
| 时间/日期不对（真太阳时、时区、夏时制） | `lunar-solar.ts`、`true-solar-time.ts`、`clock-adjust.ts`、`dst-cn.ts` |
| 四化不对 | `lib/ziwei/sihua.ts`、`natal-dual-sihua-same-palace.test.ts` |
| 格局判定不对 | `lib/ziwei/patterns.ts`、`patterns-sihua-bonus.test.ts` |
| 大限流年不对 | `lib/ziwei/yunxian-context.ts`、`yunxian.ts` |
| 出生地经度缺失/选不到城市 | `lib/ziwei/cities.ts` |
| 十二神（红鸾天喜等）不对 | `lib/ziwei/shier-shen.ts`、`hongluan-tianxi.test.ts` |
| AI 解读报错 / 免费版被判付费 | `app/api/interpret/route.ts`、`lib/ai/llm.ts`、`lib/entitlements.ts` |
| 合盘 / 合和 | `lib/ziwei/heming-knowledge.ts`、`app/heming/`、`app/api/heming/route.ts` |
| 兑换码、次数、套餐不对 | `lib/claim.ts`、`lib/usage.ts`、`lib/plans.ts`、`tools/voucher/` |
| 登录 / 权限 | `lib/auth.ts`、`app/api/auth/*` |
| 部署起不来 | `docs/deploy/本地部署手册.md`、`netlify.toml`、`.env.example` |

改动涉及 `lib/ziwei/` 或 `scripts/regression/` 时，按 `.github/skills/verify-chart-change/SKILL.md` 的清单验证。
