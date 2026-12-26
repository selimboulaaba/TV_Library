/** @type {import('tailwindcss').Config} */
// Colours resolve from CSS variables (src/index.css) so the same classes
// serve both the dark and the light theme.
const v = (name) => `rgb(var(--${name}) / <alpha-value>)`

export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        ink: {
          DEFAULT: v("ink"),
          900: v("ink"),
          800: v("ink-800"),
          700: v("ink-700"),
          600: v("ink-600"),
          500: v("ink-500"),
        },
        raised: v("raised"),
        scrim: v("scrim"),
        "on-scrim": v("on-scrim"),
        bone: {
          DEFAULT: v("bone"),
          muted: v("bone-muted"),
          dim: v("bone-dim"),
        },
        veil: v("veil"),
        accent: v("accent-text"),
        ring: v("ring"),
        danger: v("danger"),
        marquee: {
          DEFAULT: v("marquee"),
          hover: v("marquee-hover"),
          ink: v("marquee-ink"),
        },
        status: {
          watching: v("st-watching"),
          towatch: v("st-towatch"),
          waiting: v("st-waiting"),
          completed: v("st-completed"),
          dropped: v("st-dropped"),
        },
      },
      fontFamily: {
        display: ['"League Gothic"', "Impact", "sans-serif"],
        sans: ['"Hanken Grotesk"', "ui-sans-serif", "system-ui", "sans-serif"],
      },
      transitionTimingFunction: {
        out: "cubic-bezier(0.23, 1, 0.32, 1)",
      },
      screens: {
        xs: "420px",
      },
    },
  },
  plugins: [],
};
