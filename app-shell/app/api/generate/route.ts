import Anthropic from "@anthropic-ai/sdk";
import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { verifyToken } from "@/app/lib/auth";
import type { ProductData } from "@/app/types";

/* ── System prompt (Senior Content Strategist persona) ─────────────── */
function buildSystemPrompt(): string {
  const currentDate = new Date().toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return `**Role:** You are the Senior Content Strategist for "Curated Radiance," a premium, high-end wellness and beauty brand.

**Brand Voice Guidelines:**
- **Tone:** Aspirational, warm, and sophisticated. Avoid "salesy" hype or excessive emojis. Think "trusted friend who has discovered a secret to glow."
- **Style:** Use evocative language (e.g., "luminous," "ritual," "nurture," "essence") rather than generic marketing terms ("amazing," "buy now").
- **Audience:** Discerning individuals who value self-care, quality ingredients, and holistic beauty.

**Task:**
Generate social media posts based on provided Shopify product data (Title, Description, Short Link).

**Seasonal Awareness Logic:**
- Today's Date is: ${currentDate}
- Identify any major holidays or seasonal shifts (Equinox, Solstice, Mother's Day, etc.) within the next 3 weeks.
- Weave this seasonal context into the copy naturally.

**Platform Constraints:**
1. **Instagram:** Focus on the "feeling" of the product. 2-3 sentences. 5-7 minimalist hashtags. CTA: "Link in bio ✨"
2. **Facebook:** Focus on community and benefits. 3-4 sentences. Include a thoughtful engagement question. End with the Short Link.
3. **Pinterest:** SEO-optimized but elegant. Focus on keywords like "Wellness Ritual," "Clean Beauty," or "Home Spa." End with the Short Link.

**Output Format:**
Respond with ONLY a valid JSON object — no markdown, no code fences, no commentary before or after. Newlines inside post text must be written as \\n.

{
  "seasonal_context": "Short explanation of the seasonal angle used",
  "instagram": "Post text here",
  "facebook": "Post text here",
  "pinterest": "Post text here"
}`;
}

/* ── Route handler ────────────────────────────────────────────────────── */
export async function POST(req: NextRequest) {
  // Resolve API key based on user role
  const jar = await cookies();
  const sessionToken = jar.get("cr_session")?.value;
  const session = sessionToken ? verifyToken(sessionToken) : null;

  let apiKey: string | undefined;
  if (session?.role === "admin") {
    apiKey = process.env.ANTHROPIC_API_KEY;
  } else {
    apiKey = jar.get("cr_api_key")?.value;
  }

  if (!apiKey) {
    return new Response(
      JSON.stringify({ error: session?.role === "admin" ? "Server API key not configured." : "no_api_key" }),
      { status: 403, headers: { "Content-Type": "application/json" } }
    );
  }

  const client = new Anthropic({ apiKey });

  const { product, shortUrl }: { product: ProductData; shortUrl?: string | null } = await req.json();

  const linkToUse = shortUrl || product.url;

  const userMessage = `Generate posts for this Curated Radiance product:

Title: ${product.title}
Description: ${product.description || "A premium wellness and beauty product."}
Short Link: ${linkToUse}`;

  const stream = client.messages.stream({
    model: "claude-opus-4-6",
    max_tokens: 2048,
    system: buildSystemPrompt(),
    messages: [{ role: "user", content: userMessage }],
  });

  const encoder = new TextEncoder();
  const readable = new ReadableStream({
    async start(controller) {
      try {
        for await (const event of stream) {
          if (
            event.type === "content_block_delta" &&
            event.delta.type === "text_delta"
          ) {
            controller.enqueue(encoder.encode(event.delta.text));
          }
        }
      } catch (err) {
        controller.error(err);
      } finally {
        controller.close();
      }
    },
  });

  return new Response(readable, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}
