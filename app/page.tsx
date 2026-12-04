'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import ThemeSwitcher from '@/components/ThemeSwitcher';

// ─── 十四主星数据 ────────────────────────────────────────────
const STAR_GROUPS = [
  {
    group: '紫微星系',
    stars: ['紫微', '天机', '太阳', '武曲', '天同', '廉贞'],
  },
  {
    group: '天府星系',
    stars: ['天府', '太阴', '贪狼', '巨门', '天相', '天梁', '七杀', '破军'],
  },
];

const STAR_BRIEF: Record<string, { attr: string; brief: string }> = {
  '紫微': { attr: '土 · 帝王星', brief: '天皇贵星，统御众星。坐命者主权威稳重，具备全局统筹与领导气质，喜辅弼相夹。' },
  '天机': { attr: '木 · 智慧星', brief: '益寿星，主智谋与变动。思维敏捷、善于筹谋策划，适合顾问、技术、研发等脑力领域。' },
  '太阳': { attr: '火 · 官禄主', brief: '主声誉与名望。性格光明磊落、慷慨热心，重视公众形象，利公职、管理与传播。' },
  '武曲': { attr: '金 · 财帛主', brief: '主财务与决断。意志坚定、执行力强，讲求实际与效率，适合金融、财务与实业。' },
  '天同': { attr: '水 · 福星',   brief: '福德主星，主温和与人缘。性情随和、注重生活品质，擅长协调沟通，晚运尤佳。' },
  '廉贞': { attr: '火 · 才艺星', brief: '次桃花星，主才艺与规则。才华出众、原则性强，配合天相可成行政印绶之格。' },
  '天府': { attr: '土 · 财库星', brief: '南斗主星，主财库与守成。稳重保守、理财能力强，是命盘中的稳定基石。' },
  '太阴': { attr: '水 · 田宅主', brief: '主财富与阴柔。心思细腻、感知力强，利不动产置业与长期积累，适合设计或财务。' },
  '贪狼': { attr: '木水 · 才艺', brief: '多才多艺、善于社交与资源整合，行动力与欲望俱旺，擅长公关、商业与创意领域。' },
  '巨门': { attr: '水 · 口才星', brief: '主思辨与表达。观察细致、口才出众，适合法律、教育、媒体与咨询等以言立身之业。' },
  '天相': { attr: '水 · 印星',   brief: '主辅佐与契约。做事有条理、重礼守法、善于居中协调，适合管理、法务与幕僚岗位。' },
  '天梁': { attr: '土 · 荫星',   brief: '主正直与庇荫。老成稳重、富有同理心与贵人缘，适合医疗、教育、公益与督导角色。' },
  '七杀': { attr: '金火 · 将星', brief: '主果决与开创。行动力强、勇于迎难而上，适合创业攻坚、竞争性行业与独立带队。' },
  '破军': { attr: '水 · 开拓星', brief: '主突破与革新。不惧变化、魄力十足，擅长破旧立新，适合开拓型事业与变革管理。' },
};

const SIHUA_BRIEF: Record<string, { attr: string; badgeClass: string; brief: string }> = {
  '化禄': { attr: '吉化 · 增益', badgeClass: 'badge-lu',   brief: '主福气、财源与顺遂。所在宫位资源丰富、行动力强，是命盘中最具推动力的吉化。' },
  '化权': { attr: '吉化 · 权威', badgeClass: 'badge-quan', brief: '主掌控、决断与实权。所在宫位主体意识强、敢于担当，喜入命宫与官禄宫。' },
  '化科': { attr: '吉化 · 名誉', badgeClass: 'badge-ke',   brief: '主声誉、文名与贵人。所在宫位条理清晰、逢凶化吉，利学业、考试与口碑积累。' },
  '化忌': { attr: '考验 · 执念', badgeClass: 'badge-ji',   brief: '主专注、牵挂与功课。所在宫位最容易投入心神或遇到阻滞，也是自我修炼的关键点。' },
};

