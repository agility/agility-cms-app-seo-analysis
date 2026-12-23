import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { getKeyphraseStore, pageKeyphraseKey } from "@/store/keyphraseStore"

import { PUT as saveKeyphrase } from "./keyphrase/route"
import { POST as pageContent } from "./page-content/route"
import { PUT as savePageSeo } from "./page-seo/route"

const target = { token: "x", guid: "abc-u", locale: "en-us", pageID: 7 }
const key = pageKeyphraseKey(target.guid, target.locale, target.pageID)

const routes = [
	["page-content", pageContent, {}],
	["keyphrase", saveKeyphrase, { keyphrase: "changed" }],
	["page-seo", savePageSeo, { metaDescription: "changed" }]
] as const

const request = (body: object) => new Request("http://app.test/", { method: "POST", body: JSON.stringify(body) })

describe("routes that act on an instance", () => {
	const fetchMock = vi.fn()

	beforeEach(async () => {
		fetchMock.mockReset()
		vi.stubGlobal("fetch", fetchMock)
		await getKeyphraseStore().set(key, { keyphrase: "original", updatedAt: "" })
	})
	afterEach(() => vi.unstubAllGlobals())

	it.each(routes)("%s never contacts a host the caller made up", async (_name, handler, extra) => {
		for (const mgmtApiUrl of ["http://127.0.0.1:9101", "https://evil.example", "https://mgmt.aglty.io.evil.example", "https://mgmt.aglty.io@evil.example"]) {
			const response = await handler(request({ ...target, ...extra, mgmtApiUrl }))
			expect(response.status).toBe(400)
		}
		expect(fetchMock).not.toHaveBeenCalled()
		expect((await getKeyphraseStore().get(key))?.keyphrase).toBe("original")
	})

	it.each(routes)("%s refuses a token that does not open the instance", async (_name, handler, extra) => {
		fetchMock.mockResolvedValue(new Response(null, { status: 403 }))
		const response = await handler(request({ ...target, ...extra, mgmtApiUrl: "https://mgmt.aglty.io" }))
		expect(response.status).toBe(403)
		expect(fetchMock).toHaveBeenCalledTimes(1)
		expect((await getKeyphraseStore().get(key))?.keyphrase).toBe("original")
	})

	it("still saves a keyphrase for a real editor", async () => {
		fetchMock.mockImplementation(async (url: string) => Response.json(url.endsWith("/locales") ? [] : { pageID: 7, pageType: "static" }))
		const response = await saveKeyphrase(request({ ...target, keyphrase: "changed", mgmtApiUrl: "https://mgmt.aglty.io" }))
		expect(response.status).toBe(200)
		expect((await getKeyphraseStore().get(key))?.keyphrase).toBe("changed")
	})
})
