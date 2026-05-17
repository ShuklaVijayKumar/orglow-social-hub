"use client";

import { useState, useTransition, useEffect } from "react";
import Image from "next/image";
import {
  Sparkles,
  ImageIcon,
  Link2,
  Loader2,
  AlertCircle,
  X,
  RefreshCw,
  Check,
  Copy,
  Settings,
} from "lucide-react";
import Link from "next/link";
import { scrapeProduct } from "@/app/actions/scrape";
import { shortenUrl } from "@/app/actions/shorten";
import { PostCards } from "@/app/components/PostCards";
import { AssetGrid, AssetGridEmpty } from "@/app/components/AssetGrid";
import type { ProductData, GeneratedPosts } from "@/app/types";

type Tab = "generate" | "assets";

/* ═══════════════════════════════════════════════════════════════════════
   Root page
═══════════════════════════════════════════════════════════════════════ */
export default function Home() {
  const [tab, setTab]             = useState<Tab>("generate");
  const [url, setUrl]             = useState("");
  const [product, setProduct]     = useState<ProductData | null>(null);
  const [shortUrl, setShortUrl]   = useState<string | null>(null);
  const [posts, setPosts]         = useState<GeneratedPosts | null>(null);
  const [streamText, setStreamText] = useState("");
  const [error, setError]         = useState<string | null>(null);
  const [genError, setGenError]   = useState<string | null>(null);
  const [isFetching, startFetch]  = useTransition();
  const [isGenerating, setIsGenerating] = useState(false);

  /* ── Scrape (core logic, accepts URL directly) ── */
  function doScrape(targetUrl: string) {
    setError(null);
    setPosts(null);
    setShortUrl(null);
    setStreamText("");
    setGenError(null);
    startFetch(async () => {
      const result = await scrapeProduct(targetUrl);
      if (result.ok) {
        setProduct(result.data);
        shortenUrl(targetUrl).then((r) => {
          if (r.ok) setShortUrl(r.shortUrl);
        });
      } else {
        setProduct(null);
        setError(result.error);
      }
    });
  }

  function handleScrape() {
    if (!url.trim()) return;
    doScrape(url.trim());
  }

  /* ── Chrome Extension postMessage bridge ── */
  useEffect(() => {
    function onMessage(event: MessageEvent) {
      // Only accept messages from our Chrome extension
      if (!event.origin.startsWith("chrome-extension://")) return;
      if (event.data?.type === "CR_SET_URL" && typeof event.data.url === "string") {
        const incoming: string = event.data.url;
        setUrl(incoming);
        // Auto-fetch if the URL looks like a Shopify product page
        if (incoming.includes("/products/")) {
          doScrape(incoming);
        }
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function handleClear() {
    setUrl("");
    setProduct(null);
    setShortUrl(null);
    setPosts(null);
    setStreamText("");
    setError(null);
    setGenError(null);
  }

  /* ── Generate ── */
  async function handleGenerate() {
    if (!product) return;
    setIsGenerating(true);
    setPosts(null);
    setStreamText("");
    setGenError(null);

    try {
      const res = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ product, shortUrl }),
      });

      if (!res.ok || !res.body) {
        if (res.status === 403) {
          const body = await res.json().catch(() => ({}));
          if (body.error === "no_api_key") {
            throw new Error("no_api_key");
          }
        }
        throw new Error(`Generation failed (${res.status})`);
      }

      // Stream chunks into state for live feedback
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        accumulated += chunk;
        setStreamText(accumulated);
      }

      // Parse the final accumulated JSON
      const jsonMatch = accumulated.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error("Could not parse AI response as JSON.");
      const parsed: GeneratedPosts = JSON.parse(jsonMatch[0]);
      setPosts(parsed);
      setStreamText("");
    } catch (err) {
      setGenError((err as Error).message);
    } finally {
      setIsGenerating(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#EDE8DF] flex items-start justify-center py-8 px-4">

      {/* ── 400 px panel ── */}
      <div className="w-full max-w-[400px] flex flex-col gap-0 rounded-[var(--radius-panel)] shadow-xl overflow-hidden border border-[var(--color-gold-border)]">

        {/* ── Header ── */}
        <header className="bg-[var(--color-ink)] px-5 py-4 flex items-center gap-3">
          <div className="flex-1">
            <p className="text-[10px] tracking-[0.18em] uppercase text-[var(--color-gold-muted)] opacity-70">
              Social Hub
            </p>
            <h1
              className="font-display text-xl leading-tight text-[var(--color-gold-light)]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Curated Radiance
            </h1>
          </div>
          <Link
            href="/settings"
            className="text-[var(--color-gold)] opacity-60 hover:opacity-100 transition-opacity"
            title="Settings"
          >
            <Settings size={15} />
          </Link>
        </header>

        {/* ── URL Input ── */}
        <div className="bg-[var(--color-cream)] px-5 pt-5 pb-4 border-b border-[var(--color-gold-border)]">
          <label
            htmlFor="product-url"
            className="block text-[11px] font-medium tracking-widest uppercase text-[var(--color-ink-muted)] mb-2"
          >
            Product URL
          </label>

          <div className="flex gap-2">
            <div className="flex flex-1 items-center gap-2 rounded-lg border border-[var(--color-gold-border)] bg-white px-3 py-2 focus-within:border-[var(--color-gold)] focus-within:ring-2 focus-within:ring-[var(--color-gold)]/20 transition-all">
              <Link2 size={15} className="text-[var(--color-gold)] shrink-0" />
              <input
                id="product-url"
                type="url"
                value={url}
                onChange={(e) => setUrl(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleScrape()}
                placeholder="https://yourstore.com/products/..."
                className="flex-1 bg-transparent text-sm text-[var(--color-ink)] placeholder:text-[var(--color-ink-muted)]/50 outline-none"
              />
              {url && (
                <button
                  onClick={handleClear}
                  className="text-[var(--color-ink-muted)]/40 hover:text-[var(--color-ink-muted)] transition-colors"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            <button
              onClick={handleScrape}
              disabled={isFetching || !url.trim()}
              className="shrink-0 px-4 py-2 rounded-lg bg-[var(--color-gold)] text-white text-xs font-semibold tracking-wide disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[var(--color-gold-light)] active:scale-95 transition-all flex items-center gap-1.5"
            >
              {isFetching
                ? <Loader2 size={13} className="animate-spin" />
                : <Sparkles size={13} />}
              {isFetching ? "Loading" : "Fetch"}
            </button>
          </div>

          {error && (
            <div className="mt-3 flex items-start gap-2 rounded-md bg-red-50 border border-red-200 px-3 py-2.5 text-xs text-red-700">
              <AlertCircle size={13} className="mt-0.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </div>

        {/* ── Product Preview Card ── */}
        {product && <ProductPreview product={product} />}

        {/* ── Tab Switcher ── */}
        <div className="bg-[var(--color-cream)] px-5 pt-3 pb-0 flex gap-1">
          {([
            { id: "generate", label: "Generate", icon: Sparkles },
            { id: "assets",   label: "Assets",   icon: ImageIcon },
          ] as const).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={[
                "flex items-center gap-1.5 px-4 py-2 text-xs font-semibold tracking-wide rounded-t-md transition-all",
                tab === id
                  ? "bg-white border border-b-0 border-[var(--color-gold-border)] text-[var(--color-gold)]"
                  : "text-[var(--color-ink-muted)] hover:text-[var(--color-gold)]",
              ].join(" ")}
            >
              <Icon size={13} />
              {label}
            </button>
          ))}
        </div>

        {/* ── Tab Content ── */}
        <div className="bg-white border-t border-[var(--color-gold-border)] min-h-[280px]">
          {tab === "generate" && (
            <GenerateTab
              product={product}
              shortUrl={shortUrl}
              posts={posts}
              streamText={streamText}
              isGenerating={isGenerating}
              genError={genError}
              onGenerate={handleGenerate}
            />
          )}
          {tab === "assets" && <AssetsTab product={product} />}
        </div>

      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Product Preview Card
═══════════════════════════════════════════════════════════════════════ */
function ProductPreview({ product }: { product: ProductData }) {
  return (
    <div className="bg-white border-b border-[var(--color-gold-border)] px-5 py-4 flex gap-4 items-start">
      {product.mainImage ? (
        <div className="relative w-[72px] h-[72px] shrink-0 rounded-md overflow-hidden border border-[var(--color-gold-border)] bg-[var(--color-gold-muted)]">
          <Image
            src={product.mainImage}
            alt={product.title}
            fill
            sizes="72px"
            className="object-cover"
            unoptimized
          />
        </div>
      ) : (
        <div className="w-[72px] h-[72px] shrink-0 rounded-md bg-[var(--color-gold-muted)] flex items-center justify-center">
          <ImageIcon size={20} className="text-[var(--color-gold)] opacity-50" />
        </div>
      )}

      <div className="flex-1 min-w-0">
        <p className="text-[10px] font-medium tracking-widest uppercase text-[var(--color-gold)] mb-0.5">
          Product Preview
        </p>
        <p
          className="font-display text-sm font-semibold text-[var(--color-ink)] leading-snug line-clamp-2"
          style={{ fontFamily: "var(--font-display)" }}
        >
          {product.title}
        </p>
        {product.description && (
          <p className="mt-1 text-[11px] text-[var(--color-ink-muted)] leading-relaxed line-clamp-2">
            {product.description}
          </p>
        )}
        <p className="mt-1.5 text-[10px] text-[var(--color-ink-muted)]/60">
          {product.images.length} image{product.images.length !== 1 ? "s" : ""} found
        </p>
      </div>
    </div>
  );
}

/* ── Short link row ──────────────────────────────────────────────────── */
function ShortLinkRow({ shortUrl }: { shortUrl: string | null }) {
  const [copied, setCopied] = useState(false);

  if (!shortUrl) {
    // Skeleton while TinyURL resolves
    return (
      <div className="flex items-center gap-2 rounded-lg bg-[var(--color-cream)] border border-[var(--color-gold-border)] px-3 py-2 mb-4 animate-pulse">
        <Link2 size={12} className="text-[var(--color-gold)] shrink-0 opacity-50" />
        <div className="h-3 w-32 rounded bg-[var(--color-gold-border)]" />
      </div>
    );
  }

  const url = shortUrl;
  async function handleCopy() {
    try { await navigator.clipboard.writeText(url); }
    catch {
      const el = document.createElement("textarea");
      el.value = url;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <div className="flex items-center gap-2 rounded-lg bg-[var(--color-cream)] border border-[var(--color-gold-border)] px-3 py-2 mb-4">
      <Link2 size={12} className="text-[var(--color-gold)] shrink-0" />
      <span className="flex-1 text-[11px] font-medium text-[var(--color-ink)] truncate">
        {shortUrl}
      </span>
      <button
        onClick={handleCopy}
        className="flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold tracking-wide transition-all shrink-0"
        style={
          copied
            ? { background: "#F0FFF4", color: "#16A34A", border: "1px solid #86EFAC" }
            : { background: "var(--color-gold-muted)", color: "var(--color-gold)", border: "1px solid var(--color-gold-border)" }
        }
      >
        {copied ? <Check size={10} /> : <Copy size={10} />}
        {copied ? "Copied!" : "Copy"}
      </button>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Generate Tab
═══════════════════════════════════════════════════════════════════════ */
function GenerateTab({
  product,
  shortUrl,
  posts,
  streamText,
  isGenerating,
  genError,
  onGenerate,
}: {
  product: ProductData | null;
  shortUrl: string | null;
  posts: GeneratedPosts | null;
  streamText: string;
  isGenerating: boolean;
  genError: string | null;
  onGenerate: () => void;
}) {
  /* ── Streaming in-progress ── */
  if (isGenerating) {
    return (
      <div className="px-5 py-6">
        {product && <ShortLinkRow shortUrl={shortUrl} />}
        <div className="flex items-center gap-2 mb-4">
          <Loader2 size={14} className="text-[var(--color-gold)] animate-spin" />
          <p className="text-[11px] font-medium tracking-widest uppercase text-[var(--color-gold)]">
            Crafting your posts…
          </p>
        </div>
        {streamText && (
          <div className="rounded-lg bg-[var(--color-cream)] border border-[var(--color-gold-border)] p-3 max-h-40 overflow-y-auto">
            <pre className="text-[10px] text-[var(--color-ink-muted)] whitespace-pre-wrap font-mono leading-relaxed">
              {streamText}
            </pre>
          </div>
        )}
      </div>
    );
  }

  /* ── Results ── */
  if (posts) {
    return (
      <div className="px-5 py-6">
        {product && <ShortLinkRow shortUrl={shortUrl} />}
        <div className="flex items-center justify-between mb-4">
          <p
            className="font-display text-base text-[var(--color-ink)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Your Posts
          </p>
          <button
            onClick={onGenerate}
            className="flex items-center gap-1 text-[11px] font-semibold text-[var(--color-gold)] hover:text-[var(--color-gold-light)] transition-colors"
          >
            <RefreshCw size={11} />
            Regenerate
          </button>
        </div>
        <PostCards posts={posts} />
      </div>
    );
  }

  /* ── Error ── */
  if (genError) {
    const isNoKey = genError === "no_api_key";
    return (
      <div className="px-5 py-6">
        {product && <ShortLinkRow shortUrl={shortUrl} />}
        <div className="flex items-start gap-2 rounded-md bg-red-50 border border-red-200 px-3 py-2.5 text-xs text-red-700 mb-4">
          <AlertCircle size={13} className="mt-0.5 shrink-0" />
          <span>
            {isNoKey
              ? "No Anthropic API key found. Add your key in Settings to generate posts."
              : genError}
          </span>
        </div>
        {isNoKey ? (
          <Link
            href="/settings"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--color-gold)] text-white text-xs font-semibold tracking-wide hover:bg-[var(--color-gold-light)] transition-colors"
          >
            <Settings size={12} />
            Go to Settings
          </Link>
        ) : (
          <button
            onClick={onGenerate}
            className="flex items-center gap-1.5 px-4 py-2 rounded-full bg-[var(--color-gold)] text-white text-xs font-semibold tracking-wide hover:bg-[var(--color-gold-light)] transition-colors"
          >
            <RefreshCw size={12} />
            Try again
          </button>
        )}
      </div>
    );
  }

  /* ── Empty / ready ── */
  return (
    <div className="flex flex-col items-center justify-center h-full gap-3 text-center py-10">
      {product && (
        <div className="w-full px-5">
          <ShortLinkRow shortUrl={shortUrl} />
        </div>
      )}
      <Sparkles size={28} className="text-[var(--color-gold)] opacity-60" />
      <p
        className="font-display text-lg text-[var(--color-ink)]"
        style={{ fontFamily: "var(--font-display)" }}
      >
        {product ? "Ready to generate" : "Ready to create"}
      </p>
      <p className="text-xs text-[var(--color-ink-muted)] max-w-[220px] leading-relaxed">
        {product
          ? `Generate Instagram, Facebook & Pinterest posts for "${product.title}".`
          : "Paste a Shopify product URL above and fetch it first."}
      </p>
      <button
        onClick={onGenerate}
        disabled={!product}
        className="mt-4 px-6 py-2.5 rounded-full bg-[var(--color-gold)] text-white text-xs font-semibold tracking-wide disabled:opacity-40 disabled:cursor-not-allowed hover:bg-[var(--color-gold-light)] transition-colors active:scale-95"
      >
        Generate Posts
      </button>
    </div>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   Assets Tab
═══════════════════════════════════════════════════════════════════════ */
function AssetsTab({ product }: { product: ProductData | null }) {
  if (!product) return <AssetGridEmpty />;
  return <AssetGrid product={product} />;
}
