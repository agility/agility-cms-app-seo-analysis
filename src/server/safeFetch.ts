/**
 * Fetching a URL we did not choose.
 *
 * Preview URLs, sitemaps and redirects name hosts this app has no say in. Every
 * hop is checked before it is requested: http(s) only, and every address the
 * host resolves to must be public. Without that, a caller could read pages only
 * our server can reach.
 *
 * The name is resolved here and again by fetch, so a DNS record that changes in
 * between is not covered.
 *
 * SERVER ONLY.
 */

import { lookup } from "node:dns/promises"
import { BlockList, isIP } from "node:net"

export class UnsafeUrlError extends Error {
	constructor(message: string) {
		super(message)
		this.name = "UnsafeUrlError"
	}
}

const PRIVATE_V4 = new BlockList()
for (const [net, prefix] of [
	["0.0.0.0", 8],
	["10.0.0.0", 8],
	["100.64.0.0", 10],
	["127.0.0.0", 8],
	["169.254.0.0", 16],
	["172.16.0.0", 12],
	["192.0.0.0", 24],
	["192.0.2.0", 24],
	["192.168.0.0", 16],
	["198.18.0.0", 15],
	["198.51.100.0", 24],
	["203.0.113.0", 24],
	["224.0.0.0", 4],
	["240.0.0.0", 4]
] as const) {
	PRIVATE_V4.addSubnet(net, prefix, "ipv4")
}

/** Public IPv6 is all inside 2000::/3, so allow that and carve out the exceptions. */
const GLOBAL_V6 = new BlockList()
GLOBAL_V6.addSubnet("2000::", 3, "ipv6")

const SPECIAL_V6 = new BlockList()
SPECIAL_V6.addSubnet("2001::", 23, "ipv6")
SPECIAL_V6.addSubnet("2001:db8::", 32, "ipv6")
SPECIAL_V6.addSubnet("2002::", 16, "ipv6")

export function isPublicAddress(address: string): boolean {
	const version = isIP(address)
	if (version === 4) return !PRIVATE_V4.check(address, "ipv4")
	if (version === 6) return GLOBAL_V6.check(address, "ipv6") && !SPECIAL_V6.check(address, "ipv6")
	return false
}

/** Throws UnsafeUrlError unless the URL is http(s) on a host with only public addresses. */
export async function assertPublicUrl(value: string | URL): Promise<URL> {
	let url: URL
	try {
		url = new URL(value)
	} catch {
		throw new UnsafeUrlError("Invalid URL.")
	}
	if (url.protocol !== "https:" && url.protocol !== "http:") throw new UnsafeUrlError("Only http and https URLs are allowed.")

	// A site running on the developer's own machine.
	if (process.env.NODE_ENV !== "production" && url.hostname === "localhost") return url

	const host = url.hostname.replace(/^\[|\]$/g, "")
	const addresses = isIP(host) ? [host] : (await lookup(host, { all: true })).map(({ address }) => address)
	if (!addresses.length || !addresses.every(isPublicAddress)) throw new UnsafeUrlError("The URL is not on a public host.")
	return url
}

export interface SafeFetchOptions {
	headers?: Record<string, string>
	maxRedirects?: number
	/**
	 * Carry cookies from one hop to the next, as a browser would. Agility
	 * preview routes set a draft-mode cookie and redirect; without it the
	 * followed request silently returns the published page.
	 */
	keepCookies?: boolean
}

/** GET with every hop checked. Too many redirects answers 508. */
export async function safeFetch(
	target: string | URL,
	{ headers = {}, maxRedirects = 5, keepCookies = false }: SafeFetchOptions = {}
): Promise<Response> {
	let current = String(target)
	const jar = new Map<string, string>()

	for (let hop = 0; hop <= maxRedirects; hop++) {
		const url = await assertPublicUrl(current)

		const response = await fetch(url, {
			redirect: "manual",
			cache: "no-store",
			headers: {
				...headers,
				...(keepCookies && jar.size ? { Cookie: Array.from(jar, ([name, value]) => `${name}=${value}`).join("; ") } : {})
			}
		})

		const location = response.headers.get("location")
		if (response.status < 300 || response.status >= 400 || !location) return response

		for (const header of response.headers.getSetCookie()) {
			const pair = header.split(";")[0]
			const separator = pair.indexOf("=")
			if (separator > 0) jar.set(pair.slice(0, separator).trim(), pair.slice(separator + 1).trim())
		}
		await response.body?.cancel()
		current = new URL(location, url).toString()
	}

	return new Response(null, { status: 508 })
}
