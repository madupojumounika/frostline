export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          950: '#060E1A',
          900: '#081221',
          800: '#0D1C33',
          700: '#142947',
        },
        arctic: {
          50: '#F0F7FF',
          100: '#E0EFFD',
          200: '#BAE0FB',
          500: '#0EA5E9',
          600: '#0284C7',
          700: '#1E6091',
        },
        glacier: {
          50: '#F8FAFC',
          100: '#F1F5F9',
          200: '#E2E8F0',
          300: '#CBD5E1',
          500: '#64748B',
          700: '#334155',
          900: '#0F172A',
        },
        urgent: {
          50: '#FFF7ED',
          100: '#FFEDD5',
          500: '#F97316',
          600: '#EA580C',
          700: '#C2410C',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        subtle: '0 1px 2px 0 rgba(8, 18, 33, 0.05)',
        card: '0 4px 16px -2px rgba(8, 18, 33, 0.06), 0 1px 3px 0 rgba(8, 18, 33, 0.04)',
        elevated: '0 14px 36px -8px rgba(8, 18, 33, 0.14)',
      },
    },
  },
  plugins: [],
};
