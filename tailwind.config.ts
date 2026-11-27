import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          bg: "#090B10",
          surface: "#121621",
          card: "#171C2B",
          border: "#262E45",
          amber: "#F5B82E",
          amberStrong: "#E09B10",
        },
      },
    },
  },
  plugins: [],
};

export default config;
