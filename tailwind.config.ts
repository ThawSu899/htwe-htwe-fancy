import type { Config } from 'tailwindcss'

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        myanmar: [
          'var(--font-noto-sans-myanmar)',
          '"Noto Sans Myanmar"',
          'Pyidaungsu',
          'Padauk',
          'sans-serif',
        ],
      },
      colors: {
        gold: {
          50: '#fffbf0',
          100: '#fef5c7',
          200: '#fde68a',
          300: '#fcd34d',
          400: '#fbbf24',
          500: '#f59e0b',
          600: '#d97706',
          700: '#b45309',
          800: '#92400e',
          900: '#78350f',
        },
      },
    },
  },
  plugins: [],
}
export default config
