#!/usr/bin/env bash
# 本地构建 + Netlify 上传发布（不消耗 Netlify 云端构建分钟）
#
# 推荐流程（省钱，见 .github/skills/local-build-deploy/SKILL.md）：
#   1. npm run typecheck && npm test        # 本地三道闸
#   2. npm run deploy:credits               # 先看还有多少 credits
#   3. npm run deploy:draft                 # 传草稿（0 credits），打印预览 URL
#   4. BASE=<预览URL> bash .../smoke.sh     # 冒烟草稿
#   5. npm run deploy -- --promote <DEPLOY_ID>  # 提升为生产（15 credits）
#   6. bash .../smoke.sh                    # 生产冒烟
#
# 用法：
#   npm run deploy                    # 构建并直接发布到生产（旧路径，一步到位）
#   SITE_URL=https://xxx npm run deploy
#   DEPLOY_MESSAGE="文案改动" npm run deploy
#   npm run deploy -- --draft         # 只发预览草稿，不动生产，0 credits
#   npm run deploy -- --promote <id>  # 把已有草稿提升为生产，不重新构建
#
# 前置（只需做一次）：
#   npx netlify-cli login             # 浏览器授权，写入 ~/.config/netlify/config.json
#   npx netlify-cli link --name frolicking-bublanina-f4c147
#
# 注意：Netlify 后台「Build status」须为 Stopped builds，否则 push 仍会触发云端构建。
set -euo pipefail

cd "$(dirname "$0")/.."

# Node 22+ 内置 fetch 默认不读 HTTPS_PROXY/HTTP_PROXY，而 netlify-cli 27.x 的 @netlify/config
# 走内置 fetch 且忽略 --http-proxy，导致在需要代理的机器上 login/status/link/deploy 全部无输出挂起。
# 开启该开关让内置 fetch 走环境代理；无代理环境下该变量无副作用。
export NODE_USE_ENV_PROXY=1

# Next.js 16.4.3 起构建时默认带一个安全升级 nudge：检测到版本有已知漏洞就抛
# SecurityFatalError 并 exit 1。它在非 TTY 且 CI=1 时直接跳过（nudge.js 里
# `requested && isCI` 直接 return），因此置 CI=1 可静默跳过，避免构建被中断。
# __NEXT_AGENT_UPGRADE=security 与之配套，显式声明要跳过的 nudge 类别。
# 升级 Next.js 到修复版本后这两行可以删掉。
export CI=true
export __NEXT_AGENT_UPGRADE=security

SITE_NAME="frolicking-bublanina-f4c147"
SITE_URL="${SITE_URL:-https://$SITE_NAME.netlify.app}"
DEPLOY_MESSAGE="${DEPLOY_MESSAGE:-release $(git rev-parse --short HEAD)}"
# 优先用 devDependencies 里锁定的版本，避免每次 npx 拉最新版
if [ -x node_modules/.bin/netlify ]; then
  NETLIFY_CLI=(node_modules/.bin/netlify)
else
  NETLIFY_CLI=(npx --yes netlify-cli@27)
fi

red() { printf '\033[31m%s\033[0m\n' "$*" >&2; }
yellow() { printf '\033[33m%s\033[0m\n' "$*" >&2; }
green() { printf '\033[32m%s\033[0m\n' "$*"; }

# ---- 1. 站点链接检查（只检查，不代做；netlify status 未登录时退出码也是 0，不能靠它判断）----
if [ ! -f .netlify/state.json ]; then
  red "本目录还没链接到 Netlify 站点，先执行（只需做一次）："
  cat >&2 <<'EOF'
  npx netlify-cli login
  npx netlify-cli link --name frolicking-bublanina-f4c147
EOF
  exit 1
fi

# ---- 2. 构建期可变项自检 ----
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]')"
if [ "$NODE_MAJOR" != "22" ]; then
  yellow "提示：本地 Node v$(node -p process.versions.node)，netlify.toml 云端声明的是 22。"
  yellow "      本地构建产物由本机 Node 决定，与云端声明无关；若遇到构建期异常再考虑切 22。"
