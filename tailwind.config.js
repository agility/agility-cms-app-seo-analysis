/** A colour from a `--seo-*` CSS variable (an RGB triple), so Tailwind's opacity modifiers still work. */
const v = (name) => `rgb(var(--seo-${name}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
module.exports = {
	content: ["./src/**/*.{js,ts,jsx,tsx}"],
	// `dark:` follows the Manager App's mode, which App SDK 2.6 sets as data-mode on <html>.
	darkMode: ["selector", '[data-mode="dark"]'],
	theme: {
		extend: {
			fontFamily: {
				// The face itself is loaded by @font-face in globals.css - an iframe
				// inherits no fonts from the CMS shell, so naming it here alone
				// renders the fallback. Every fallback is quoted and named
				// explicitly rather than leaning on system-ui, which resolves
				// through fontconfig on Linux and is not reliably proportional.
				sans: [
					"TTInterphasesPro",
					"system-ui",
					"-apple-system",
					'"Segoe UI"',
					"Roboto",
					'"Helvetica Neue"',
					"Arial",
					'"Liberation Sans"',
					'"DejaVu Sans"',
					"sans-serif"
				]
			},
			fontSize: {
				"2xs": ["0.625rem", "0.875rem"],
				xs: ["0.75rem", "1rem"],
				sm: ["0.875rem", "1.25rem"]
			},
			colors: {
				// Every colour reads a CSS variable set in globals.css, so the app follows the Manager App's look
				// (classic purple, 2026 blue, light or dark) from the attributes App SDK 2.6 puts on <html>.
				// The light values are the Manager App's own (agility-cms-manager-app-react/tailwind.config.cjs).
				surface: v("surface"),
				gray: Object.fromEntries([50, 100, 200, 300, 400, 500, 600, 700, 900].map((n) => [n, v(`gray-${n}`)])),
				// The accent, by role: one shade can't be both a dark-mode button fill and a dark-mode link.
				accent: {
					DEFAULT: v("accent"), // button fill (white text on it)
					hover: v("accent-hover"),
					disabled: v("accent-disabled"),
					text: v("accent-text"), // links and the active tab's underline
					focus: v("accent-focus"), // the focused input's border
					link: v("accent-link") // the smaller "Learn more" links
				},
				// The Google result preview uses Google's own colours, light or dark.
				snippet: { site: v("snippet-site"), url: v("snippet-url"), title: v("snippet-title"), text: v("snippet-text") },
				red: { 50: v("red-50"), 500: "#EF4444", 600: "#DC2626", 700: v("red-700"), 800: v("red-800") },
				orange: { 50: "#FFF7ED", 500: "#F97316", 600: "#EA580C", 700: v("orange-700") },
				green: { 50: "#ECFDF5", 500: "#10B981", 600: v("green-600"), 700: "#047857" }
			},
			letterSpacing: {
				label: "-0.28px",
				body: "-0.24px",
				tiny: "-0.2px"
			},
			keyframes: {
				pulseSoft: {
					"0%, 100%": { opacity: "1" },
					"50%": { opacity: "0.45" }
				}
			},
			animation: {
				pulseSoft: "pulseSoft 1.6s ease-in-out infinite"
			}
		}
	},
	plugins: []
}
