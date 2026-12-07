#!/usr/bin/env bash
# 查 Netlify 账户的 credits 用量与「还能发几次生产部署」。
#
# 用法：
#   bash .github/skills/local-build-deploy/scripts/credits.sh
#   npm run deploy:credits
#
# 退出码：0 成功；1 取不到 token / 站点未 link / API 失败。
#
# 为什么不能只看 API 的 credits.used：
#   GET /api/v1/accounts/{slug} 的 capabilities.credits.used 只反映「加购 credits」，
#   不累计套餐内配额（实测已因超额被拒时该字段仍为 0）。
#   Netlify 也没有 credits 明细/余额端点（/usage、/billing、/credits、/metered_usage…
#   全 404；审计日志要付费套餐）。所以只能用 deploy 历史推算。
#
# 计费口径（本脚本的核心，曾算错一次，别改回去）：
#   一次「生产发布」= 某笔 deploy 被 publish，即 published_at 落进本账期 → 15 credits。
#   必须按 published_at 过滤，**不能**按 context==="production" 过滤：
#   本项目走「传预览(draft) → restoreSiteDeploy 提升为生产」，deploy 的 context
#   即便上生产也恒为 "deploy-preview"（实测 4 笔已发布 deploy 全是）。按 context
#   过滤会恒命中 0，脚本永远虚报「已用 0 / 剩余满额」——这正是踩过的坑。
#   同理必须按 published_at 而非 created_at：提升 12-04 建的旧草稿，那 15 credits
#   算在「提升那天」所在账期，不在创建那天。
#   deploy-preview / 未发布 / 失败 → 0 credits。
#
# 本脚本只读，不消耗任何 credits。
set -uo pipefail

ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"
cd "$ROOT"

export NODE_USE_ENV_PROXY=1

red() { printf '\033[31m%s\033[0m\n' "$*" >&2; }
yellow() { printf '\033[33m%s\033[0m\n' "$*" >&2; }
green() { printf '\033[32m%s\033[0m\n' "$*"; }

STATE_FILE=".netlify/state.json"
if [ ! -f "$STATE_FILE" ]; then
  red "本目录未 link 到 Netlify 站点（缺 .netlify/state.json）"
  echo "  先执行：npx netlify-cli link --name frolicking-bublanina-f4c147" >&2
  exit 1
fi

SITE_ID="$(node -p "require('./$STATE_FILE').siteId" 2>/dev/null || echo '')"
if [ -z "$SITE_ID" ]; then
  red "读不到 .netlify/state.json 的 siteId"
  exit 1
fi

SITE_ID="$SITE_ID" node --input-type=module -e '
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const require = createRequire(process.cwd() + "/");
const siteId = process.env.SITE_ID;
const C = { red: "\u001b[31m", ylw: "\u001b[33m", grn: "\u001b[32m", dim: "\u001b[2m", off: "\u001b[0m" };
const out = (s) => process.stdout.write(s + "\n");
const bad = (s) => { process.stderr.write(C.red + s + C.off + "\n"); process.exit(1); };

let token = process.env.NETLIFY_AUTH_TOKEN;
if (!token) {
  try {
    const m = await import(pathToFileURL(require.resolve("netlify-cli/dist/lib/secure-storage.js")));
    token = (await m.getStoredAPIToken())?.token;
  } catch (e) {
    bad(`读 Netlify token 失败：${e.message}`);
  }
}
if (!token) bad("没有 Netlify token：先 npx netlify-cli login，或设置 NETLIFY_AUTH_TOKEN");

const H = { Authorization: `Bearer ${token}` };
const api = async (p) => {
  const r = await fetch(`https://api.netlify.com/api/v1${p}`, { headers: H });
  if (!r.ok) bad(`GET ${p} → HTTP ${r.status}`);
  return r.json();
};

// 1) 账户
const acct = await api("/accounts/kbzshun");
const planCredits = acct.plan_credits ?? 0;
const capUsed = acct.capabilities?.credits?.used ?? null;
const capIncl = acct.capabilities?.credits?.included ?? null;

// 2) 套餐
let planName = "<未知>";
try {
  const sub = await api("/accounts/kbzshun/subscription");
  planName = sub.title ?? sub.plan ?? "<未知>";
} catch { /* 订阅接口失败不致命 */ }

