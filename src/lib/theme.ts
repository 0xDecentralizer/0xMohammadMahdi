export type ThemeMode = 'dark' | 'light';

const STORAGE_KEY = 'theme';
const DARK_THEME_COLOR = '#09090b';
const LIGHT_THEME_COLOR = '#f5f1e8';

export function getCurrentTheme(): ThemeMode {
  return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
}

function updateMetaThemeColor(mode: ThemeMode): void {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', mode === 'light' ? LIGHT_THEME_COLOR : DARK_THEME_COLOR);
  }
}

export function initThemeToggle(
  buttonId: string,
  onChange?: (mode: ThemeMode) => void
): ThemeMode {
  const btn = document.getElementById(buttonId) as HTMLButtonElement | null;
  let transitionTimer: number | null = null;

  const syncButton = (mode: ThemeMode): void => {
    if (!btn) return;
    const isLight = mode === 'light';
    btn.setAttribute('aria-pressed', String(isLight));
    btn.setAttribute(
      'aria-label',
      isLight ? 'تغییر به تم تیره' : 'تغییر به تم روشن (مناسب مطالعه طولانی)'
    );
    btn.setAttribute(
      'title',
      isLight ? 'تم تیره' : 'تم روشن'
    );
  };

  const applyTheme = (mode: ThemeMode, animate: boolean): void => {
    const root = document.documentElement;
    if (animate) {
      root.classList.add('theme-transitioning');
      if (transitionTimer !== null) window.clearTimeout(transitionTimer);
      transitionTimer = window.setTimeout(() => {
        root.classList.remove('theme-transitioning');
        transitionTimer = null;
      }, 760);
    }

    if (mode === 'light') {
      root.setAttribute('data-theme', 'light');
    } else {
      root.removeAttribute('data-theme');
    }

    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      // ignore storage errors in private mode
    }

    updateMetaThemeColor(mode);
    syncButton(mode);
    onChange?.(mode);
  };

  const initial = getCurrentTheme();
  updateMetaThemeColor(initial);
  syncButton(initial);
  onChange?.(initial);

  btn?.addEventListener('click', () => {
    const next: ThemeMode = getCurrentTheme() === 'light' ? 'dark' : 'light';
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    applyTheme(next, !prefersReduced);
  });

  return initial;
}
