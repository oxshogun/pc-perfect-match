import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { amazonPartUrl, getAmazonListingPrice, hasAmazonListing } from "./amazon";
import { formatUsd } from "./money";

describe("Amazon part links", () => {
  it("uses the official product page for a saved 10-character ASIN", () => {
    const part = { name: "H5 Flow", brand: "NZXT", asin: "b0c123ab45" };
    assert.equal(hasAmazonListing(part), true);
    assert.equal(amazonPartUrl(part), "https://www.amazon.com/dp/B0C123AB45");
  });

  it("searches Amazon by brand and full part name when no ASIN is saved", () => {
    const part = { name: "H5 Flow (2024)", brand: "NZXT" };
    assert.equal(hasAmazonListing(part), false);
    assert.equal(
      amazonPartUrl(part),
      "https://www.amazon.com/s?k=NZXT%20H5%20Flow%20(2024)",
    );
  });

  it("uses search instead of a product listing for an invalid ASIN", () => {
    const part = { name: "H5 Flow", brand: "NZXT", asin: "not-valid" };
    assert.equal(hasAmazonListing(part), false);
    assert.equal(amazonPartUrl(part), "https://www.amazon.com/s?k=NZXT%20H5%20Flow");
  });
});

describe("Amazon listing prices", () => {
  it("uses the current offer with cents, not the original list price", () => {
    assert.deepEqual(getAmazonListingPrice({
      buybox_winner: { price: { value: 429.99, currency: "USD" }, rrp: { value: 499 } },
      price: { value: 449, currency: "USD" },
    }), { value: 429.99, currency: "USD" });
    assert.equal(formatUsd(429.99), "$429.99");
    assert.equal(formatUsd(429), "$429.00");
  });

  it("accepts a current product price when no buybox offer exists", () => {
    assert.deepEqual(getAmazonListingPrice({ price: { value: 99.95, currency: "USD" } }),
      { value: 99.95, currency: "USD" });
  });

  it("never substitutes the original price for a missing current offer", () => {
    assert.equal(getAmazonListingPrice({ buybox_winner: { rrp: { value: 499 } } }), null);
  });

  it("rejects invalid offer prices", () => {
    for (const value of [-1, NaN, Infinity, "429.99", null]) {
      assert.equal(getAmazonListingPrice({ price: { value } }), null);
    }
  });
});
