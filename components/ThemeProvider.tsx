'use client';
import { createContext, useContext, useEffect, useState } from 'react';

export type Theme = 'dark' | 'light';
export type ColorTheme = 'indigo' | 'warm' | 'teal' | 'night';

export const COLOR_THEMES: {
  id: ColorTheme;
  label: string;
  mode: Theme;
  swatch: string;
}[] = [
  { id: 'indigo', label: '素雅白', mode: 'light', swatch: '#4338CA' },
  { id: 'warm',   label: '暖玉纸', mode: 'light', swatch: '#B45309' },
  { id: 'teal',   label: '清青黛', mode: 'light', swatch: '#0F766E' },
  { id: 'night',  label: '玄夜暗', mode: 'dark',  swatch: '#1E293B' },
];

const ThemeContext = createContext<{
  theme: Theme;
  toggle: () => void;
  colorTheme: ColorTheme;
  setColorTheme: (palette: ColorTheme) => void;
}>({
  theme: 'light',
  toggle: () => {},
  colorTheme: 'indigo',
  setColorTheme: () => {},
});

function isColorTheme(v: string | null): v is ColorTheme {
  return v === 'indigo' || v === 'warm' || v === 'teal' || v === 'night';
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  // 初始值必须与服务端一致；真实主题在挂载后的 effect 中从 localStorage 恢复，
  // 否则会造成 hydration mismatch。
  const [theme, setTheme] = useState<Theme>('light');
  const [colorTheme, setColorThemeState] = useState<ColorTheme>('indigo');
  const [lastLight, setLastLight] = useState<ColorTheme>('indigo');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    const savedPalette = localStorage.getItem('ziwei-palette');
    const savedTheme = localStorage.getItem('ziwei-theme') as Theme | null;
    if (isColorTheme(savedPalette)) {
      setColorThemeState(savedPalette);
      const opt = COLOR_THEMES.find(c => c.id === savedPalette);
      setTheme(opt?.mode ?? 'light');
      if (opt?.mode === 'light') setLastLight(savedPalette);
    } else if (savedTheme === 'dark') {
      setTheme('dark');
      setColorThemeState('night');
    } else {
      setTheme('light');
      setColorThemeState('indigo');
    }
  }, []);

  useEffect(() => {
    if (!mounted) return;
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    root.setAttribute('data-palette', colorTheme);
    localStorage.setItem('ziwei-theme', theme);
    localStorage.setItem('ziwei-palette', colorTheme);
  }, [theme, colorTheme, mounted]);

  const setColorTheme = (palette: ColorTheme) => {
    const root = document.documentElement;
    root.classList.add('theme-transitioning');
    const opt = COLOR_THEMES.find(c => c.id === palette);
    const nextTheme: Theme = opt?.mode ?? 'light';
    setColorThemeState(palette);
    setTheme(nextTheme);
    if (nextTheme === 'light') setLastLight(palette);
    setTimeout(() => root.classList.remove('theme-transitioning'), 420);
  };

  const toggle = () => {
    const nextPalette: ColorTheme = theme === 'dark' ? lastLight : 'night';
    setColorTheme(nextPalette);
  };

  return (
    <ThemeContext.Provider value={{ theme, toggle, colorTheme, setColorTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);
