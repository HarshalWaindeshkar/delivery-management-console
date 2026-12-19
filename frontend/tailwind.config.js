/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      fontFamily: { sans: ['"Plus Jakarta Sans Variable"', 'system-ui', 'sans-serif'] },
      colors: {
        navy: { 950: '#07101f', 900: '#0b1730', 800: '#12223f', 700: '#1b3159', 600: '#2a4474' },
        brand: { 50: '#effdf9', 100: '#c8f8ee', 500: '#14b8a6', 600: '#0d9488', 700: '#0f766e' },
        canvas: '#f3f5f9',
      },
      boxShadow: { card: '0 1px 2px rgba(11,23,48,.05), 0 1px 3px rgba(11,23,48,.04)' },
    },
  },
  plugins: [],
};
