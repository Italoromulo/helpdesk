const THEME_KEY = 'supportdesk_theme';
const FONT_SCALE_KEY = 'supportdesk_font_scale';

const FONT_SCALE_PX = {
  normal: '16px',
  large: '17.5px',
  xlarge: '19px',
};

export function getInitialTheme() {
  if (typeof window === 'undefined') return 'light';
  const saved = window.localStorage.getItem(THEME_KEY);
  if (saved === 'dark' || saved === 'light') return saved;
  return 'light';
}

export function applyTheme(theme) {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('dark', theme === 'dark');
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore storage restriction
  }
}

export function getInitialFontScale() {
  if (typeof window === 'undefined') return 'normal';
  const saved = window.localStorage.getItem(FONT_SCALE_KEY);
  if (saved && FONT_SCALE_PX[saved]) return saved;
  return 'normal';
}

export function applyFontScale(scale) {
  if (typeof document === 'undefined') return;
  const resolved = FONT_SCALE_PX[scale] ? scale : 'normal';
  document.documentElement.style.fontSize = FONT_SCALE_PX[resolved];
  try {
    window.localStorage.setItem(FONT_SCALE_KEY, resolved);
  } catch {
    // ignore storage restriction
  }
}
