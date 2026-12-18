import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './app/**/*.{ts,tsx}',
    './components/**/*.{ts,tsx}',
    './lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        canvas: '#0B2B22',
        surface: '#0F382C',
        gold: '#E2C275',
        goldHover: '#D4AF37',
        ink: '#F5F2EB',
        muted: '#B8B0A6',
        hairline: 'rgba(255,255,255,0.14)',
        charcoal: '#14110F',
        slateDeep: '#111614',
        amberGlow: '#F97316',
        amberBright: '#FF8A3D',
        amberDeep: '#C2410C',
        amberInk: '#14100C',
        statusTeal: '#5EEAD4',
        statusMint: '#86EFAC',
      },
      fontFamily: {
        display: ['var(--font-display)', 'serif'],
        body: ['var(--font-body)', 'sans-serif'],
        sans: ['var(--font-body)', 'sans-serif'],
        arabic: ['var(--font-arabic)', 'serif'],
      },
    },
  },
  plugins: [],
};

export default config;
