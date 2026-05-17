export interface ProductData {
  title: string;
  description: string;
  mainImage: string;
  images: string[];        // full array from .js endpoint
  url: string;
}

export type ScrapeResult =
  | { ok: true;  data: ProductData }
  | { ok: false; error: string };

/* ── AI Generation ── */

export interface GeneratedPosts {
  seasonal_context: string;
  instagram: string;
  facebook: string;
  pinterest: string;
}
