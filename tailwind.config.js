/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class',
  content: [
    './app/**/*.{js,jsx,ts,tsx}',
    './src/**/*.{js,jsx,ts,tsx}',
  ],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      colors: {
        border: '#E4E4E7',
        input: '#E4E4E7',
        ring: '#18181B',
        background: '#FAFAFA',
        canvas: '#F8FAFC',
        foreground: '#09090B',
        primary: {
          DEFAULT: '#18181B',
          foreground: '#FAFAFA',
        },
        secondary: {
          DEFAULT: '#F4F4F5',
          foreground: '#18181B',
        },
        muted: {
          DEFAULT: '#F4F4F5',
          foreground: '#71717A',
        },
        accent: {
          DEFAULT: '#F4F4F5',
          foreground: '#18181B',
        },
        card: {
          DEFAULT: '#FFFFFF',
          foreground: '#09090B',
        },
        popover: {
          DEFAULT: '#FFFFFF',
          foreground: '#09090B',
        },
        destructive: {
          DEFAULT: '#E11D48',
          foreground: '#FAFAFA',
          soft: '#FFF1F2',
          text: '#BE123C',
        },
        success: {
          DEFAULT: '#059669',
          foreground: '#FAFAFA',
          soft: '#ECFDF5',
          text: '#047857',
        },
        warning: {
          DEFAULT: '#D97706',
          foreground: '#FAFAFA',
          soft: '#FFFBEB',
          text: '#B45309',
        },
        info: {
          DEFAULT: '#2563EB',
          foreground: '#FAFAFA',
          soft: '#EFF6FF',
          text: '#1D4ED8',
        },
        dark: {
          background: '#09090B',
          surface: '#111114',
          card: '#18181B',
          border: '#27272A',
          foreground: '#FAFAFA',
          muted: '#A1A1AA',
        },
      },
      borderRadius: {
        lg: '10px',
        md: '8px',
        sm: '6px',
      },
    },
  },
  plugins: [],
};
