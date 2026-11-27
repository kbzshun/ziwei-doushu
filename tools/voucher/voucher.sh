#!/usr/bin/env bash
# 兑换码（voucher）管理工具 — 本地使用，勿提交到公开仓库
#
# 用法：
#   ./tools/voucher/voucher.sh sell 张三永久 forever  # 一步完成：生成永久码并绑定订单号
#   ./tools/voucher/voucher.sh gen 50 once           # 生成 50 个单次（7天）码
#   ./tools/voucher/voucher.sh gen 50 forever    # 生成 50 个永久码
#   ./tools/voucher/voucher.sh export once       # 导出可用单次码（每行一个）
#   ./tools/voucher/voucher.sh list              # 查看全部码与使用状态
#   ./tools/voucher/voucher.sh redeem ZW-XXXXX   # 测试核销（会消耗一个码）
#
# 首次使用：在 tools/voucher/.local.env 中写入 ADMIN_TOKEN=你的token（可同时设置 BASE_URL）。
set -euo pipefail

BASE_URL="${BASE_URL:-https://frolicking-bublanina-f4c147.netlify.app}"
# 从本地文件读取密钥（该文件已在 .gitignore 中，不会进仓库）
CONF_FILE="$(dirname "$0")/.local.env"
if [ -f "$CONF_FILE" ]; then
  # shellcheck disable=SC1090
  . "$CONF_FILE"
fi
if [ -z "${ADMIN_TOKEN:-}" ]; then
  echo "缺少 ADMIN_TOKEN：请在 tools/voucher/.local.env 中写入 ADMIN_TOKEN=你的token" >&2
  exit 1
fi

# 参数既可以是兑换码，也可以是用 bind 绑定过的订单号（查本地订单簿）
resolve_code() {
  local a="$1"
  case "$a" in
    ZW*) printf '%s' "$a" ;;
    stats)
    days="${2:-7}"
    recent="${3:-20}"
    curl -sS "$BASE_URL/api/admin/stats?days=$days&recent=$recent" \
      -H "Authorization: Bearer $ADMIN_TOKEN" | python3 -c '
import sys, json, datetime
d = json.load(sys.stdin)
if not d.get("ok"):
    print("错误:", d); raise SystemExit(1)
print("%-12s %7s %7s" % ("日期", "PV", "UV"))
for x in d["days"]:
    print("%-12s %7d %7d" % (x["day"], x["pv"], x["uv"]))
print("-" * 28)
print("合计 PV %d ｜ 日均 UV %d" % (d["totalPv"], d["avgUv"]))
t = d.get("today") or {}
if t.get("topPaths"):
    print()
    print("今日热门页面：")
    for p in t["topPaths"]:
        print("  %-26s %d" % (p["path"], p["count"]))
if d.get("recent"):
    print()
    print("最近访问（%s）：" % d["recentDay"])
    for v in d["recent"]:
        ts = datetime.datetime.fromtimestamp(v["t"] / 1000).strftime("%m-%d %H:%M")
        print("  %s  %-20s %s" % (ts, v.get("ip", "-"), v.get("path", "-")))
'
    ;;
  ips)
    limit="${2:-50}"
    day="${3:-}"
    qs="?days=1&recent=$limit"
    if [ -n "$day" ]; then qs="$qs&day=$day"; fi
    curl -sS "$BASE_URL/api/admin/stats$qs" \
      -H "Authorization: Bearer $ADMIN_TOKEN" | python3 -c '
import sys, json, datetime
d = json.load(sys.stdin)
if not d.get("ok"):
    print("错误:", d); raise SystemExit(1)
t = d.get("today") or {}
print("日期 %s ｜ PV %d ｜ UV %d" % (d["recentDay"], t.get("pv", 0), t.get("uv", 0)))
for v in d["recent"]:
    ts = datetime.datetime.fromtimestamp(v["t"] / 1000).strftime("%m-%d %H:%M:%S")
    print("  %s  %-20s %s" % (ts, v.get("ip", "-"), v.get("path", "-")))
'
    ;;
  *)
      python3 -c 'import csv, os, sys
p = os.path.join(os.path.dirname(os.path.abspath(sys.argv[1])), "orders.csv")
want = sys.argv[2].strip().lower()
if os.path.exists(p):
    for row in csv.reader(open(p, encoding="utf-8")):
        if len(row) >= 2 and row[0].strip().lower() == want:
            print(row[1].strip().upper())
' "$0" "$a"
      ;;
  esac
}

cmd="${1:-list}"

case "$cmd" in
  gen)
    n="${2:-1}"
    plan="${3:-once}"   # once | forever | month | quarter
    out=$(curl -sS -X POST "$BASE_URL/api/admin/codes" \
      -H "Authorization: Bearer $ADMIN_TOKEN" \
      -H 'Content-Type: application/json' \
      -d "{\"count\":$n,\"plan\":\"$plan\"}")
    echo "$out" | python3 -m json.tool
    # 失败（如 unauthorized）不记账
    echo "$out" | python3 -c 'import sys,json; sys.exit(0 if json.load(sys.stdin).get("ok") else 1)' || exit 1
    # 记账：ledger.csv
    echo "$out" | python3 -c "
