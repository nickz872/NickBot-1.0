import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./app/**/*.{js,ts,jsx,tsx,mdx}", "./components/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        "nb-canvas": "var(--nb-bg-canvas)",
        "nb-surface": "var(--nb-bg-surface)",
        "nb-glass": "var(--nb-bg-glass)",
        "nb-border": "var(--nb-border)",
        "nb-primary": "var(--nb-text-primary)",
        "nb-muted": "var(--nb-text-muted)",
      },
      fontFamily: {
        sans: ["Space Grotesk", "Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
      backgroundImage: {
        "nb-metallic": "var(--nb-metallic-gradient)",
      },
      backdropBlur: { nb: "12px" },
    },
  },
  plugins: [],
};

export default config;