// ─── 核心能力 ────────────────────────────────────────────────
const CAPABILITIES = [
  {
    tag: '01 · 排盘引擎',
    title: '本地即时排盘',
    desc: '按倪海厦《天纪》三合派与《紫微斗数全书》规则排盘，支持 300+ 城市真太阳时校正与晚子时换日，所有计算在浏览器本地完成。',
  },
  {
    tag: '02 · 动态推演',
    title: '大限流年七档叠加',
    desc: '支持本命、大限、流年、流月、流日、流时同盘切换，自动绘制三方四正连线与飞星四化叠加，脉络一目了然。',
  },
  {
    tag: '03 · 格局与解读',
    title: '格局识别 × AI 深度解读',
    desc: '自动检测十余种经典格局与四化入宫，结合六维雷达图与 AI 对话分析性格、事业、财运、感情与健康课题。',
  },
  {
    tag: '04 · 延伸工具',
    title: '双人合盘与古籍原典',
    desc: '支持双人命盘对比分析、十四主星知识库检索与《紫微斗数全书》《全集》《骨髓赋》原典阅读，支持导出 PDF 存档。',
  },
];

// ─── 倪海厦核心理念 ──────────────────────────────────────────
const NI_TEACHINGS = [
  {
    title: '命宫为本，三方为用',
    body: '看命必先看命宫。命宫主星决定一个人的底色与基本格局，三方（财帛、官禄、迁移）决定施展舞台，四宫联动才是完整图景。',
  },
  {
    title: '对宫借星，不可忽视',
    body: '任何宫位若为空宫，需借对宫星曜参断；命宫与迁移宫互相映照，内外互动往往决定机遇呈现的方式。',
  },
  {
    title: '四化是盘面的枢纽',
    body: '星曜决定静态特质，四化（禄、权、科、忌）揭示能量的流向与重心变化。结合生年四化与运限四化，方能看清动态走势。',
  },
  {
    title: '大限十年，流年应事',
    body: '十二大限每十年一移，决定阶段性重心与际遇；流年、流月、流日逐层细化，帮助人在合适的时间做合适的选择。',
  },
];

