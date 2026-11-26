---
name: verify-chart-change
description: 改完紫微斗数排盘、历法、四化、格局、十二神相关代码后的验证清单。提交涉及 lib/ziwei/ 或 scripts/regression/ 的改动前必须执行；覆盖选哪个回归用例、如何补新回归并登记到 package.json、以及口径改动需要什么对照证据。
---

# 验证排盘改动

本项目的"测试"是一条 `tsx` 串联脚本，没有测试框架、没有断言库；回归用例放在 `scripts/regression/*.test.ts`，由 `package.json` 的 `test` 脚本按顺序 `&&` 起来。所以**新增用例不登记到 `package.json` 就等于不存在**，CI 也不会跑。

用例清单**随分支变化**：`work` 分支与上游 `main` 不完全一致（`main` 上的 `gender-validation.test.ts` 来自上游 `a600484`，`work` 上还没有）。动手前以 `python3 -c "import json;print(json.load(open('package.json'))['scripts']['test'])"` 或直接看 `package.json` 为准。

## 一、按改动范围选用例

| 改了什么 | 必跑用例 |
|---|---|
| 历法：真太阳时、时区、夏时制、钟表校正 | `dst-cn.test.ts`、`clock-adjust.test.ts`、`form-true-solar-day.test.ts` |
| 四柱/立春边界、公历日期合法性 | `sizhu-lichun-boundary.test.ts`、`solar-date-exists.test.ts` |
| 闰月归属 | `leap-policy-validation.test.ts` |
| 排盘主流程、宫位星曜 | `pan-integrity.test.ts` |
| 四化（本命、双四化同宫） | `natal-dual-sihua-same-palace.test.ts` |
| 格局 | `patterns-sihua-bonus.test.ts` |
| 十二神（红鸾天喜） | `hongluan-tianxi.test.ts` |
| 时辰索引/第三方引擎边界 | `iztro-time-index-boundary.test.ts` |
| 表单与 BirthInfo 映射 | `birthform-birthinfo-consistency.test.ts` |
| 合和（合盘）前后端一致性 | `heming-refresh.test.ts`、`heming-stream.test.ts` |
| 名人数据、命名口径 | `famous-hour-consistency.test.ts`、`neutral-naming.test.ts` |

跑法：

```bash
npx tsx scripts/regression/dst-cn.test.ts    # 先跑受影响的那一个，快
npm run typecheck                            # 类型是编译期错误，和测试分开
npm test                                     # 收尾跑全量：改动影响排盘结果时不可省
```

CI（`.github/workflows/ci.yml`）在 push 和 PR 上跑 `npm ci` → `npm run typecheck` → `npm test`，本地不跑等于让 CI 替你发现。

## 二、补新回归

1. 在 `scripts/regression/` 新建 `<主题>.test.ts`，用 `tsx` 直跑：失败时 `process.exit(1)` 并打印实际值与期望值，别只 `console.log`。
2. 用例要能**在改动前失败、改动后通过**。只断言恒真条件的用例不算回归。
3. 登记进 `package.json` 的 `test` 脚本（用 `&&` 追加），顺序无关但必须登记。
4. 用虚构生辰或公开资料（`lib/ziwei/famous.ts`），**不要写真实他人生辰**。

## 三、口径改动还要附对照证据

改排盘结果不是普通 bugfix，提交说明里要写清"原来怎么算、现在怎么算、依据是什么"：

- 依据是古籍原文 → 指出 `lib/classics/` 中的具体篇目；
- 依据是倪师原话 → 指出《天纪》第几集、几分几秒，对应 `docs/tianji-ziwei/entries.jsonl`；
- 依据是其他排盘软件 → 附截图。

"我觉得应该这样"没有出处的口径改动，上游一般不收（见 `CONTRIBUTING.md`）。提交信息本身按 `docs/contributing/commit-convention.md`：排盘算法改动用 `fix(engine):` 或 `feat(engine):`。

## 四、别顺手破坏的既有口径

- 不填出生地时，真太阳时校正必须不生效，结果与旧版**逐位一致**；
- 夏令时只判定、不自动扣除；
- 各流派可切换口径（辅星亮度、闰月归属、晚子时换日）保持可选，不合并成唯一答案；
- 晚子时换日与时辰支同一口径，都用真太阳时；
- 排盘结果变了会连带 AI 解读的输入变，改 `lib/ziwei/` 后留意 `app/api/interpret` 的缓存与历史命盘（`lib/history.ts`）是否需要兼容旧数据。

## 五、报告写法

说明改了哪个文件、跑了哪些命令、实际输出是什么、新增/修改了哪个回归用例。区分"本地跑通"和"CI 通过"——不要用前者代替后者。没有跑的用例要说明原因（例如 `work` 分支上缺少上游新增的用例文件）。
