/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'Heebo', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace']
      },
      colors: {
        kiosk: {
          bg: '#0c1017',
          surface: '#141a24',
          card: '#1a2230',
          cardHover: '#212b3d',
          border: '#273247',
          amber: '#f59e0b',
          teal: '#14b8a6'
        }
      }
    }
  },
  plugins: []
};
