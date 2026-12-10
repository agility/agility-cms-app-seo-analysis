import { readFileSync, readdirSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

// The app follows the Manager App's look (classic / 2026, light / dark) through CSS variables in globals.css, which
// App SDK 2.6 switches by putting data-mode / data-primary / data-theme on <html> (PROD-3556). These tests keep new
// code on that path: a fixed colour would stay the same in every look.

const root = join(__dirname, "..")
const read = (p: string) => readFileSync(join(root, p), "utf8")
const sources = (dir: string): string[] =>
	readdirSync(join(root, dir)).flatMap((name) => {
		const p = join(dir, name)
		return statSync(join(root, p)).isDirectory() ? sources(p) : /\.tsx$/.test(name) ? [p] : []
	})

const css = read("src/app/globals.css")
const block = (selector: string) => {
	const start = css.indexOf(`${selector} {`)
	return start < 0 ? "" : css.slice(start, css.indexOf("}", start))
}
const varsIn = (text: string) => Array.from(text.matchAll(/--seo-([a-z0-9-]+):/g), (m) => m[1])

describe("dark mode", () => {
	it("uses no fixed colours in the components: no hex, no violet/purple, no white/black backgrounds", () => {
		const offenders = sources("src").flatMap((file) =>
			Array.from(read(file).matchAll(/#[0-9a-fA-F]{3,6}\b|\b(?:bg|text|border)-(?:violet|purple)-\d+|\bbg-(?:white|black)\b/g), (m) => `${file}: ${m[0]}`)
		)
		expect(offenders).toEqual([])
	})

	it("defines every colour variable the Tailwind config reads, for light and for dark", () => {
		const config = read("tailwind.config.js")
		const used = Array.from(config.matchAll(/v\("([a-z0-9-]+)"\)/g), (m) => m[1]).concat(
			[50, 100, 200, 300, 400, 500, 600, 700, 900].map((n) => `gray-${n}`)
		)
		const light = varsIn(block(":root"))
		const dark = varsIn(block('[data-mode="dark"]'))
		expect(used.filter((name) => !light.includes(name))).toEqual([])
		expect(used.filter((name) => !dark.includes(name))).toEqual([])
	})

	it("gives the 2026 blue every accent role, light and dark", () => {
		const accents = varsIn(block(":root")).filter((name) => name.startsWith("accent"))
		expect(accents.length).toBeGreaterThan(0)
		expect(varsIn(block('[data-primary="blue"]')).sort()).toEqual([...accents].sort())
		expect(varsIn(block('[data-mode="dark"][data-primary="blue"]')).sort()).toEqual([...accents].sort())
	})

	it("ties Tailwind's dark: variant to the Manager App's mode and paints the page from the surface colour", () => {
		expect(read("tailwind.config.js")).toMatch(/darkMode: \["selector", '\[data-mode="dark"\]'\]/)
		expect(css).toMatch(/background: rgb\(var\(--seo-surface\)\)/)
	})

	it("uses App SDK 2.6.0 or later, which applies the theme", () => {
		const version = JSON.parse(read("package.json")).dependencies["@agility/app-sdk"].replace(/^[\^~]/, "")
		const [major, minor] = version.split(".").map(Number)
		expect(major > 2 || (major === 2 && minor >= 6)).toBe(true)
	})
})