export default function HomePage() {
  const router = useRouter();
  const [selectedStar, setSelectedStar] = useState<string>('紫微');
  const selInfo = STAR_BRIEF[selectedStar] ?? SIHUA_BRIEF[selectedStar];

  return (
    <div className="min-h-screen flex flex-col" style={{ background: 'var(--bg-0)', color: 'var(--tx-1)' }}>
      {/* ── 顶部导航 ── */}
      <header className="glass-nav sticky top-0 z-50">
        <div className="container-page flex h-16 items-center justify-between gap-3">
          <div className="flex items-center gap-6">
            <Link
              href="/"
              className="text-[16px] font-bold tracking-[0.18em]"
              style={{ color: 'var(--tx-0)', textDecoration: 'none' }}
            >
              紫微<span style={{ color: 'var(--ac)' }}>命盘</span>
            </Link>
            <nav className="hidden md:flex items-center gap-1">
              {[
                { href: '/chart', label: '排盘' },
                { href: '/heming', label: '合盘' },
                { href: '/knowledge', label: '星曜百科' },
                { href: '/library', label: '古籍库' },
              ].map(item => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="rounded-lg px-3 py-1.5 text-[14px] font-medium transition-colors hover:bg-[var(--bg-1)]"
                  style={{ color: 'var(--tx-1)', textDecoration: 'none' }}
                >
                  {item.label}
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="hidden sm:block">
              <ThemeSwitcher compact />
            </div>
            <button
              type="button"
              onClick={() => router.push('/heming')}
              className="btn-glass md:hidden !py-1.5 !px-3"
            >
              合盘
            </button>
            <button
              type="button"
              onClick={() => router.push('/chart')}
              className="btn-accent !py-2 !px-4 !text-[13.5px]"
            >
              立即排盘
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* ══ HERO：左介绍 + 右主星交互卡 ══════════════════════ */}
        <section className="container-page py-12 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] gap-10 lg:gap-14 items-center">
            {/* 左侧：清晰定位与直接入口 */}
            <div>
              <div className="inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[12.5px] font-semibold mb-5"
                style={{ background: 'var(--ac-bg)', color: 'var(--ac)', border: '1px solid var(--ac-bdr)' }}>
                <span>ZI WEI DOU SHU</span>
                <span>·</span>
                <span>倪海厦三合派体系</span>
              </div>

              <h1
                className="font-extrabold leading-[1.15] tracking-tight mb-5"
                style={{ fontSize: 'clamp(36px, 5vw, 56px)', color: 'var(--tx-0)' }}
              >
                让紫微斗数命盘
                <br />
                <span style={{ color: 'var(--ac)' }}>清晰可读、逻辑可循</span>
              </h1>

              <p className="text-[16px] leading-[1.8] mb-7 max-w-xl" style={{ color: 'var(--tx-1)' }}>
                输入公历出生时间与地点，本地即时生成十二宫完整命盘，自动完成真太阳时校正与三方四正连线；支持大限流年七档叠加、经典格局判定与 AI 深度解盘。
              </p>

              <div className="flex flex-wrap items-center gap-3 mb-8">
                <button
                  type="button"
                  onClick={() => router.push('/chart')}
                  className="btn-accent !px-7 !py-3 !text-[15px]"
                >
                  立即排盘 →
                </button>
                <button
                  type="button"
                  onClick={() => router.push('/heming')}
                  className="btn-ghost !px-6 !py-3 !text-[15px] !font-medium"
                >
                  双人合盘
                </button>
                <Link
                  href="/knowledge"
                  className="btn-glass !px-5 !py-3 !text-[14px]"
                  style={{ textDecoration: 'none' }}
                >
                  星曜百科
                </Link>
              </div>

              {/* 特性清单 */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {[
                  { k: '本地排盘', v: '隐私不上传' },
                  { k: '真太阳时', v: '300+ 城市' },
                  { k: '七档运限', v: '动态叠四化' },
                  { k: '报告导出', v: '一键存 PDF' },
                ].map(item => (
                  <div
                    key={item.k}
                    className="rounded-xl px-3.5 py-2.5"
                    style={{ background: 'var(--bg-card)', border: '1px solid var(--bdr-med)' }}
                  >
                    <div className="text-[13.5px] font-semibold" style={{ color: 'var(--tx-0)' }}>{item.k}</div>
                    <div className="text-[12px] mt-0.5" style={{ color: 'var(--tx-2)' }}>{item.v}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* 右侧：十四主星与四化交互速览卡 */}
            <div className="card-glass p-6 sm:p-7">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <div className="eyebrow">STAR EXPLORER</div>
                  <h2 className="text-[18px] font-bold mt-0.5" style={{ color: 'var(--tx-0)' }}>
                    十四主星与四化飞星
                  </h2>
                </div>
                <span className="chip">点击切换</span>
              </div>

              <div className="space-y-4">
                {STAR_GROUPS.map(g => (
                  <div key={g.group}>
                    <div className="text-[12px] font-semibold mb-2" style={{ color: 'var(--tx-2)' }}>
                      {g.group}
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {g.stars.map(star => {
                        const active = selectedStar === star;
                        return (
                          <button
                            key={star}
                            type="button"
                            onClick={() => setSelectedStar(star)}
                            className="rounded-lg px-3 py-1.5 text-[13.5px] font-medium transition-all"
                            style={{
                              background: active ? 'var(--ac)' : 'var(--bg-1)',
                              color: active ? '#FFFFFF' : 'var(--tx-0)',
                              border: `1px solid ${active ? 'var(--ac)' : 'var(--bdr-med)'}`,
                            }}
                          >
                            {star}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}

                <div>
                  <div className="text-[12px] font-semibold mb-2" style={{ color: 'var(--tx-2)' }}>
                    四化枢纽
                  </div>
                  <div className="grid grid-cols-4 gap-2">
                    {Object.entries(SIHUA_BRIEF).map(([name, info]) => {
                      const active = selectedStar === name;
                      return (
                        <button
                          key={name}
                          type="button"
                          onClick={() => setSelectedStar(name)}
                          className={`rounded-lg py-1.5 text-[13.5px] font-semibold transition-all ${info.badgeClass}`}
                          style={{
                            boxShadow: active ? '0 0 0 2px var(--ac)' : 'none',
                          }}
                        >
                          {name}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 选中星曜/四化详情框 */}
                <AnimatePresence mode="wait">
                  {selInfo && (
                    <motion.div
                      key={selectedStar}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16 }}
                      className="rounded-xl p-4"
                      style={{ background: 'var(--bg-1)', border: '1px solid var(--bdr-med)' }}
                    >
                      <div className="flex items-center gap-2.5 mb-1.5">
                        <span className="text-[16px] font-bold" style={{ color: 'var(--tx-0)' }}>
                          {selectedStar}
                        </span>
                        <span className="chip chip-ac">{selInfo.attr}</span>
                      </div>
                      <p className="text-[13.5px] leading-[1.7]" style={{ color: 'var(--tx-1)' }}>
                        {selInfo.brief}
                      </p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </section>

        {/* ══ 核心功能 4 列卡片 ════════════════════════════════ */}
        <section className="py-14" style={{ background: 'var(--bg-1)', borderTop: '1px solid var(--bdr)', borderBottom: '1px solid var(--bdr)' }}>
          <div className="container-page">
            <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <div className="eyebrow mb-1.5">CORE FEATURES</div>
                <h2 className="text-[26px] font-bold" style={{ color: 'var(--tx-0)' }}>功能概览</h2>
              </div>
              <p className="text-[14px]" style={{ color: 'var(--tx-2)' }}>
                从排盘、推演到合盘与原典检索，一站式覆盖紫微斗数常用场景
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {CAPABILITIES.map(item => (
                <div key={item.title} className="card-glass hover-lift p-5 flex flex-col">
                  <div className="text-[12px] font-semibold mb-2" style={{ color: 'var(--ac)' }}>{item.tag}</div>
                  <h3 className="text-[16px] font-bold mb-2" style={{ color: 'var(--tx-0)' }}>{item.title}</h3>
                  <p className="text-[13.5px] leading-[1.75] flex-1" style={{ color: 'var(--tx-1)' }}>
                    {item.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ══ 天·地·人 理念与倪海厦体系 ════════════════════════ */}
        <section className="container-page py-16">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <div className="eyebrow mb-2">METHODOLOGY</div>
            <h2 className="text-[28px] font-bold mb-3" style={{ color: 'var(--tx-0)' }}>
              天 · 地 · 人 三分命运观
            </h2>
            <p className="text-[14.5px] leading-[1.75]" style={{ color: 'var(--tx-1)' }}>
              紫微斗数看的是先天底色，更重要的是认识自己、结合环境与行动做出更好的人生选择。
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-12">
            {[
              { glyph: '天', label: '先天命盘', pct: '⅓', sub: '命宫 · 星曜 · 四化', desc: '出生时辰决定的先天格局与性格倾向，揭示天赋优势与需留意的课题，是认识自我的起点。' },
              { glyph: '地', label: '环境地理', pct: '⅓', sub: '城市 · 居所 · 方位', desc: '所处地域文化、行业土壤与生活环境构成外部条件，同一命盘在不同环境中会有截然不同的发展空间。' },
              { glyph: '人', label: '人心行动', pct: '⅓', sub: '认知 · 选择 · 修炼', desc: '个人意志、习惯与关键节点的选择才是最主动的变量。知命不是宿命，而是为了更清醒地做人做事。' },
            ].map(item => (
              <div key={item.glyph} className="card-glass p-6 flex flex-col">
                <div className="flex items-center justify-between mb-4">
                  <span className="text-[36px] font-extrabold leading-none" style={{ color: 'var(--ac)' }}>{item.glyph}</span>
                  <span className="chip">{item.pct} 权重</span>
                </div>
                <div className="text-[16px] font-bold mb-0.5" style={{ color: 'var(--tx-0)' }}>{item.label}</div>
                <div className="text-[12px] font-medium mb-3" style={{ color: 'var(--tx-2)' }}>{item.sub}</div>
                <div className="divider mb-3" />
                <p className="text-[14px] leading-[1.75]" style={{ color: 'var(--tx-1)' }}>{item.desc}</p>
              </div>
            ))}
          </div>

          {/* 倪海厦《天纪》四条核心原则 */}
          <div className="card-glass p-6 sm:p-8">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-6">
              <div>
                <div className="eyebrow mb-1">NI HAIXIA · 三合派</div>
                <h3 className="text-[20px] font-bold" style={{ color: 'var(--tx-0)' }}>
                  倪海厦《天纪》排盘与断盘原则
                </h3>
              </div>
              <span className="text-[12.5px]" style={{ color: 'var(--tx-2)' }}>
                依据《天纪》公开讲义与《紫微斗数全书》整理
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {NI_TEACHINGS.map((t, i) => (
                <div
                  key={t.title}
                  className="rounded-xl p-4"
                  style={{ background: 'var(--bg-1)', border: '1px solid var(--bdr)' }}
                >
                  <div className="flex items-center gap-2.5 mb-1.5">
                    <span
                      className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[12px] font-bold"
                      style={{ background: 'var(--ac-bg)', color: 'var(--ac)', border: '1px solid var(--ac-bdr)' }}
                    >
                      {i + 1}
                    </span>
                    <h4 className="text-[15px] font-bold" style={{ color: 'var(--tx-0)' }}>{t.title}</h4>
                  </div>
                  <p className="text-[13.5px] leading-[1.7] pl-8" style={{ color: 'var(--tx-1)' }}>{t.body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ══ 哲学横幅 + 更多工具入口 ══════════════════════════ */}
        <section className="section-dark py-14 px-6">
          <div className="container-page text-center max-w-3xl">
            <div className="text-[12px] tracking-[0.35em] uppercase mb-4" style={{ color: 'var(--tx-inv2)' }}>
              命 · 运 · 观
            </div>
            <p className="text-[22px] sm:text-[28px] font-bold leading-[1.55] mb-4" style={{ color: 'var(--tx-inv)' }}>
              提前窥探命运的意义，不在于预知未来，
              <br className="hidden sm:inline" />
              而在于不断认识自己，最终书写属于自己的人生剧本。
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => router.push('/chart')}
                className="btn-accent !px-7 !py-3 !text-[15px]"
              >
                免费开始排盘
              </button>
              <Link
                href="/knowledge"
                className="rounded-full px-5 py-2.5 text-[14px] font-medium transition-opacity hover:opacity-85"
                style={{ border: '1px solid rgba(255,255,255,0.28)', color: 'var(--tx-inv)', textDecoration: 'none' }}
              >
                星曜知识库 →
              </Link>
              <Link
                href="/library"
                className="rounded-full px-5 py-2.5 text-[14px] font-medium transition-opacity hover:opacity-85"
                style={{ border: '1px solid rgba(255,255,255,0.28)', color: 'var(--tx-inv)', textDecoration: 'none' }}
              >
                古籍原典库 →
              </Link>
            </div>
          </div>
        </section>

        {/* ══ 常见问题 ═════════════════════════════════════════ */}
        <section className="container-page py-14">
          <div className="mx-auto max-w-3xl">
            <div className="text-center mb-8">
              <div className="eyebrow mb-1.5">FAQ</div>
              <h2 className="text-[26px] font-bold" style={{ color: 'var(--tx-0)' }}>常见问题</h2>
            </div>
            <div className="space-y-3">
              {[
                { q: '排盘需要联网或登录吗？', a: '排盘完全在本地浏览器完成，不需要登录或上传出生信息；只有点击生成 AI 深度解读时才需要调用模型接口。' },
                { q: '我的生辰数据会保存在哪里？', a: '命盘与历史分析记录只保存在你当前的浏览器本地存储中，清除浏览器缓存后会一并清除。' },
                { q: '排盘与解读遵循什么体系？', a: '遵循倪海厦《天纪》南派三合派体系，并结合《紫微斗数全书》《全集》《骨髓赋》等古籍原典进行格局判定。' },
                { q: '支持真太阳时和晚子时换日吗？', a: '支持。选择出生城市后会自动按经度校正真太阳时，23:00–23:59 出生也会自动按次日子时规则排盘。' },
              ].map(item => (
                <div key={item.q} className="card-glass p-5">
                  <div className="mb-1.5 flex items-center gap-2.5 text-[15px] font-bold" style={{ color: 'var(--tx-0)' }}>
                    <span
                      className="inline-flex h-5 w-5 items-center justify-center rounded-md text-[12px] font-bold"
                      style={{ background: 'var(--ac-bg)', color: 'var(--ac)' }}
                    >
                      Q
                    </span>
                    {item.q}
                  </div>
                  <p className="pl-7 text-[14px] leading-[1.7]" style={{ color: 'var(--tx-1)' }}>{item.a}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ── */}
      <footer className="py-8 px-6 text-center" style={{ borderTop: '1px solid var(--bdr)', background: 'var(--bg-1)' }}>
        <div className="container-page space-y-2 text-[12.5px]" style={{ color: 'var(--tx-2)' }}>
          <p>
            紫微命盘 · 基于倪海厦三合派体系 · 仅作传统文化研习与自我探索参考，不构成医疗、投资、法律或重大决策建议
          </p>
          {/* 数据来源标注（数据集授权要求，勿删除） */}
          <p>
            排盘样本数据来源：
            <a
              href="https://github.com/Renhuai123/ziwei-doushu/releases/tag/v4.0-13d"
              target="_blank"
              rel="noopener noreferrer"
              className="underline"
              style={{ color: 'var(--tx-1)' }}
            >
              紫微斗数开源解读数据集 v4.0（674,976 张命盘 × 13 维）
            </a>
            {' '}· 作者：王多鱼AI · CC BY 4.0
          </p>
          <p>
            <Link href="/terms" className="underline" style={{ color: 'var(--tx-1)' }}>服务条款</Link>
            {' · '}
            <Link href="/privacy" className="underline" style={{ color: 'var(--tx-1)' }}>隐私政策</Link>
          </p>
        </div>
      </footer>
    </div>
  );
}
