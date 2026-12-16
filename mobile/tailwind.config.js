/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,jsx}', './src/**/*.{js,jsx}'],
  presets: [require('nativewind/preset')],
  theme: {
    extend: {
      // The web app's palette, so both apps look like one product.
      colors: {
        navy: '#0B1E33',
        blue: '#2554EB',
        muted: '#51637E',
        wash: '#F5F8FC',
        line: '#EEF2F8',
      },
    },
  },
  plugins: [],
}
