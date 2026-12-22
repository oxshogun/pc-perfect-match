import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fetchOne, searchOne } from "./prices.server";

describe("Amazon price requests", () => {
  it("discovers an ASIN through search but reads its price from that listing", async () => {
    const original = globalThis.fetch;
    const requests: URL[] = [];
    globalThis.fetch = (async (input: string | URL | Request) => {
      const url = new URL(String(input));
      requests.push(url);
      return Response.json(url.searchParams.get("type") === "search"
        ? { search_results: [{ asin: "B0C123AB45", price: { value: 1 } }] }
        : { product: { buybox_winner: { price: { value: 429.99, currency: "USD" } } } });
    }) as typeof fetch;
    try {
      const result = await searchOne("NZXT H5 Flow", "test-key");
      assert.equal(result.asin, "B0C123AB45");
      assert.equal(result.price, 429.99);
      assert.deepEqual(requests.map((url) => url.searchParams.get("type")), ["search", "product"]);
      assert.equal(requests[1]?.searchParams.get("asin"), result.asin);
    } finally {
      globalThis.fetch = original;
    }
  });

  it("returns no price when the linked listing only has an original price", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = (async () => Response.json({ product: { buybox_winner: { rrp: { value: 499 } } } })) as typeof fetch;
    try {
      const result = await fetchOne("B0C123AB45", "test-key");
      assert.equal(result.price, undefined);
      assert.equal(result.asin, "B0C123AB45");
      assert.ok(result.error);
    } finally {
      globalThis.fetch = original;
    }
  });

  it("does not write a different currency as a USD price", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = (async () => Response.json({ product: { price: { value: 99, currency: "EUR" } } })) as typeof fetch;
    try {
      const result = await fetchOne("B0C123AB45", "test-key");
      assert.equal(result.price, undefined);
      assert.ok(result.error);
    } finally {
      globalThis.fetch = original;
    }
  });
});