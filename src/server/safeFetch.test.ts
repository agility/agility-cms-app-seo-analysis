import { afterEach, describe, expect, it, vi } from "vitest"

import { assertPublicUrl, isPublicAddress, safeFetch, UnsafeUrlError } from "./safeFetch"

afterEach(() => vi.unstubAllGlobals())

describe("isPublicAddress", () => {
	it.each(["8.8.8.8", "172.32.0.1", "2606:4700:4700::1111"])("accepts %s", (address) => {
		expect(isPublicAddress(address)).toBe(true)
	})

	it.each([
		"127.0.0.1", "10.0.0.1", "172.16.0.1", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0",
		"::1", "::", "::ffff:127.0.0.1", "::ffff:7f00:1", "fc00::1", "fe80::1", "64:ff9b::7f00:1", "2002:7f00:1::", "nonsense"
	])("refuses %s", (address) => {
		expect(isPublicAddress(address)).toBe(false)
	})
})

describe("assertPublicUrl", () => {
	it.each(["http://127.0.0.1:9103/", "http://2130706433/", "http://0x7f.1/", "http://[::1]/", "http://[::ffff:127.0.0.1]/", "file:///etc/passwd", "nope"])(
		"refuses %s",
		async (url) => {
			await expect(assertPublicUrl(url)).rejects.toThrow(UnsafeUrlError)
		}
	)

	it("refuses localhost in production", async () => {
		vi.stubEnv("NODE_ENV", "production")
		await expect(assertPublicUrl("http://localhost/")).rejects.toThrow(UnsafeUrlError)
		vi.unstubAllEnvs()
	})
})

describe("safeFetch", () => {
	it("refuses a redirect to a private address without requesting it", async () => {
		const fetchMock = vi.fn(async () => new Response(null, { status: 302, headers: { location: "http://169.254.169.254/" } }))
		vi.stubGlobal("fetch", fetchMock)
		await expect(safeFetch("https://8.8.8.8/")).rejects.toThrow(UnsafeUrlError)
		expect(fetchMock).toHaveBeenCalledTimes(1)
	})

	it("carries the preview cookie across the redirect", async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(new Response(null, { status: 307, headers: { location: "/page", "set-cookie": "draft=1; Path=/" } }))
			.mockResolvedValueOnce(new Response("ok"))
		vi.stubGlobal("fetch", fetchMock)
		const response = await safeFetch("https://8.8.8.8/api/preview", { keepCookies: true })
		expect(await response.text()).toBe("ok")
		expect(String(fetchMock.mock.calls[1][0])).toBe("https://8.8.8.8/page")
		expect(fetchMock.mock.calls[1][1].headers.Cookie).toBe("draft=1")
	})

	it("gives up on a redirect loop", async () => {
		vi.stubGlobal("fetch", vi.fn(async () => new Response(null, { status: 302, headers: { location: "/" } })))
		expect((await safeFetch("https://8.8.8.8/")).status).toBe(508)
	})
})
