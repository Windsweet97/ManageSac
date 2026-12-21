import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        canvas: '#F6F6F7',
        surface: '#FFFFFF',
        line: 'rgb(16 16 20 / 8%)',
        ink: '#19191C',
        muted: '#606066',
        primary: { DEFAULT: '#185FA5', light: '#E6F1FB', dark: '#104A82' },
        success: { DEFAULT: '#246445', light: '#EAF6EE' },
        danger: { DEFAULT: '#A32D2D', light: '#FCEEEE' },
        warning: { DEFAULT: '#854F0B', light: '#FFF5E4' },
      },
      boxShadow: {
        surface: '0 1px 3px rgb(0 0 0 / 0.05), 0 0 0 1px rgb(0 0 0 / 0.045)',
        dialog: '0 16px 64px rgb(0 0 0 / 0.14)',
      },
      fontFamily: {
        sans: [
          'Inter',
          'Geist',
          '-apple-system',
          'BlinkMacSystemFont',
          'PingFang SC',
          'MiSans',
          'HarmonyOS Sans SC',
          'Noto Sans SC',
          'Microsoft YaHei',
          'sans-serif',
        ],
      },
      zIndex: { header: '30', sticky: '20', toast: '50' },
    },
  },
  plugins: [],
};

export default config;
