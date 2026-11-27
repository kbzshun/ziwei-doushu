'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import BirthForm, { type BirthFormState } from '@/components/BirthForm';
import ChartWorkspace from '@/components/ChartWorkspace';
import RecentCharts from '@/components/RecentCharts';
import ThemeSwitcher from '@/components/ThemeSwitcher';
import { generateChart } from '@/lib/ziwei/algorithm';
import { formToBirthInfo } from '@/lib/ziwei/share';
import {
  clearHistory,
  loadHistory,
  removeChart,
  renameChart,
  saveChart,
  type SavedChart,
} from '@/lib/history';
import type { BirthInfo, ZiweiChart } from '@/lib/ziwei/types';

/**
 * 排盘页：未起盘时是双栏出生信息表单 + 最近命盘，起盘后进入工作台。
 * 支持 ?y=2049&m=3&d=3&h=4&mi=0&g=m 直接预填或起盘。
 * 历史记录存在本机 localStorage，没有账号体系。
 */
export default function ChartPage() {
  const [chart, setChart] = useState<ZiweiChart | null>(null);
  const [history, setHistory] = useState<SavedChart[]>([]);
  const [initialForm, setInitialForm] = useState<Partial<BirthFormState> | undefined>(undefined);
  const [formKey, setFormKey] = useState('default');

  useEffect(() => {
    setHistory(loadHistory());

    const params = new URLSearchParams(window.location.search);
    const y = params.get('y');
    const m = params.get('m');
    const d = params.get('d');
    if (y && m && d) {
      const h = params.get('h') ?? '8';
      const mi = params.get('mi') ?? '0';
      const gRaw = params.get('g');
      const gender: 'male' | 'female' = gRaw === 'f' || gRaw === 'female' ? 'female' : 'male';
      const prefill: BirthFormState = {
        name: params.get('name') ?? '',
        year: y,
        month: m,
        day: d,
        clockHour: h,
        clockMinute: mi,
        unknownTime: params.get('unknown') === '1',
        province: '',
        city: '',
        longitude: 120,
        gender,
      };
      setInitialForm(prefill);
      setFormKey(`${y}-${m}-${d}-${h}-${mi}-${gender}`);

      const yn = parseInt(y, 10);
      const mn = parseInt(m, 10);
      const dn = parseInt(d, 10);
      if (yn >= 1900 && yn <= 2050 && mn >= 1 && mn <= 12 && dn >= 1 && dn <= 31) {
        try {
          const info = formToBirthInfo(prefill);
          setChart(generateChart(info));
        } catch {
          /* 参数异常时退回表单页 */
        }
      }
    }
  }, []);

  const handleSubmit = (info: BirthInfo) => {
    const generated = generateChart(info);
    saveChart(info, generated);
    setHistory(loadHistory());
    setChart(generated);
  };

  if (!chart) {
    return (
      <StartScreen
        key={formKey}
        initialData={initialForm}
        onSubmit={handleSubmit}
        history={history}
        onLoad={item => setChart(item.chart)}
        onRename={(id, name) => setHistory(renameChart(id, name))}
        onDelete={id => setHistory(removeChart(id))}
        onClear={() => setHistory(clearHistory())}
      />
    );
  }

  return (
    <ChartWorkspace
      chart={chart}
      history={history}
      onSelectChart={item => setChart(item.chart)}
      onReset={() => setChart(null)}
    />
  );
}

/* ─── 未起盘：双栏输入页 ─────────────────────────────────── */

function StartScreen({
  initialData, onSubmit, history, onLoad, onRename, onDelete, onClear,
}: {
  initialData?: Partial<BirthFormState>;
  onSubmit: (info: BirthInfo) => void;
  history: SavedChart[];
  onLoad: (item: SavedChart) => void;
  onRename: (id: string, name: string) => void;
  onDelete: (id: string) => void;
  onClear: () => void;
}) {
  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg-0)' }}>
      {/* 极简顶栏：导航 + 主题切换 */}
      <header className="glass-nav sticky top-0 z-40">
        <div className="container-page flex h-14 items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/"
              className="btn-glass !py-1.5 !px-3"
              style={{ textDecoration: 'none' }}
            >
              ← 首页
            </Link>
            <Link
              href="/heming"
              className="btn-glass !py-1.5 !px-3"
              style={{ textDecoration: 'none' }}
            >
              双人合盘
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <Link
              href="/pricing"
              className="btn-accent !py-1.5 !px-3 !text-[13px]"
              style={{ textDecoration: 'none' }}
            >
              ✦ 解锁专业版
            </Link>
            <div className="overflow-x-auto">
              <ThemeSwitcher compact />
            </div>
          </div>
        </div>
      </header>

      <main className="container-page flex flex-1 items-center py-10 lg:py-14">
        <div className="grid w-full grid-cols-1 lg:grid-cols-[minmax(0,1fr)_500px] gap-10 lg:gap-14 items-start">
          {/* 左栏：标题说明 + 特点 + 最近命盘 */}
          <div className="lg:pt-4">
            <div className="eyebrow mb-3 tracking-[0.28em]">01 / ZI WEI ENGINE</div>
            <h1
              className="font-extrabold leading-[1.12] tracking-tight mb-4"
              style={{ fontSize: 'clamp(34px, 4.5vw, 54px)', color: 'var(--tx-0)' }}
            >
              起紫微命盘
            </h1>
            <p
              className="max-w-lg text-[15.5px] leading-[1.75] mb-6"
              style={{ color: 'var(--tx-1)' }}
            >
              输入出生年月日时与出生地点，本地即时完成真太阳时校正与安星排盘，进入工作台查看三方四正、大限流年与 AI 深度解读。
            </p>

            <div className="mb-7 h-px w-24" style={{ background: 'var(--bdr-heavy)' }} />

            <div className="space-y-3 max-w-md">
              {[
                { title: '本地计算 · 隐私不上传', desc: '排盘与历史记录均保留在当前浏览器，无需登录即可使用。' },
                { title: '真太阳时 & 晚子时修正', desc: '支持全国城市经度真太阳时换算，23:00–23:59 自动按次日子时起盘。' },
                { title: '七档运限与格局识别', desc: '支持本命、大限、流年、流月、流日、流时叠加及古籍格局检测。' },
              ].map(item => (
                <div key={item.title} className="flex items-start gap-3">
                  <span
                    className="mt-1.5 h-2 w-2 flex-shrink-0 rounded-full"
                    style={{ background: 'var(--ac)' }}
                  />
                  <div>
                    <div className="text-[14px] font-semibold" style={{ color: 'var(--tx-0)' }}>
                      {item.title}
                    </div>
                    <div className="text-[13px] leading-relaxed" style={{ color: 'var(--tx-2)' }}>
                      {item.desc}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-7 max-w-lg">
              <RecentCharts
                items={history}
                onLoad={onLoad}
                onRename={onRename}
                onDelete={onDelete}
                onClear={onClear}
              />
            </div>
          </div>

          {/* 右栏：生辰输入卡片 */}
          <div className="w-full">
            <div className="card-glass p-6 sm:p-8">
              <BirthForm onSubmit={onSubmit} initialData={initialData} />
            </div>
            <p className="mt-4 text-center text-[12.5px]" style={{ color: 'var(--tx-2)' }}>
              排盘在本地完成 · 生成 AI 解读才需要模型 · 出生信息仅用于本次排盘
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