// 3) deploy 历史（分页拉本次账期内全部）
const from = acct.current_usage_period_start ? new Date(acct.current_usage_period_start) : null;
const to = acct.next_usage_period_start ? new Date(acct.next_usage_period_start) : null;
// 只能逐页拉全量：早先按 created_at 提前退出会漏掉「建得早、本账期才被提升」的发布
let all = [];
for (let page = 1; page <= 20; page++) {
  const batch = await api(`/sites/${siteId}/deploys?per_page=100&page=${page}`);
  if (!Array.isArray(batch) || batch.length === 0) break;
  all = all.concat(batch);
  if (batch.length < 100) break;
}
const inWin = (iso) => {
  if (!from || !to) return true;
  const t = new Date(iso);
  return t >= from && t < to;
};

// 计费项：本账期内被 publish 的 deploy（见文件头「计费口径」）
const published = all.filter((d) => d.published_at && inWin(d.published_at));
const createdInPeriod = all.filter((d) => inWin(d.created_at));
const failed = all.filter((d) => d.state === "error" && inWin(d.created_at));

const prodCredits = published.length * 15;
const remaining = Math.max(0, planCredits - prodCredits);
const deployLeft = Math.floor(remaining / 15);

const fmt = (d) => (d ? new Date(d).toLocaleString("zh-CN", { timeZone: "Asia/Shanghai", hour12: false }) : "-");
const pad = (s, n) => String(s).padEnd(n, " ");

out("");
out("==== Netlify credits 检测 ====");
out(`账户        : kbzshun（套餐 ${planName}）`);
out(`套餐额度    : ${planCredits} credits / 账期`);
out(`账期        : ${fmt(from)} → ${fmt(to)}（本地时间）`);
out("");
out(`API 报告值  : included=${capIncl ?? "-"}  used=${capUsed ?? "-"}`);
out(`  ${C.dim}↑ used 只统计加购 credits，不含套餐配额，别直接当已用量看${C.off}`);
out("");
out("---- 本账期生产发布（本站点，按 published_at 统计）----");
if (published.length === 0) {
  out(`  ${C.dim}（本账期还没有任何 deploy 被提升为生产）${C.off}`);
} else {
  for (const d of published.slice().sort((a, b) => a.published_at.localeCompare(b.published_at))) {
    out(`  ${fmt(d.published_at)}  ${pad(d.id, 28)} ${pad(d.title ?? "-", 20)} ${C.dim}${d.context}${C.off}`);
  }
}
out("");
out(`  生产发布          : ${pad(published.length, 3)} 次 × 15 = ${prodCredits} credits`);
out(`  本账期新建 deploy : ${pad(createdInPeriod.length, 3)} 次（含未提升的草稿，不计费）`);
out(`  失败 deploy       : ${pad(failed.length, 3)} 次 ×  0 = 0 credits`);
out("");
out("---- 结论 ----");
if (remaining <= 0) {
  process.stderr.write(C.red + `  本账期 credits 已用尽（推算 ${prodCredits}/${planCredits}）\n` + C.off);
  process.stderr.write(C.ylw + "  → production deploy 会被 403 拒（Account credit usage exceeded）\n" + C.off);
  process.stderr.write(C.ylw + "  → 但 deploy-preview 仍可用：npm run deploy -- --draft（0 credits，可无限试错）\n" + C.off);
} else {
  out(`  估算已用 : ${prodCredits} / ${planCredits} credits`);
  out(`  估算剩余 : ${remaining} credits  ≈ 还能发 ${C.grn}${deployLeft}${C.off} 次生产部署`);
}
if (acct.usages_exceeded?.length) out(`  ${C.red}已超额项：${acct.usages_exceeded.join(", ")}${C.off}`);
if (acct.sites_with_usage_exceeded?.length) out(`  ${C.red}超额站点：${acct.sites_with_usage_exceeded.join(", ")}${C.off}`);
out(`  自动充值 : ${acct.auto_topup_enabled ? "已开" : "未开"}`);
out("");
out(`${C.dim}说明：按「本账期内被 publish 的 deploy 数 × 15」推算，未发布的草稿不计费。`);
out(`带宽 20/GB、Web 请求 2/万次、Functions 10/GB-hour 也会消耗额度，本脚本未计入，故实际剩余可能更少。`);
out(`界面显示的已用量若与此不符，以 https://app.netlify.com/teams/kbzshun/billing 为准（API 无余额端点）。${C.off}`);
out("");
' 2>&1

