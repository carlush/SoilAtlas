/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['selector', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        paper: 'var(--bg-paper)',
        card: 'var(--bg-card)',
        recessed: 'var(--bg-recessed)',
        ink: {
          primary: 'var(--ink-primary)',
          secondary: 'var(--ink-secondary)',
          muted: 'var(--ink-muted)',
          onPine: 'var(--ink-on-pine)',
        },
        hairline: 'var(--border-hairline)',
        pine: 'var(--accent-pine)',
        terracotta: 'var(--accent-terracotta)',
        ochre: 'var(--accent-ochre)',
        status: {
          ok: 'var(--status-ok)',
          warn: 'var(--status-warn)',
          danger: 'var(--status-danger)',
        },
      },
      fontFamily: {
        display: ['"Golos Text"', 'system-ui', '-apple-system', 'sans-serif'],
        sans: ['"Golos Text"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      borderRadius: {
        instrument: '6px',
        sheet: '8px',
        badge: '6px',
      },
      boxShadow: {
        none: 'none',
      },
    },
  },
  plugins: [],
};
