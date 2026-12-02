#!/usr/bin/env bash
# 线上冒烟：确认生产域名真的在跑本次产物。
#
# 用法：
#   bash .github/skills/local-build-deploy/scripts/smoke.sh                  # 默认线上域名
#   BASE=https://xxx bash .github/skills/local-build-deploy/scripts/smoke.sh # 换地址（验证预览 deploy）
#
# 退出码：0 全部通过；1 有路由非 200 或域名内联错误。
#
# 为什么需要这个脚本而不只是看 CLI 的 "Deploy complete"：
# 1. Netlify 额度耗尽时，产物上传成功但生产不会切换，CLI 仍会打印 Deploy complete。
# 2. NEXT_PUBLIC_SITE_URL 没在构建期生效时，站点能打开但 sitemap/canonical 指向
#    http://localhost:3000 —— 只有抓页面才能发现。
set -uo pipefail

BASE="${BASE:-https://frolicking-bublanina-f4c147.netlify.app}"
EXPECT_HOST="$(printf '%s' "$BASE" | sed -E 's#^https?://##; s#/.*$##')"

# 需要代理才能出网的机器上，curl 不读 HTTPS_PROXY，必须显式 -x
CURL=(curl -s --max-time 30)
if [ -n "${HTTPS_PROXY:-}" ]; then
  CURL+=(-x "$HTTPS_PROXY")
fi

red() { printf '\033[31m%s\033[0m\n' "$*" >&2; }
green() { printf '\033[32m%s\033[0m\n' "$*"; }
FAIL=0

echo "目标  : $BASE"
echo "期望域名: $EXPECT_HOST"
echo

ROUTES=(
  / /chart /heming /knowledge /library /pricing
  /preview /privacy /terms /robots.txt /sitemap.xml /api/usage
)

echo "---- 路由 ----"
for p in "${ROUTES[@]}"; do
  code="$("${CURL[@]}" -o /dev/null -w '%{http_code}' "$BASE$p")"
  if [ "$code" = "200" ]; then
    printf '  \033[32m%s\033[0m %-14s\n' "$code" "$p"
  else
    printf '  \033[31m%s\033[0m %-14s\n' "$code" "$p"
    FAIL=1
  fi
done
echo

echo "---- NEXT_PUBLIC_SITE_URL 是否构建期内联 ----"
SITEMAP="$("${CURL[@]}" "$BASE/sitemap.xml")"
HOST_HITS="$(printf '%s' "$SITEMAP" | grep -c "$EXPECT_HOST" || true)"
LOCAL_HITS="$(printf '%s' "$SITEMAP" | grep -c 'localhost' || true)"
printf '  sitemap 含期望域名: %s 处\n' "$HOST_HITS"
printf '  sitemap 含 localhost: %s 处\n' "$LOCAL_HITS"
if [ "$HOST_HITS" -gt 0 ] && [ "$LOCAL_HITS" -eq 0 ]; then
  green '  OK'
else
  red '  失败：构建时 NEXT_PUBLIC_SITE_URL 没生效，需重新 npm run deploy'
  FAIL=1
fi

CANON="$("${CURL[@]}" "$BASE/" | grep -o 'rel="canonical" href="[^"]*"' | head -1)"
printf '  首页 canonical: %s\n' "${CANON:-<未找到>}"
if printf '%s' "$CANON" | grep -q "$EXPECT_HOST"; then
  green '  OK'
else
  red '  失败：canonical 不是线上域名'
  FAIL=1
fi
echo

echo "---- 生产 deploy 是否已切换 ----"
ROOT="$(git -C "$(dirname "$0")" rev-parse --show-toplevel 2>/dev/null || pwd)"
STATE_FILE="$ROOT/.netlify/state.json"
if [ -f "$STATE_FILE" ]; then
  SITE_ID="$(node -p "require('$STATE_FILE').siteId" 2>/dev/null || echo '')"
  if [ -n "$SITE_ID" ]; then
    ( cd "$ROOT" && NODE_USE_ENV_PROXY=1 node -e '
      const id = process.argv[1];
      import("./node_modules/netlify-cli/dist/lib/secure-storage.js").then(async (m) => {
        const t = process.env.NETLIFY_AUTH_TOKEN || (await m.getStoredAPIToken()).token;
        const r = await fetch(`https://api.netlify.com/api/v1/sites/${id}`, {
          headers: { Authorization: `Bearer ${t}` },
        });
        if (!r.ok) { console.log(`  查不到站点信息 (HTTP ${r.status})`); return; }
        const s = await r.json();
        const d = s.published_deploy || {};
        console.log(`  published_deploy.id     : ${d.id}`);
        console.log(`  published_deploy.state  : ${d.state}`);
        console.log(`  published_deploy.context: ${d.context}`);
      }).catch((e) => console.log(`  查询失败: ${e.message}`));
    ' "$SITE_ID" )
  else
    echo '  跳过：读不到 .netlify/state.json 的 siteId'
  fi
else
  echo '  跳过：本目录未 link（无 .netlify/state.json）'
fi
echo

if [ "$FAIL" -eq 0 ]; then
  green "冒烟通过：$BASE"
else
  red "冒烟失败，详见上面标红项"
fi
exit "$FAIL"
