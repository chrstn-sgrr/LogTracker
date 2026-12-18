/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        accent: "#a3e635",
        surface: "#18181b",
        inset: "#09090b",
        line: "rgba(255,255,255,0.08)",
      },
    },
  },
  plugins: [],
};
