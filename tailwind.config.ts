import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        ink: "#18202A",
        muted: "#5B6571",
        paper: "#F7F4EE",
        line: "#E1DDD4",
        evergreen: "#256D5A",
        amber: "#B7791F",
        brick: "#A54738"
      },
      boxShadow: {
        soft: "0 18px 50px rgba(24, 32, 42, 0.08)"
      }
    }
  },
  plugins: []
};

export default config;
