import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { fetchOne, searchOne } from "./prices.server";

const inputSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(200),
        asin: z.string().regex(/^[A-Z0-9]{10}$/i, "Invalid ASIN"),
      }),
    )
    .min(1)
    .max(50),
});

export type PriceResult = {
  id: string;
  asin: string;
  price?: number;
  currency?: string;
  image?: string;
  error?: string;
};

/**
 * Admin-only: refreshes prices for the provided catalog parts and
 * writes the results back to the database (parts.data.price, .imageUrl,
 * and parts.price_updated_at).
 */
export const fetchAmazonPrices = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ results: PriceResult[] }> => {
    const { data: adminCheck } = await context.supabase.rpc("is_admin");
    if (!adminCheck) throw new Error("Only the admin can refresh catalog prices.");

    const apiKey = process.env.RAINFOREST_API_KEY;
    if (!apiKey) {
      return {
        results: data.items.map((i) => ({ id: i.id, asin: i.asin, error: "Price service not configured" })),
      };
    }

    const results: PriceResult[] = [];
    for (const item of data.items) {
      const { data: row, error: readError } = await context.supabase
        .from("parts").select("data").eq("id", item.id).maybeSingle();
      if (readError || !row) {
        results.push({ id: item.id, asin: item.asin, error: "Part could not be loaded" });
        continue;
      }
      const currentData = row.data as Record<string, unknown>;
      const name = [currentData.brand, currentData.name].filter(Boolean).join(" ");
      const r = await fetchOne(item.asin, apiKey, name);
      results.push({ id: item.id, ...r });
      if (r.error?.includes("credentials were rejected")) break;

      if (r.price != null) {
        // Merge price + image into the row's data jsonb
        const nextData: Record<string, unknown> = { ...currentData, price: r.price };
        if (r.image) nextData.imageUrl = r.image;
        const { error } = await context.supabase
          .from("parts")
          .update({ data: nextData as any, price_updated_at: new Date().toISOString() })
          .eq("id", item.id);
        if (error) {
          results[results.length - 1] = { id: item.id, asin: r.asin, error: error.message };
          continue;
        }
        await context.supabase.from("price_history").insert({
          part_id: item.id,
          owner_id: context.userId,
          price: r.price,
          currency: r.currency ?? "USD",
          source: "rainforest",
        });
      }
    }
    return { results };
  });

/* ------------- Shared catalog refresh (admin, name lookup) ------------- */

const catalogInput = z.object({
  items: z
    .array(
      z.object({
        id: z.string().uuid(),
        name: z.string().min(2).max(300),
        asin: z
          .string()
          .regex(/^[A-Z0-9]{10}$/i)
          .nullable()
          .optional(),
      }),
    )
    .min(1)
    .max(20),
});

/**
 * Admin-only: pulls live Amazon prices into the SHARED catalog. Parts without
 * an ASIN are looked up by name first and the matched ASIN is stored, so later
 * refreshes go straight to the product page.
 */
export const refreshCatalogPrices = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => catalogInput.parse(data))
  .handler(async ({ data, context }): Promise<{ results: PriceResult[] }> => {
    const { data: adminCheck } = await context.supabase.rpc("is_admin");
    if (!adminCheck) throw new Error("Only the admin can refresh shared prices.");

    const apiKey = process.env.RAINFOREST_API_KEY;
    if (!apiKey) {
      return {
        results: data.items.map((i) => ({ id: i.id, asin: i.asin ?? "", error: "Price service not configured" })),
      };
    }

    const results: PriceResult[] = [];
    for (const item of data.items) {
      const hasAsin = item.asin && /^[A-Z0-9]{10}$/i.test(item.asin);
      const r = hasAsin ? await fetchOne(item.asin!.toUpperCase(), apiKey, item.name) : await searchOne(item.name, apiKey);
      results.push({ id: item.id, ...r, asin: r.asin || item.asin || "" });
      if (r.error?.includes("credentials were rejected")) break;
      if (r.price == null) continue;

      const { data: row } = await context.supabase
        .from("parts")
        .select("data")
        .eq("id", item.id)
        .maybeSingle();
      const currentData = (row?.data as Record<string, unknown>) ?? {};
      const nextData: Record<string, unknown> = { ...currentData, price: r.price };
      if (r.image) nextData.imageUrl = r.image;

      const patch: Record<string, unknown> = {
        data: nextData,
        price_updated_at: new Date().toISOString(),
      };
      if (r.asin) patch.asin = r.asin.toUpperCase();

      const { error } = await context.supabase.from("parts").update(patch as any).eq("id", item.id);
      if (error) {
        results[results.length - 1] = { id: item.id, asin: r.asin ?? "", error: error.message };
        continue;
      }

      await context.supabase.from("price_history").insert({
        part_id: item.id,
        owner_id: context.userId,
        price: r.price,
        currency: r.currency ?? "USD",
        source: "rainforest",
      });
    }
    return { results };
  });

/**
 * Any signed-in user: refreshes prices for the given parts into that user's
 * own private price overrides. The shared catalog is never modified.
 */
export const fetchMyPrices = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => inputSchema.parse(data))
  .handler(async ({ data, context }): Promise<{ results: PriceResult[] }> => {
    const apiKey = process.env.RAINFOREST_API_KEY;
    if (!apiKey) {
      return {
        results: data.items.map((i) => ({ id: i.id, asin: i.asin, error: "Price service not configured" })),
      };
    }

    const results: PriceResult[] = [];
    for (const item of data.items) {
      const r = await fetchOne(item.asin, apiKey);
      results.push({ id: item.id, ...r });
      if (r.error?.includes("credentials were rejected")) break;
      if (r.price == null) continue;

      const { error } = await context.supabase.from("part_overrides").upsert(
        {
          user_id: context.userId,
          part_id: item.id,
          price: r.price,
          asin: item.asin.toUpperCase(),
          image_url: r.image ?? null,
          price_updated_at: new Date().toISOString(),
        } as any,
        { onConflict: "user_id,part_id" },
      );
      if (error) {
        results[results.length - 1] = { id: item.id, asin: item.asin, error: error.message };
      }
    }
    return { results };
  });
