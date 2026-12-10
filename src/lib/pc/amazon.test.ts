import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { amazonPartUrl, getAmazonListingPrice, hasAmazonListing } from "./amazon";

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
