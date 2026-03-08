/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        'fw-red': '#CC0000',
        'fw-red-dark': '#990000',
        'fw-red-light': '#FF3333',
        'fw-gray': '#2D2D2D',
        'fw-gray-light': '#4A4A4A',
        'fw-gray-lighter': '#6B6B6B',
      },
    },
  },
  plugins: [],
};
