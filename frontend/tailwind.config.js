import colors from 'tailwindcss/colors';

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        slate: colors.slate,
        brand: {
          50: '#EBF5F2',
          100: '#D1EAE3',
          200: '#A7D7C9',
          500: '#167A66',
          600: '#0F5C4D',
          700: '#0B463B',
          800: '#09372E',
          900: '#062620',
        },
        canvas: '#F6F7F5',
        surface: '#FFFFFF',
        rail: '#EFECE6',
        hairline: '#E4E5E1',
        ink: {
          DEFAULT: '#14171A',
          muted: '#5A626A',
          subtle: '#7C848D',
        },
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          'system-ui',
          '-apple-system',
          'BlinkMacSystemFont',
          'Segoe UI',
          'sans-serif',
        ],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'monospace'],
      },
      boxShadow: {
        xs: '0 1px 2px 0 rgba(20, 23, 26, 0.04)',
        panel: '0 1px 3px 0 rgba(20, 23, 26, 0.05), 0 1px 2px -1px rgba(20, 23, 26, 0.03)',
      },
    },
  },
  plugins: [],
};