import sys, json, datetime, os
d = json.load(sys.stdin)
path = os.path.join(os.path.dirname(os.path.abspath('$0')), 'ledger.csv')
new = not os.path.exists(path)
with open(path, 'a', encoding='utf-8') as f:
    if new: f.write('时间,套餐,兑换码,状态\n')
    for c in d.get('codes', []):
        f.write(f'{datetime.datetime.now():%Y-%m-%d %H:%M},{sys.argv[1]},{c},未发出\n')
print('已记账 ->', path)
" "$plan"
    ;;
  clean)
    curl -sS -X DELETE "$BASE_URL/api/admin/codes" \
      -H "Authorization: Bearer $ADMIN_TOKEN" \
      -H 'Content-Type: application/json' -d '{"all":true}' | python3 -m json.tool
    ;;
  del)
    code="${2:?用法: ./voucher.sh del ZWM-XXXX}"
    curl -sS -X DELETE "$BASE_URL/api/admin/codes" \
      -H "Authorization: Bearer $ADMIN_TOKEN" \
      -H 'Content-Type: application/json' -d "{\"codes\":[\"$code\"]}" | python3 -m json.tool
    ;;
  list)
    curl -sS "$BASE_URL/api/admin/codes" \
      -H "Authorization: Bearer $ADMIN_TOKEN" \
      | python3 -c '
import sys, json, datetime, os, csv
d = json.load(sys.stdin)
if "error" in d:
    print("错误:", d); raise SystemExit(1)
names = {"once": "单次", "month": "包月", "quarter": "包季", "forever": "永久"}
by_prefix = {"ZWO": "once", "ZWM": "month", "ZWQ": "quarter", "ZWF": "forever"}
# 本地订单簿：线上核销会覆盖记录丢掉订单号，这里兜底还原
orders = {}
op = os.path.join(os.path.dirname(os.path.abspath("'"$0"'")), "orders.csv")
if os.path.exists(op):
    with open(op, encoding="utf-8") as f:
        for row in csv.reader(f):
            if len(row) >= 2 and row[1].strip():
                orders[row[1].strip().upper()] = row[0].strip()
rows = d["codes"]
free = [c for c in rows if not c["record"].get("used")]
print("共 %d 个：可用 %d / 已用 %d" % (len(rows), len(free), len(rows) - len(free)))
print("兑换码         套餐  状态  订单号                时间")
for c in rows:
    r = c["record"] or {}
    code = c["code"]
    key = r.get("plan") or by_prefix.get(code.split("-")[0], "once")
    plan = names.get(key, "单次")
    state = "已用" if r.get("used") else "可用"
    ts = r.get("usedAt") or 0
    when = datetime.datetime.fromtimestamp(ts / 1000).strftime("%m-%d %H:%M") if ts else "-"
    order = r.get("order") or orders.get(code.upper()) or "-"
    print("%-14s %-5s %-5s %-20s %s" % (code, plan, state, order, when))
