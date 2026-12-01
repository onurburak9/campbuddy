import type { Config } from "tailwindcss";

export default {
  // `dark:` follows the site-wide mode (data-mode on <html>, see ModeContext).
  // `:is()` keeps the specificity the old `dark` class strategy had, so night
  // colors still beat responsive ones like md:bg-white. Pages are moving to the
  // tokens below, which switch by themselves.
  darkMode: ["variant", '&:is([data-mode="night"] *)'],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        forest: {
          50: "#EAF3EC", 100: "#CFE3D5", 200: "#A6CBB1", 300: "#74AC86",
          400: "#4A8C61", 500: "#357A4B", 600: "#2E6F40", 700: "#235732",
          800: "#1B4332", 900: "#13301F",
        },
        campfire: {
          50: "#FBEDE7", 100: "#F6D6C8", 200: "#EBAD93", 300: "#E0855F",
          400: "#D66A40", 500: "#C7522A", 600: "#A84323", 700: "#84341B",
          800: "#5F2613", 900: "#3D180C",
        },
        sand: { 50: "#FAF9F6", 100: "#F0EFED", 200: "#DFDCD9" },
        night: { 700: "#1E2A4A", 800: "#141C36", 900: "#0B1024" },
        // Design tokens (src/index.css), switched by day/night mode. Several
        // are already translucent, so opacity modifiers (bg-surface/50) don't apply.
        ink: "var(--ink)",
        soft: "var(--soft)",
        faint: "var(--faint)",
        sky: "var(--sky)",
        page: "var(--bg)",
        surface: "var(--surface)",
        raised: "var(--raised)",
        line: "var(--line)",
        "line-strong": "var(--line-strong)",
        chip: "var(--chip)",
        chipline: "var(--chipline)",
        "on-bg": "var(--on-bg)",
        "on-fg": "var(--on-fg)",
        accent: "var(--accent)",
        "on-accent": "var(--on-accent)",
        focus: "var(--focus)",
        good: "var(--good)",
        "good-bg": "var(--good-bg)",
        info: "var(--info)",
        "info-bg": "var(--info-bg)",
        warn: "var(--warn)",
        "warn-bg": "var(--warn-bg)",
        "muted-bg": "var(--muted-bg)",
        rail: "var(--rail)",
        "rail-ink": "var(--rail-ink)",
        "rail-on": "var(--rail-on)",
        "rail-mark": "var(--rail-mark)",
        "rail-ink-on": "var(--rail-ink-on)",
        avatar: "var(--avatar)",
        listbg: "var(--listbg)",
        listitem: "var(--listitem)",
      },
      boxShadow: {
        accent: "0 6px 16px var(--accent-glow)",
      },
      fontFamily: {
        display: ['"Bricolage Grotesque"', "ui-sans-serif", "system-ui", "sans-serif"],
        code: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
      },
      keyframes: {
        "fade-up": { "0%": { opacity: "0", transform: "translateY(8px)" }, "100%": { opacity: "1", transform: "none" } },
        sweep: { "0%": { transform: "rotate(0deg)" }, "100%": { transform: "rotate(360deg)" } },
        flicker: { "0%,100%": { transform: "scaleY(1)" }, "50%": { transform: "scaleY(1.08) skewX(-2deg)" } },
        twinkle: { "0%,100%": { opacity: "0.25" }, "50%": { opacity: "1" } },
        "pulse-ring": { "0%": { boxShadow: "0 0 0 0 currentColor" }, "70%,100%": { boxShadow: "0 0 0 6px transparent" } },
      },
      animation: {
        "fade-up": "fade-up 0.4s ease-out both",
        sweep: "sweep 4s linear infinite",
        flicker: "flicker 1.6s ease-in-out infinite",
        twinkle: "twinkle 3s ease-in-out infinite",
        "pulse-ring": "pulse-ring 2s ease-out infinite",
      },
    },
  },
  plugins: [],
} satisfies Config;
