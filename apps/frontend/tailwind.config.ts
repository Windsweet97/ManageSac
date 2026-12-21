import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#185FA5',
          light: '#E6F1FB',
          dark: '#0F3D6E',
        },
        success: {
          DEFAULT: '#3B6D11',
          light: '#EAF3DE',
        },
        danger: {
          DEFAULT: '#A32D2D',
          light: '#FCEBEB',
        },
        warning: {
          DEFAULT: '#854F0B',
          light: '#FAEEDA',
        },
        info: {
          DEFAULT: '#185FA5',
          light: '#E6F1FB',
        },
        locked: {
          DEFAULT: '#534AB7',
          light: '#EEEDFE',
        },
      },
      fontSize: {
        'label-sm': ['11px', { lineHeight: '16px', fontWeight: '600' }],
      },
    },
  },
  plugins: [],
};

export default config;