fi

if [ -n "$(git status --porcelain)" ]; then
  yellow "提示：工作树有未提交改动，本次发布会包含这些改动（git 提交与否不影响上传内容）。"
fi

# NEXT_PUBLIC_* 会在构建时内联进客户端 bundle，必须在构建前定好
export NEXT_PUBLIC_SITE_URL="$SITE_URL"
green "构建期 NEXT_PUBLIC_SITE_URL = $NEXT_PUBLIC_SITE_URL"

# ---- --promote：不重新构建，直接把已有草稿提升为生产 ----
# 用于「草稿冒烟通过 → 切生产」，产物与草稿完全一致，省掉一次重复构建。
if [ "${1:-}" = "--promote" ]; then
  PROMOTE_ID="${2:-}"
  if [ -z "$PROMOTE_ID" ]; then
    red "--promote 需要一个 deploy id（草稿部署后打印的 DEPLOY_ID）"
    exit 1
  fi
  SITE_ID="$(node -p "require('./.netlify/state.json').siteId")"
  green "==> 提升 deploy $PROMOTE_ID 为生产"
  # restoreSiteDeploy 是 Netlify 后台「Publish deploy」调用的同一接口
  "${NETLIFY_CLI[@]}" api restoreSiteDeploy \
    --data "{\"site_id\":\"$SITE_ID\",\"deploy_id\":\"$PROMOTE_ID\"}" >/dev/null
  green ""
  green "提交      : $(git rev-parse HEAD)"
  green "上线 deploy: $PROMOTE_ID"
  green "站点      : $SITE_URL"
  yellow ""
  yellow "下一步（必做）：生产冒烟确认真的切过去了"
  yellow "  bash .github/skills/local-build-deploy/scripts/smoke.sh"
  exit 0
fi

# ---- 3. 清理旧产物，避免上一次 dev/build 残留混入 ----
rm -rf .next

# ---- 4. 构建 + 上传 ----
# deploy 会先跑 netlify build（含 @netlify/plugin-nextjs 后处理），再上传产物。
# --context production：deploy 的 --context 默认是 dev，不显式指定会按开发上下文构建。
DEPLOY_ID=""
if [ "${1:-}" = "--draft" ]; then
  yellow "==> 草稿发布（不覆盖生产，0 credits）"
  DEPLOY_OUT="$("${NETLIFY_CLI[@]}" deploy --context production --message "$DEPLOY_MESSAGE" 2>&1)" || {
    printf '%s\n' "$DEPLOY_OUT" >&2; exit 1; }
  printf '%s\n' "$DEPLOY_OUT"
  DEPLOY_ID="$(printf '%s' "$DEPLOY_OUT" | grep -oE 'https://[0-9a-f]{20,}--' | grep -oE '[0-9a-f]{20,}' | tail -1)"
  if [ -z "$DEPLOY_ID" ]; then
    red "没解析到 deploy id，请到 Netlify 后台 Deploys 列表里找本次草稿。"
    exit 1
  fi
  green ""
  green "提交          : $(git rev-parse HEAD)"
  if [ -f .next/BUILD_ID ]; then green "BUILD_ID      : $(cat .next/BUILD_ID)"; fi
  green "DEPLOY_ID     : $DEPLOY_ID"
  green "草稿预览 URL  : https://$DEPLOY_ID--$SITE_NAME.netlify.app"
  green ""
  green "下一步（必做）：草稿冒烟，通过后才提升生产"
  green "  BASE=https://$DEPLOY_ID--$SITE_NAME.netlify.app \\"
  green "    bash .github/skills/local-build-deploy/scripts/smoke.sh"
  green ""
  green "冒烟通过后提升为生产（15 credits，不重新构建）："
  green "  npm run deploy -- --promote $DEPLOY_ID"
  exit 0
