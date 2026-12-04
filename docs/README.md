# 文档索引

本仓库的文档按「给谁看」分三层放，别乱归置。

| 位置 | 放什么 | 谁看 |
|:--|:--|:--|
| 根 `README.md` | 项目门面：理念、数据集、快速开始、排盘引擎、开源边界 | 第一次来的人（GitHub 首页就是它） |
| 根 `README.en.md` | 英文版 README | 英文读者 |
| 根 `CONTRIBUTING.md` | 提 issue / PR 的口径与验收要求 | 想贡献的人 |
| 根 `CODE_OF_CONDUCT.md` | 行为准则 | 所有人 |
| `docs/contributing/` | **本分支自己**的协作规范（提交信息格式） | 自己 |
| `docs/deploy/` | 本地 / 内网部署手册 | 自己 |
| `docs/tianji-ziwei/` | 倪师《天纪·紫微斗数》原话逐讲 + `entries.jsonl` + 该目录的 README | 查排盘口径的出处 |
| `docs/dataset-attribution.md` | 数据集署名、版本、下载校验与口径差异 | 引用数据集、确认版本 |
| `lib/`、`tools/voucher/`、`public/` 里的 README | 各自目录的专项说明 | 改那个目录的人 |
| `.github/` | CI、issue/PR 模板、Copilot 约定与技能 | 平台 + Copilot |

## 为什么根目录只留 4 个 md

`README.md`、`README.en.md`、`CONTRIBUTING.md`、`CODE_OF_CONDUCT.md` 都是 **GitHub 按文件名约定识别**的（首页渲染、侧栏 Contributing / Code of conduct 链接），挪走功能就失效；这 4 个又都是上游文件，改写会让跟上游 `rebase` 时产生无谓冲突。

所以规则是：**根目录只放平台约定文件，自己新增的文档一律进 `docs/`。** 子目录里的 README 属于目录说明，**就近放，不要往根目录搬**。

## 常用入口

- 想跑起来 → 根 `README.md` 第三章「快速开始」
- 本地 / 内网部署 → [`deploy/本地部署手册.md`](./deploy/本地部署手册.md)
- 提交代码前看格式 → [`contributing/commit-convention.md`](./contributing/commit-convention.md)
- 排盘口径要找出处 → [`tianji-ziwei/entries.jsonl`](./tianji-ziwei/entries.jsonl)
- 引用数据集或确认版本 → [`dataset-attribution.md`](./dataset-attribution.md)
- 让 Copilot 按项目规则干活 → 根 `.github/copilot-instructions.md`
