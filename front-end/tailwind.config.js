/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        'cv-purple': { 
          50: '#f5e8ff', 
          100: '#eae4ff', 
          400: '#a46bff', 
          500: '#6d4afe' 
        },
        'cv-violet': { 
          300: '#e9d5ff', 
          600: '#7e3af2' 
        },
      },
      fontFamily: {
        sans: [
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          'system-ui',
          'sans-serif'
        ],
      },
      transitionTimingFunction: {
        'out-expo': 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
      boxShadow: {
        'glass': '0 8px 32px rgba(0, 0, 0, 0.08)',
        'glass-sm': '0 2px 8px rgba(0, 0, 0, 0.05)',
        'xs': '0 1px 2px rgba(109,74,254,0.06)',
        'md': '0 2px 6px rgba(109,74,254,0.15)',
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'gradient-flow': 'gradient-flow 8s linear infinite',
        'gradient-flow-slow': 'gradient-flow-slow 12s linear infinite',
      },
      keyframes: {
        'gradient-flow': {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '100% 50%' },
        },
        'gradient-flow-slow': {
          '0%, 100%': { backgroundPosition: '0% 50%' },
          '50%': { backgroundPosition: '50% 50%' },
        },
      },
    },
  },
  plugins: [],
};