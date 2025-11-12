/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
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
        'shimmer': 'shimmer 2s infinite',
      },
      keyframes: {
        shimmer: {
          '0%': { transform: 'translateX(-100%)' },
          '100%': { transform: 'translateX(100%)' },
        },
      },
    },
  },
  plugins: [
    function({ addUtilities }) {
      addUtilities({
        '.billing-hover-muted:hover': {
          'background-color': 'rgba(71, 85, 105, 0.5)',
        },
        '.billing-hover-surface:hover': {
          'background-color': 'rgba(51, 65, 85, 0.5)',
        },
        '.billing-hover-text:hover': {
          'color': 'white',
        },
        '[data-theme="light"] .billing-hover-muted:hover': {
          'background-color': '#D5CAC0',
        },
        '[data-theme="light"] .billing-hover-surface:hover': {
          'background-color': '#E8DDD5',
        },
        '[data-theme="light"] .billing-hover-text:hover': {
          'color': 'rgb(30, 41, 59)',
        },
      });
    }
  ],
};