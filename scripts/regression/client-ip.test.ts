/**
 * 回归：限流用的客户端 IP 只能取自可信来源。
 *
 * 背景（2026-12-02 线上实测）：`clientIp` 原本取 `x-forwarded-for` 的**第一跳**，
 * 而该头由客户端完全可控。在真实 IP 的免费额度已耗尽（`/api/usage` 显示 used=14 limit=5）
 * 的情况下，只要请求时自带一个编造的 `x-forwarded-for: 203.0.113.x`，就能拿到
 * 全新的 5 次额度（实测前 5 次 200、第 6 次才 429）。免费额度与付费墙因此形同虚设。
 *
 * 判定口径：
 *   Netlify 边缘注入的 `x-nf-client-connection-ip` 优先（客户端改不动）；
 *   回退到 `x-forwarded-for` 的**最后一跳**（Netlify 在末尾追加真实对端 IP，
 *   客户端伪造只能污染前面的跳数）；再回退 `x-real-ip`；全无则 `unknown`。
 */
import assert from 'node:assert/strict';
import { clientIp, usageKey } from '../../lib/usage';

const H = (init: Record<string, string>) => new Headers(init);

/* ① Netlify 边缘头优先：客户端伪造的 x-forwarded-for 必须被忽略 */
assert.equal(
  clientIp(H({
    'x-nf-client-connection-ip': '198.51.100.7',
    'x-forwarded-for': '203.0.113.99',
  })),
  '198.51.100.7',
  '存在 Netlify 边缘头时不得采信客户端的 x-forwarded-for',
);

/* ② 本地 dev 无 Netlify 头：取 x-forwarded-for 最后一跳，不是第一跳 */
assert.equal(
  clientIp(H({ 'x-forwarded-for': '203.0.113.9, 10.0.0.2' })),
  '10.0.0.2',
  '末跳写法必须取最后一跳；取第一跳会被客户端伪造',
);

/* ③ 只有 x-real-ip */
assert.equal(clientIp(H({ 'x-real-ip': '203.0.113.11' })), '203.0.113.11');

/* ④ x-forwarded-for 优先于 x-real-ip */
assert.equal(
  clientIp(H({ 'x-forwarded-for': '203.0.113.12', 'x-real-ip': '203.0.113.13' })),
  '203.0.113.12',
);

/* ⑤ 边缘头是空白串时必须降级，不能返回空白当作独立 IP 桶 */
assert.equal(
  clientIp(H({ 'x-nf-client-connection-ip': '   ', 'x-forwarded-for': '203.0.113.14' })),
  '203.0.113.14',
  '空白的边缘头不能被当成有效 IP',
);

/* ⑥ 头值两端的空格要 trim，否则同一个 IP 会分裂成多个额度桶 */
assert.equal(
  clientIp(H({ 'x-forwarded-for': '203.0.113.1 , 203.0.113.2 ' })),
  '203.0.113.2',
  '逗号残留或首尾空格会导致额度桶分裂',
);

/* ⑦ 完全无头时退化到 unknown，且不能产生空段 key */
assert.equal(clientIp(H({})), 'unknown');
assert.ok(usageKey('unknown').endsWith(':unknown'), 'unknown 必须作为完整段落在 key 末尾');

/* ⑧ 空 x-forwarded-for 不能让 key 以冒号结尾（空 IP 会把所有人并进同一个桶） */
const emptyKey = usageKey(clientIp(H({ 'x-forwarded-for': '' })));
assert.ok(!emptyKey.endsWith(':'), `IP 为空时 key 不能以冒号结尾：${emptyKey}`);

console.log('client ip trust-boundary regression passed');
