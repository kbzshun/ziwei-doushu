'use client';
import { useState } from 'react';
import Link from 'next/link';

export default function ClaimPage() {
  const [order, setOrder] = useState('');
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [redeemBusy, setRedeemBusy] = useState(false);
  const [redeemMsg, setRedeemMsg] = useState('');

  const submit = async () => {
    if (!order.trim() || busy) return;
    setBusy(true);
    setMsg('');
    setCode('');
    setRedeemMsg('');
    try {
      const res = await fetch('/api/claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order: order.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; code?: string; error?: string };
      if (data.ok && data.code) setCode(data.code);
      else setMsg(data.error ?? '查询失败');
    } catch {
      setMsg('网络异常，请稍后重试');
    } finally {
      setBusy(false);
    }
  };

  const copyCode = () => {
    if (!code) return;
    void navigator.clipboard.writeText(code).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  const activateNow = async () => {
    if (!code || redeemBusy) return;
    setRedeemBusy(true);
    setRedeemMsg('');
    try {
      const res = await fetch('/api/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const data = (await res.json()) as { ok?: boolean; planName?: string; error?: string };
      if (data.ok) {
        setRedeemMsg(`✓ 已开通${data.planName ? `（${data.planName}）` : ''}，正在进入排盘页…`);
        setTimeout(() => { window.location.href = '/chart'; }, 1000);
      } else {
        setRedeemMsg(data.error ?? '激活失败，请复制兑换码后到排盘页手动输入');
      }
    } catch {
      setRedeemMsg('网络异常，请稍后重试');
    } finally {
      setRedeemBusy(false);
    }
  };

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-lg flex-col justify-center px-5 py-14">
      <div className="mb-8 text-center">
        <div className="eyebrow mb-3">CLAIM</div>
        <h1 className="mb-3 text-[26px] font-semibold" style={{ color: 'var(--tx-0)' }}>领取兑换码</h1>
        <p className="text-[12.5px] leading-7" style={{ color: 'var(--tx-2)' }}>
          输入付款时在备注里填写的订单号，即可领取并一键激活专业版。
        </p>
      </div>

      <div className="card-glass mb-4 p-4">
        <div className="mb-2 text-[12px] font-medium" style={{ color: 'var(--tx-1)' }}>充值兑换流程</div>
        <ol className="space-y-1 text-[11.5px] leading-5" style={{ color: 'var(--tx-3)' }}>
          <li>1. 在套餐页或排盘页扫微信收款码付款（¥9.9 单次 / ¥99 永久）；</li>
          <li>2. 付款备注固定格式：「你的微信名-单次」或「你的微信名-永久」（如 张三-单次 / 张三-永久）；</li>
          <li>3. 作者核对收款并绑定后，即可在本页输入备注内容领码；</li>
          <li>4. 点击「一键激活」直接开通，或复制兑换码到排盘页输入解锁。</li>
        </ol>
      </div>

      <div className="card-glass p-6">
        <input
          value={order}
          onChange={e => setOrder(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && submit()}
          placeholder="输入付款备注的订单号，如 张三-永久"
          className="input-base mb-3"
        />
        <button type="button" onClick={submit} disabled={busy} className="btn-accent w-full !py-2.5 !text-[13px]">
          {busy ? '查询中…' : '查询并领取'}
        </button>

        {msg && <p className="mt-3 text-[12px]" style={{ color: 'var(--ji)' }}>{msg}</p>}

        {code && (
          <div className="mt-4 rounded-lg p-4 text-center" style={{ background: 'var(--ac-bg)', border: '1px solid var(--ac-bdr)' }}>
            <div className="text-[11px]" style={{ color: 'var(--tx-3)' }}>你的兑换码</div>
            <div className="my-1.5 font-mono text-[20px] font-semibold tracking-wider" style={{ color: 'var(--ac)' }}>{code}</div>
            <div className="mb-3 flex justify-center gap-2">
              <button type="button" onClick={copyCode} className="btn-glass !py-1 !px-3 !text-[11.5px]">
                {copied ? '已复制 ✓' : '复制兑换码'}
              </button>
              <button type="button" onClick={() => void activateNow()} disabled={redeemBusy} className="btn-accent !py-1 !px-3 !text-[11.5px]">
                {redeemBusy ? '激活中…' : '一键激活当前浏览器 →'}
              </button>
            </div>
            {redeemMsg && (
              <p className="mb-2 text-[12px] font-medium" style={{ color: redeemMsg.startsWith('✓') ? 'var(--ac)' : 'var(--ji)' }}>
                {redeemMsg}
              </p>
            )}
            <div className="text-[11px]" style={{ color: 'var(--tx-3)' }}>
              也可前往 <Link href="/chart" className="underline">排盘页</Link> 手动输入兑换码解锁
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
