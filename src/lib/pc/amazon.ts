import type { BasePart } from "./types";

export type AmazonLinkPart = Pick<BasePart, "name" | "brand" | "asin">;

export function hasAmazonListing(part: AmazonLinkPart): boolean {
  return /^[A-Z0-9]{10}$/i.test(part.asin?.trim() ?? "");
}

/** Direct product page when an ASIN is known; otherwise an exact-name Amazon search. */
export function amazonPartUrl(part: AmazonLinkPart): string {
  const asin = part.asin?.trim().toUpperCase();
  if (asin && /^[A-Z0-9]{10}$/.test(asin)) {
    return `https://www.amazon.com/dp/${asin}`;
  }
  const query = [part.brand, part.name].filter(Boolean).join(" ").trim();
  return `https://www.amazon.com/s?k=${encodeURIComponent(query)}`;
}
