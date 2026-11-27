'use client';
import { COLOR_THEMES, useTheme } from './ThemeProvider';

interface ThemeSwitcherProps {
  /** compact 用于工具栏空间有限的场景 */
  compact?: boolean;
}

/**
 * 颜色主题切换器（素雅白 / 暖玉纸 / 清青黛 / 玄夜暗）。
 */
export default function ThemeSwitcher({ compact = false }: ThemeSwitcherProps) {
  const { colorTheme, setColorTheme } = useTheme();

  return (
    <div
      role="group"
      aria-label="界面颜色主题"
      className="inline-flex items-center gap-1 rounded-full p-1"
      style={{
        background: 'var(--bg-1)',
        border: '1px solid var(--bdr-med)',
      }}
    >
      {COLOR_THEMES.map(item => {
        const active = colorTheme === item.id;
        return (
          <button
            key={item.id}
            type="button"
            onClick={() => setColorTheme(item.id)}
            title={`切换到${item.label}主题`}
            aria-pressed={active}
            className="inline-flex items-center gap-1.5 rounded-full transition-all"
            style={{
              padding: compact ? '4px 9px' : '5px 11px',
              fontSize: compact ? '12px' : '12.5px',
              fontWeight: active ? 600 : 500,
              background: active ? 'var(--bg-card)' : 'transparent',
              color: active ? 'var(--tx-0)' : 'var(--tx-2)',
              boxShadow: active ? 'var(--sh-xs)' : 'none',
              border: active ? '1px solid var(--bdr-med)' : '1px solid transparent',
              cursor: 'pointer',
              whiteSpace: 'nowrap',
            }}
          >
            <span
              aria-hidden
              className="inline-block rounded-full flex-shrink-0"
              style={{
                width: compact ? 8 : 9,
                height: compact ? 8 : 9,
                background: item.swatch,
                boxShadow: active ? `0 0 0 2px var(--ac-bg)` : 'none',
              }}
            />
            <span>{item.label}</span>
          </button>
        );
      })}
    </div>
  );
}
