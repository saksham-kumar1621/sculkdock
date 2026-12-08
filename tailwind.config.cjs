/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        obsidian: {
          950: '#070a0e',
          900: '#0c1015',
          850: '#121820',
          800: '#17202b',
          750: '#1d2736',
          700: '#263342',
          600: '#334155',
          500: '#475569',
        },
        vault: {
          void: '#070a0e',
          base: '#0c1015',
          secondary: '#121820',
          surface: '#17202b',
          surfaceCard: '#1d2736',
          surfaceLow: '#111721',
          emerald: '#00dc82',
          emeraldBright: '#45f99c',
          cyan: '#22d3ee',
          muted: '#718096',
          silver: '#cbd5e1',
          highlight: '#f8fafc'
        },
        surface: {
          DEFAULT: '#0c1015',
          dim: '#070a0e',
          bright: '#334155',
          lowest: '#05070a',
          low: '#0c1015',
          container: '#121820',
          high: '#17202b',
          highest: '#1d2736',
        },
        primary: {
          DEFAULT: '#00dc82',
          bright: '#45f99c',
          container: '#00dc82',
          fixed: '#59ffa4',
          dark: '#00391d',
          dim: 'rgba(0, 220, 130, 0.12)',
        },
        secondary: {
          DEFAULT: '#4edea3',
          container: '#00a572',
        },
        tertiary: {
          DEFAULT: '#60f5b8',
          container: '#3cd89e',
        },
        outline: {
          DEFAULT: '#334155',
          variant: '#1e293b',
        },
        accent: {
          DEFAULT: '#00dc82',
          bright: '#45f99c',
          hover: '#45f99c',
          emerald: '#10b981',
          emeraldHover: '#059669',
          cyan: '#22d3ee',
          purple: '#818cf8',
          orange: '#f59e0b',
          red: '#f87171',
          dim: 'rgba(0, 220, 130, 0.12)',
          glow: 'rgba(0, 220, 130, 0.15)',
        },
        bg: {
          primary: '#070a0e',
          secondary: '#0c1015',
          elevated: '#121820',
        },
        card: {
          surface: '#121820',
          border: '#1e293b',
          hover: '#17202b',
        },
        text: {
          primary: '#f1f5f9',
          silver: '#cbd5e1',
          muted: '#94a3b8',
        },
      },
      fontFamily: {
        sans: ['"Silkscreen"', 'monospace'],
        mono: ['"VT323"', 'monospace'],
      },
      boxShadow: {
        'glow-sm': '0 0 15px -3px rgba(0, 245, 155, 0.2)',
        'glow-md': '0 0 25px -4px rgba(0, 245, 155, 0.35)',
        'glow-lg': '0 0 35px 0px rgba(0, 245, 155, 0.45)',
        'btn-launch-glow': '0 0 20px rgba(0, 220, 130, 0.28), 0 2px 4px rgba(0, 0, 0, 0.4)',
        'btn-launch-glow-hover': '0 0 28px rgba(0, 220, 130, 0.45), 0 2px 6px rgba(0, 0, 0, 0.5)',
      },
    },
  },
  plugins: [],
};
