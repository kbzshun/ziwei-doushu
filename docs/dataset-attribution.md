# 数据集署名与版本记录

本仓库是 [`Renhuai123/ziwei-doushu`](https://github.com/Renhuai123/ziwei-doushu) 的 fork。
我们**不修改**上游的数据集，也不把数据集提交进 git；下面的记录只为满足数据集的许可要求并留痕版本。

## 当前使用的数据集

> 本项目使用了 **紫微斗数开源解读数据集 v4.0**（674,976 张命盘 × 13 维）
> 来源：https://github.com/Renhuai123/ziwei-doushu
> 作者：王多鱼AI

| 项 | 值 |
|:--|:--|
| 版本 | v4.0-13d |
| Release | <https://github.com/Renhuai123/ziwei-doushu/releases/tag/v4.0-13d> |
| 生成日期 | 2026-10-15 |
| `contentVersion` | `ca268829f7a9` |
| 命盘数 | 674,976（1950–2026 每个真实日期 × 12 时辰 × 男女） |
| 维度 | 13 维，合计 8,774,688 段解读 |
| 解压后体积 | 约 56.6 GB |
| 下载形态 | 77 个 `year-*.jsonl.zst`，压缩后合计约 161 MB |
| 许可 | [CC BY 4.0](./../DATASET-LICENSE)（保留署名即可商用） |
| 本地落地路径 | `data/ziwei-v4/`（已在 `.gitignore`，不提交） |

解读里引用的倪海厦《天纪》原话**不在**数据集授权范围内，按 [tianji-ziwei/LICENSE.md](./tianji-ziwei/LICENSE.md) 的 CC BY-NC-SA 4.0 处理。

## 如何判定本地数据集是否最新

每次准备同步上游前跑这三步，**三步全一致就不用重下 161 MB**。

```bash
# 1. 上游最新 release 是哪个 tag（看哪个标了 Latest）
gh release list --repo Renhuai123/ziwei-doushu --limit 5

# 2. 本地数据集自己声明的版本
jq -r '.releaseTag, .contentVersion, .engineCommit' data/ziwei-v4/MANIFEST.json

# 3. 本体是否被改过、是否残缺：本地 sha256 必须等于远端 asset digest
sha256sum data/ziwei-v4/MANIFEST.json
gh api repos/Renhuai123/ziwei-doushu/releases/tags/<tag> \
  --jq '.assets[]|select(.name=="MANIFEST.json")|.digest'
```

2026-12-04 实测结果：

| 步 | 结果 |
|:--|:--|
| 上游 Latest | `v4.0-13d`（2026-10-15），**没有 v5** |
| 本地 `releaseTag` | `v4.0-13d` |
| 本地 `contentVersion` | `ca268829f7a9` |
| 本地 `MANIFEST.json` SHA256 | `770c64da335edfe01f9ca6a7536cc083e416a1b481782c662b6b1dcebf4fa866` |
| 远端 asset digest | `sha256:770c64da…4fa866` —— **一致** |

结论：本地即最新，无需重新下载。对不上时才走下节流程。

## 下载与校验

```bash
# 77 个年份分片 + MANIFEST.json + SHA256SUMS*.txt
gh release download v4.0-13d -R Renhuai123/ziwei-doushu --dir data/ziwei-v4 \
  --pattern 'year-*.jsonl.zst' --pattern 'MANIFEST.json' --pattern 'SHA256SUMS*.txt'

cd data/ziwei-v4 && sha256sum -c SHA256SUMS.txt    # 期望 77/77 OK
```

`ziwei-interp-v4-all.tar`（154 MB）是上面 77 个分片的总包，**不要**重复下载。

## 与排盘口径的关系

数据集是**离线语料**，不是运行时依赖：`lib/` 里没有任何代码读取它，仓库里也没有数据集文件。

- v4.0 数据集生成于 2026-10-15，用的是当时默认的星曜亮度「现代修正 v2」。
- 我们在 `ccb409c`（2026-10-20）之后已把默认亮度改为《斗数全书》，与主流排盘软件一致。
- 因此**同一张盘**用当前引擎排出的亮度字，可能与数据集里的亮度字不同；随亮度变化的少量解读句也会不同。
  引用数据集内容时以数据集自身口径为准，不要拿当前引擎输出「纠正」它。

## 数据集版本历史（上游）

| tag | 提交 | 发布日 | 命盘 | 解压后 | 覆盖年份 |
|:--|:--|:--|--:|--:|:--|
| `v3.0-samples` | `1f927d0` | 2026-05-01 | 518,400 | 33.1 GB | 1924–1983 |
| `v4.0-13d` | `0e39b5c` | 2026-10-15 | 674,976 | 56.6 GB | 1950–2026 |

tag 打在代码提交上，数据本体在 Releases 附件里 —— 看到 tag 不代表仓库里有数据文件。