'
    ;;

  sell)
    order="${2:?用法: ./tools/voucher/voucher.sh sell 订单号 [once|forever]}"
    plan="${3:-forever}"
    gen_out=$(curl -sS -X POST "$BASE_URL/api/admin/codes" \
      -H "Authorization: Bearer $ADMIN_TOKEN" \
      -H 'Content-Type: application/json' \
      -d "{\"count\":1,\"plan\":\"$plan\"}")
    code=$(echo "$gen_out" | python3 -c 'import sys,json; d=json.load(sys.stdin); print((d.get("codes") or [""])[0]) if d.get("ok") else sys.exit(1)') || {
      echo "$gen_out" >&2
      exit 1
    }
    bind_out=$(curl -sS -X POST "$BASE_URL/api/admin/claim" \
      -H "Authorization: Bearer $ADMIN_TOKEN" \
      -H 'Content-Type: application/json' \
      -d "{\"order\":\"$order\",\"code\":\"$code\"}")
    echo "$bind_out" | python3 -m json.tool
    echo "$bind_out" | python3 -c 'import sys,json; sys.exit(0 if json.load(sys.stdin).get("ok") else 1)' || exit 1
    printf '%s,%s,%s\n' "$order" "$code" "$(date '+%Y-%m-%d %H:%M')" >> "$(dirname "$0")/orders.csv"
    echo "已完成生成并绑定：用户访问 $BASE_URL/claim 输入 $order 即可取码（$code）"
    ;;
  bind)
    order="${2:?用法: ./tools/voucher/voucher.sh bind 订单号 ZW-XXXX}"
    code="${3:?用法: ./tools/voucher/voucher.sh bind 订单号 ZW-XXXX}"
    out=$(curl -sS -X POST "$BASE_URL/api/admin/claim" \
      -H "Authorization: Bearer $ADMIN_TOKEN" \
      -H 'Content-Type: application/json' \
      -d "{\"order\":\"$order\",\"code\":\"$code\"}")
    echo "$out" | python3 -m json.tool
    echo "$out" | python3 -c 'import sys,json; sys.exit(0 if json.load(sys.stdin).get("ok") else 1)' || exit 1
    # 本地订单簿：即使线上核销覆盖了记录，也能还原订单号
    printf '%s,%s,%s\n' "$order" "$code" "$(date '+%Y-%m-%d %H:%M')" >> "$(dirname "$0")/orders.csv"
    echo "已绑定：用户访问 $BASE_URL/claim 输入 $order 即可取码"
    ;;
  redeem)
    code="${2:?用法: ./tools/voucher/voucher.sh redeem ZW-XXXXX}"
    curl -sS -X POST "$BASE_URL/api/redeem" \
      -H 'Content-Type: application/json' \
      -d "{\"code\":\"$code\"}" | python3 -m json.tool
    ;;
  purge-used)
    # 停用（删除）所有已核销的兑换码：先预览，加 --yes 才真正执行
    used=$(curl -sS "$BASE_URL/api/admin/codes" \
      -H "Authorization: Bearer $ADMIN_TOKEN" \
      | python3 -c 'import sys,json; d=json.load(sys.stdin); print(" ".join(c["code"] for c in d["codes"] if c["record"].get("used")))')
    if [ -z "$used" ]; then echo "没有已用的兑换码，无需操作"; exit 0; fi
    n=$(echo "$used" | wc -w)
    echo "将停用以下 $n 个已用兑换码（从线上删除，不可恢复）："
    for c in $used; do echo "  $c"; done
    if [ "${2:-}" != "--yes" ]; then
      echo
      echo "确认执行：./tools/voucher/voucher.sh purge-used --yes"
      exit 0
    fi
    body=$(python3 -c 'import json,sys; print(json.dumps({"codes": sys.argv[1:]}))' $used)
    curl -sS -X DELETE "$BASE_URL/api/admin/codes" \
      -H "Authorization: Bearer $ADMIN_TOKEN" \
      -H 'Content-Type: application/json' -d "$body" | python3 -m json.tool
    echo "订单号历史仍保留在 tools/voucher/orders.csv"
    ;;
  revoke)
    arg="${2:-}"
    if [ -z "$arg" ]; then
      curl -sS -X POST "$BASE_URL/api/admin/revoke" \
        -H "Authorization: Bearer $ADMIN_TOKEN" \
        -H 'Content-Type: application/json' -d '{}' | python3 -m json.tool
      echo "已停用全部历史订单：此前发出的兑换凭证立即失效"
    else
      code=$(resolve_code "$arg")
      if [ -z "$code" ]; then
        echo "没找到兑换码：$arg（订单号需要先 bind 过）" >&2
        exit 1
      fi
      curl -sS -X POST "$BASE_URL/api/admin/revoke" \
        -H "Authorization: Bearer $ADMIN_TOKEN" \
        -H 'Content-Type: application/json' -d "{\"code\":\"$code\"}" | python3 -m json.tool
      echo "已停用 $code（该码发出的凭证立即失效，其他订单不受影响）"
    fi
    ;;
  restore)
    arg="${2:?用法: ./voucher.sh restore 兑换码或订单号}"
    code=$(resolve_code "$arg")
    if [ -z "$code" ]; then echo "没找到兑换码：$arg" >&2; exit 1; fi
    curl -sS -X DELETE "$BASE_URL/api/admin/revoke" \
      -H "Authorization: Bearer $ADMIN_TOKEN" \
      -H 'Content-Type: application/json' -d "{\"code\":\"$code\"}" | python3 -m json.tool
    echo "已恢复 $code"
    ;;
  revoke-status)
    if [ -n "${2:-}" ]; then
      code=$(resolve_code "$2")
      curl -sS "$BASE_URL/api/admin/revoke?code=$code" \
        -H "Authorization: Bearer $ADMIN_TOKEN" | python3 -m json.tool
    else
      curl -sS "$BASE_URL/api/admin/revoke" \
        -H "Authorization: Bearer $ADMIN_TOKEN" | python3 -m json.tool
    fi
    ;;
  export)
    want_plan="${2:-}"
    curl -sS "$BASE_URL/api/admin/codes" \
      -H "Authorization: Bearer $ADMIN_TOKEN" \
      | python3 -c '
import sys, json
d = json.load(sys.stdin)
if "error" in d:
    print("错误:", d, file=sys.stderr); raise SystemExit(1)
want = sys.argv[1].strip().lower()
by_prefix = {"ZWO": "once", "ZWM": "month", "ZWQ": "quarter", "ZWF": "forever"}
for c in d.get("codes", []):
    r = c["record"] or {}
    if r.get("used"):
        continue
    code = c["code"]
    key = r.get("plan") or by_prefix.get(code.split("-")[0], "once")
    if want and key != want:
        continue
    print(code)
' "$want_plan"
    ;;
  *)
    echo "用法: $0 {sell 订单号 [once|forever] | gen [数量] [once|forever|month|quarter] | export [once|forever] | list | bind 订单号 兑换码 | redeem 兑换码 | purge-used [--yes] | revoke [兑换码/订单号] | restore 兑换码/订单号 | revoke-status [Code] | stats [天数] | ips [条数] [日期] | del 兑换码 | clean}"; exit 1
    ;;
esac
