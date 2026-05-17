"use server";

export type ShortenResult =
  | { ok: true;  shortUrl: string }
  | { ok: false; error: string };

export async function shortenUrl(url: string): Promise<ShortenResult> {
  try {
    const res = await fetch(
      `https://tinyurl.com/api-create.php?url=${encodeURIComponent(url)}`,
      { next: { revalidate: 0 } },
    );
    if (!res.ok) throw new Error(`TinyURL API returned ${res.status}`);
    const text = (await res.text()).trim();
    if (!text.startsWith("https://tinyurl.com/")) {
      throw new Error("Unexpected response from TinyURL");
    }
    return { ok: true, shortUrl: text };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}
