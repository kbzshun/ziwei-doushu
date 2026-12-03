'use client';

import { useState } from 'react';

/**
 * 售后联系二维码（QQ 群）。
 *
 * 群二维码长期有效，换群时直接覆盖 public/support-qq-qr.jpg 即可。
 * 付款页默认展开 —— 那里的用户最容易卡在「付了钱没拿到码」；
 * 其他位置默认折叠，避免首屏为一个低频入口多花一次图片请求。
 */
export default function SupportQr({
  src = '/support-qq-qr.jpg',
  className = '',
  defaultOpen = false,
}: {
  src?: string;
  className?: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className={`rounded-xl p-4 ${className}`} style={{ background: 'var(--ac-bg)', border: '1px solid var(--ac-bdr)' }}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="mb-1 text-[13.5px] font-semibold" style={{ color: 'var(--tx-0)' }}>
            售后与答疑群
          </div>
          <p className="text-[12.5px] leading-5" style={{ color: 'var(--tx-1)' }}>
            付款后长时间没收到兑换码、兑换码提示已失效、换设备后解锁丢了，都可以进群找作者处理。
            群里也会同步兑换码发放与套餐变动通知。
          </p>
        </div>
        <button
          type="button"
          onClick={() => setOpen(v => !v)}
          aria-expanded={open}
          className="btn-glass flex-shrink-0 !px-3 !py-1.5 !text-[12px] whitespace-nowrap"
        >
          {open ? '收起' : '显示二维码'}
        </button>
      </div>

      {open && (
        <div className="mt-4 flex flex-col items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt="售后与答疑群二维码（QQ 群）"
            width={520}
            height={520}
            loading="lazy"
            decoding="async"
            className="w-40 rounded-lg"
            style={{ border: '1px solid var(--bdr)' }}
          />
          <span className="text-center text-[12px] leading-5" style={{ color: 'var(--tx-2)' }}>
            手机 QQ 扫码进群，或保存后从相册识别
          </span>
          <span className="text-center text-[12px] leading-5" style={{ color: 'var(--tx-2)' }}>
            进群请附上付款时间、金额和备注，核对后直接发码，比在页面等更快
          </span>
        </div>
      )}
    </div>
  );
}
