import { getAmazonListingPrice, matchesAmazonPartName } from "./pc/amazon";
import type { PriceResult } from "./prices.functions";

export async function fetchOne(asin: string, apiKey: string, name?: string): Promise<Omit<PriceResult, "id">> {
  const url = new URL("https://api.rainforestapi.com/request");
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("type", "product");
  url.searchParams.set("amazon_domain", "amazon.com");
  url.searchParams.set("asin", asin);
  try {
    const res = await fetch(url.toString());
    if (!res.ok) return { asin, error: res.status === 401 || res.status === 403
      ? "Amazon price service credentials were rejected. Update the Rainforest API key."
      : "Amazon price service is unavailable. Try again later." };
    const json = (await res.json()) as any;
    if (name && !matchesAmazonPartName(name, json?.product?.title)) {
      return { asin, error: "Product listing does not match the exact part model" };
    }
    const offer = getAmazonListingPrice(json?.product);
    const image = json?.product?.main_image?.link ?? json?.product?.images?.[0]?.link ?? undefined;
    if (!offer) return { asin, error: "No current listing price found", image };
    if (offer.currency !== "USD") return { asin, error: "Listing price is not in USD", image };
    return { asin, price: offer.value, currency: offer.currency, image };
  } catch {
    return { asin, error: "Could not read the Amazon product listing" };
  }
}

/** Finds a product on Amazon by name and returns its ASIN + current price. */
export async function searchOne(term: string, apiKey: string): Promise<Omit<PriceResult, "id">> {
  const url = new URL("https://api.rainforestapi.com/request");
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("type", "search");
  url.searchParams.set("amazon_domain", "amazon.com");
  url.searchParams.set("search_term", term);
  url.searchParams.set("sort_by", "featured");
  try {
    const res = await fetch(url.toString());
    if (!res.ok) return { asin: "", error: res.status === 401 || res.status === 403
      ? "Amazon price service credentials were rejected. Update the Rainforest API key."
      : "Amazon price service is unavailable. Try again later." };
    const json = (await res.json()) as any;
    const results: any[] = Array.isArray(json?.search_results) ? json.search_results : [];
    const hit = results.find(
      (r) => typeof r?.asin === "string" && /^[A-Z0-9]{10}$/i.test(r.asin) && !r?.sponsored
        && matchesAmazonPartName(term, r?.title),
    );
    if (!hit) return { asin: "", error: "No Amazon match" };
    // Search discovers the listing only; its card price is never saved.
    return fetchOne(hit.asin.toUpperCase(), apiKey, term);
  } catch {
    return { asin: "", error: "Could not find the Amazon product listing" };
  }
}

