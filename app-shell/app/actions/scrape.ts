"use server";

import * as cheerio from "cheerio";
import type { ScrapeResult, ProductData } from "@/app/types";

/* ── helpers ─────────────────────────────────────────────────────────── */

/** Normalise any Shopify CDN image URL to a clean 800-wide version. */
function normaliseImage(raw: string): string {
  try {
    const url = new URL(raw.startsWith("//") ? `https:${raw}` : raw);
    // Strip Shopify size suffixes like _1024x1024 so we can request our own
    url.pathname = url.pathname.replace(/_\d+x\d*(\.[a-z]+)$/i, "$1");
    return url.toString();
  } catch {
    return raw;
  }
}

/** Build the .js product endpoint from a Shopify product page URL. */
function toProductJsonUrl(raw: string): string {
  const url = new URL(raw);
  // Strip query / hash, ensure path ends without trailing slash
  let path = url.pathname.replace(/\/$/, "");
  // If /products/ segment is missing just return empty — handled by caller
  if (!path.includes("/products/")) return "";
  // Shopify .js endpoint
  return `${url.origin}${path}.js`;
}

/* ── server action ────────────────────────────────────────────────────── */

export async function scrapeProduct(url: string): Promise<ScrapeResult> {
  /* 1. Basic URL validation */
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return { ok: false, error: "Invalid URL. Please enter a full product URL." };
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    return { ok: false, error: "URL must start with http:// or https://" };
  }

  /* 2. Fetch HTML and parse OG / meta tags with cheerio */
  let html = "";
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; CuratedRadianceBot/1.0)" },
      next: { revalidate: 0 },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    html = await res.text();
  } catch (err) {
    return { ok: false, error: `Could not fetch page: ${(err as Error).message}` };
  }

  const $ = cheerio.load(html);

  const og = (prop: string) =>
    $(`meta[property="og:${prop}"]`).attr("content")?.trim() ?? "";

  const title =
    og("title") ||
    $("title").first().text().trim() ||
    "Untitled Product";

  const description =
    og("description") ||
    $(`meta[name="description"]`).attr("content")?.trim() ||
    "";

  const mainImage = og("image") ? normaliseImage(og("image")) : "";

  /* 3. Fetch the Shopify .js endpoint for the full image array */
  let images: string[] = mainImage ? [mainImage] : [];

  const jsUrl = toProductJsonUrl(url);
  if (jsUrl) {
    try {
      const jsRes = await fetch(jsUrl, {
        headers: { "User-Agent": "Mozilla/5.0 (compatible; CuratedRadianceBot/1.0)" },
        next: { revalidate: 0 },
      });
      if (jsRes.ok) {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const json: any = await jsRes.json();

        // Shopify .js returns { images: ["//cdn…", …] }
        if (Array.isArray(json.images) && json.images.length > 0) {
          images = (json.images as string[]).map(normaliseImage);
        } else if (Array.isArray(json.media)) {
          // Newer stores may use media array with src field
          images = (json.media as Array<{ src?: string }>)
            .filter((m) => m.src)
            .map((m) => normaliseImage(m.src!));
        }
      }
    } catch {
      // Non-fatal — we already have the OG image as fallback
    }
  }

  /* 4. Guard: must have at least a title */
  if (!title) {
    return { ok: false, error: "Could not extract product data. Is this a Shopify product URL?" };
  }

  const data: ProductData = {
    title,
    description,
    mainImage: images[0] ?? "",
    images,
    url,
  };

  return { ok: true, data };
}