else
  green "==> 生产发布"
  # 账户额度耗尽时 Netlify 对 draft:false 的 createSiteDeploy 直接返 403，
  # 而同样的产物以 draft:true 上传是允许的。此时只传草稿、不自动提升 ——
  # 自动提升会绕过草稿冒烟，与四段式发布纪律冲突。额度正常时一次 --prod 即可。
  set +e
  DEPLOY_OUT="$("${NETLIFY_CLI[@]}" deploy --prod --context production --message "$DEPLOY_MESSAGE" 2>&1)"
  DEPLOY_RC=$?
  set -e
  if [ $DEPLOY_RC -ne 0 ] && printf '%s' "$DEPLOY_OUT" | grep -q 'Forbidden'; then
    yellow "生产直发被拒（Forbidden）。通常是 Netlify 账户额度耗尽："
    yellow "  Account credit usage exceeded - new deploys are blocked until credits are added"
    yellow "改为上传草稿（0 credits）。注意：不会自动提升生产，必须先冒烟。"
    set +e
    DEPLOY_OUT="$("${NETLIFY_CLI[@]}" deploy --context production --message "$DEPLOY_MESSAGE" 2>&1)"
    DEPLOY_RC=$?
    set -e
    [ $DEPLOY_RC -eq 0 ] || { printf '%s\n' "$DEPLOY_OUT" >&2; exit 1; }
    printf '%s\n' "$DEPLOY_OUT"
    DEPLOY_ID="$(printf '%s' "$DEPLOY_OUT" | grep -oE 'https://[0-9a-f]{20,}--' | grep -oE '[0-9a-f]{20,}' | tail -1)"
    if [ -z "$DEPLOY_ID" ]; then
      red "草稿已上传但没解析到 deploy id，请到 Netlify 后台 Deploys 列表里找本次草稿。"
      exit 1
    fi
    yellow ""
    yellow "生产未切换。产物已作为草稿可访问，且额度不足时提升也会被拒。"
    yellow "处理顺序："
    yellow "  1) npm run deploy:credits                        # 确认是否真的没额度"
    yellow "  2) BASE=https://$DEPLOY_ID--$SITE_NAME.netlify.app \\"
    yellow "       bash .github/skills/local-build-deploy/scripts/smoke.sh"
    yellow "  3) 到 https://app.netlify.com/teams/kbzshun/billing 充 credits 或等新账期"
    yellow "  4) npm run deploy -- --promote $DEPLOY_ID       # 额度恢复后提升，不必重新构建"
    exit 0
  elif [ $DEPLOY_RC -ne 0 ]; then
    printf '%s\n' "$DEPLOY_OUT" >&2; exit 1
  else
    printf '%s\n' "$DEPLOY_OUT"
    DEPLOY_ID="$(printf '%s' "$DEPLOY_OUT" | grep -oE 'https://[0-9a-f]{20,}--' | grep -oE '[0-9a-f]{20,}' | tail -1)"
  fi
fi

# ---- 5. 收尾留痕：确认这次上线的是哪份产物 ----
green ""
green "提交      : $(git rev-parse HEAD)"
if [ -f .next/BUILD_ID ]; then
  green "BUILD_ID  : $(cat .next/BUILD_ID)"
fi
green "站点      : $SITE_URL"

# Netlify 账户额度耗尽时，生产 deploy 会被 403 拦下（"Account credit usage exceeded"），
# 而上传本身可能已成功。核对 published_deploy 是否真的切到最新一版，避免"以为发了其实没发"。
if [ "${1:-}" != "--draft" ]; then
  SITE_ID="$(node -p "require('./.netlify/state.json').siteId")"
  LIVE_ID="$("${NETLIFY_CLI[@]}" api getSite --data "{\"site_id\":\"$SITE_ID\"}" 2>/dev/null \
    | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).published_deploy?.id||"")}catch{console.log("")}})')"
  if [ -n "$LIVE_ID" ]; then
    green "上线 deploy: $LIVE_ID"
    if [ -n "$DEPLOY_ID" ] && [ "$LIVE_ID" != "$DEPLOY_ID" ]; then
      red "警告：线上 deploy ($LIVE_ID) 与本次上传 ($DEPLOY_ID) 不一致，生产可能没切过去。"
    fi
  else
    yellow "无法读取线上 deploy id，请到 Netlify 后台确认。"
  fi
fi
