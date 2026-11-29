/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: { primary: { DEFAULT: '#4F46E5', 50:'#EEF2FF',100:'#E0E7FF',600:'#4F46E5',700:'#4338CA' } },
      fontFamily: { sans: ['Inter','system-ui','-apple-system','Segoe UI','Roboto','sans-serif'] },
    },
  },
  plugins: [],
}
