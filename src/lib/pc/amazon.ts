import type { BasePart } from "./types";

export type AmazonLinkPart = Pick<BasePart, "name" | "brand" | "asin">;

export type AmazonListingPrice = {
  value: number;
  currency: string;
};

/** Reads only the current offer price from an Amazon product response. */
export function getAmazonListingPrice(product: unknown): AmazonListingPrice | null {
  if (!product || typeof product !== "object") return null;
  const record = product as {
    buybox_winner?: { price?: { value?: unknown; currency?: unknown } };
    price?: { value?: unknown; currency?: unknown };
  };
  const offer = record.buybox_winner?.price ?? record.price;
  if (typeof offer?.value !== "number" || !Number.isFinite(offer.value) || offer.value < 0) {
    return null;
  }
  return {
    value: offer.value,
    currency: typeof offer.currency === "string" ? offer.currency : "USD",
  };
}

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
