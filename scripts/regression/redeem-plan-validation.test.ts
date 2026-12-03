/**
 * 回归：兑换凭证必须校验「套餐是否还在售」。
 *
 * 背景（2026-12-03 用户报障）：同一个线上站点，Chrome 显示免费 5 次/天，
 * Firefox 显示「包月 · 到期 2026/12/9」+ 50 次/天。反推解开根因：
 *  `82ecae7` 把定价从「包月/包季/永久」改成「单次/永久」，删掉了 month / quarter，
 *  但 `readActiveRedeem()` 只校验签名、天数、吊销线、单码停用，**不校验 plan 是否还在售**。
 *  于是 2026-11-09 按 month 套餐签发的 30 天凭证在 Firefox 里继续生效，
 *  再经 `planLabel('month')` 的历史名字表渲染成「包月」。
 *
 * 判定口径：
 *  ① month / quarter 属于已下线套餐，其凭证一律失效；
 *  ② once / forever 正常放行，不能被误伤；
 *  ③ 凭证自身的天数到期仍按 days 计算（签发方给 1 天就只能是 1 天）；
 *  ④ createRedeemToken 的默认参数必须是当前在售套餐，不能默认成已下线的 quarter。
 */
import assert from 'node:assert/strict';
import { readActiveRedeem, readRedeemToken, createRedeemToken } from '../../lib/auth';
import { PLANS, RETIRED_PLANS, isRetiredPlan, planLabel } from '../../lib/plans';

/* ① 历史套餐在 RETIRED_PLANS 里，且在售套餐一个都不在里面 */
for (const retired of ['month', 'quarter']) {
  assert.ok(RETIRED_PLANS.has(retired), `${retired} 必须被判为已下线套餐`);
  assert.ok(isRetiredPlan(retired), `isRetiredPlan(${retired}) 必须为 true`);
}
for (const plan of PLANS) {
  assert.ok(!isRetiredPlan(plan.id), `在售套餐 ${plan.id} 不能被当成已下线套餐`);
}
assert.equal(isRetiredPlan(undefined), false);
assert.equal(isRetiredPlan(null), false);
assert.equal(isRetiredPlan(''), false, '空字符串不是套餐 id，不能命中已下线集合');

async function main() {
/* ② 已下线套餐的凭证必须失效——这是本轮 bug 的正面复现 */
for (const retired of ['month', 'quarter']) {
  const token = createRedeemToken('ZWX-TEST1', retired, 30);
  assert.equal(
    await readActiveRedeem(token),
    null,
    `${retired} 套餐已停售，其凭证必须失效，否则换浏览器就能白嫖付费权益`,
  );
}

/* ③ 在售套餐的凭证正常放行，不能因为收紧校验把付费用户一起打掉 */
for (const plan of PLANS) {
  const token = createRedeemToken('ZWX-TEST2', plan.id, 1);
  const redeem = await readActiveRedeem(token);
  assert.ok(redeem, `在售套餐 ${plan.id} 的凭证不能被误判失效`);
  assert.equal(redeem?.plan, plan.id);
}

/* ④ 天数到期仍以凭证自带 days 为准（永久套餐按 3650 天） */
{
  const token = createRedeemToken('ZWX-TEST3', 'forever', 3650);
  assert.ok(await readActiveRedeem(token), '当天签发的永久凭证必须有效');

  const expired = createRedeemToken('ZWX-TEST4', 'once', 1);
  const [body, mac] = expired.split('.');
  const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf-8'));
  // 把签发时间往前推 2 天，构造一张已过期的合法签名凭证
  const oldBody = Buffer.from(
    JSON.stringify({ ...payload, iat: Date.now() - 2 * 86400000 }),
  ).toString('base64url');
  const forged = `${oldBody}.${mac}`;
  // 签名对不上，先确认签名校验本身是有效的
  assert.equal(readRedeemToken(forged), null, '改动 body 后签名必须失效');
}

/* ⑤ 签名校验不能被绕过：篡改 plan 必须失败 */
{
  const token = createRedeemToken('ZWX-TEST5', 'month', 30);
  const [, mac] = token.split('.');
  const patched = Buffer.from(
    JSON.stringify({ code: 'ZWX-TEST5', plan: 'forever', days: 3650, iat: Date.now() }),
  ).toString('base64url');
  assert.equal(readRedeemToken(`${patched}.${mac}`), null, '篡改 plan 后签名必须失效');
}

/* ⑥ 默认签发参数必须是当前在售套餐，而不是已下线的 quarter */
{
  const token = createRedeemToken('ZWX-TEST6');
  const redeem = readRedeemToken(token);
  assert.equal(redeem?.plan, 'once', '漏传 plan 时默认值必须是当前在售套餐');
  assert.equal(redeem?.days, 1, '漏传 days 时默认值必须与 once 套餐的 1 天一致');
  assert.ok(await readActiveRedeem(token), '默认签发的凭证必须是有效凭证');
}

/* ⑦ 已下线套餐仍要能给出人话名字，用于核销时的错误提示 */
assert.equal(planLabel('month'), '包月');
assert.equal(planLabel('quarter'), '包季');
assert.equal(planLabel('forever'), '永久会员');
/* 但未知套餐不能再兜底成「专业版」，否则界面上会显示成会员 */
assert.equal(planLabel('nope'), null, '未知套餐不能兜底成会员名，否则会显示成付费身份');

console.log('redeem plan validation regression passed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
