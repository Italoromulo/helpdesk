import { useEffect, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { applyTheme, getInitialTheme } from '../../utils/theme.js';

export function ThemeSwitcher() {
  const [theme, setTheme] = useState(() => getInitialTheme());

  useEffect(() => {
    const sync = () => setTheme(getInitialTheme());
    window.addEventListener('supportdesk:theme_changed', sync);
    return () => window.removeEventListener('supportdesk:theme_changed', sync);
  }, []);

  const toggle = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    applyTheme(next);
    window.dispatchEvent(new CustomEvent('supportdesk:theme_changed'));
  };

  return (
    <button
      type="button"
      onClick={toggle}
      title={theme === 'dark' ? 'Alternar para modo claro' : 'Alternar para modo noturno'}
      aria-label={theme === 'dark' ? 'Alternar para modo claro' : 'Alternar para modo noturno'}
      className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#E2E4DF] bg-[#F4F5F2] text-[#57606A] transition-colors hover:border-[#C7CBC4] hover:text-[#11161A]"
    >
      {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  );
}
