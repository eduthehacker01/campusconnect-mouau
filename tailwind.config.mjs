/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
    "./lib/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-jakarta)", '"Plus Jakarta Sans"', "Inter", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      colors: {
        brand: {
          50: "#eefbf0",
          100: "#d6f5d8",
          200: "#b0ebb4",
          300: "#7dd983",
          400: "#47bd4e",
          500: "#24b829",
          600: "#1D9D21",
          700: "#177e1a",
          800: "#136316",
          900: "#0e4b10",
          950: "#072909",
        },
        forest: {
          700: "#1b301d",
          800: "#122114",
          900: "#0b140c",
          950: "#060c07",
        },
        gold: {
          300: "#fcd34d",
          400: "#fbbf24",
          500: "#f59e0b",
        },
      },
    },
  },
  plugins: [],
};
