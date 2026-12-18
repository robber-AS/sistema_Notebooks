import { MoonIcon, SunIcon } from './Icons';
import { useTheme } from '../theme/ThemeContext';

export default function ThemeToggle({ compact = false, floating = false }) {
  const { theme, setTheme } = useTheme();
  const cls = 'theme-toggle' + (compact ? ' compact' : '') + (floating ? ' theme-toggle-floating' : '');

  return (
    <div className={cls} role="group" aria-label="Tema da interface">
      <button type="button" aria-pressed={theme === 'dark'} title="Tema escuro" onClick={() => setTheme('dark')}>
        <MoonIcon size={16} />
        <span>Escuro</span>
      </button>
      <button type="button" aria-pressed={theme === 'light'} title="Tema claro" onClick={() => setTheme('light')}>
        <SunIcon size={16} />
        <span>Claro</span>
      </button>
    </div>
  );
}
