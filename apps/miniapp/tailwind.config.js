/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Vazirmatn', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        obsidian: '#0D0B14',
        plum: '#171324',
        velvet: '#211B33',
        rosepulse: '#FF4D6D',
        champagne: '#F5C451',
        amberlux: '#D99B26',
      },
      boxShadow: {
        rose: '0 10px 35px -10px rgba(255, 77, 109, 0.45)',
        gold: '0 10px 35px -10px rgba(245, 196, 81, 0.45)',
        glass: '0 18px 50px -18px rgba(0, 0, 0, 0.65)',
      },
    },
  },
  plugins: [],
};
