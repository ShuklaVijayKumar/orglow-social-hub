"use client";

import { useState, useCallback } from "react";
import Image from "next/image";
import JSZip from "jszip";
import { Download, Loader2, ImageIcon, CheckCheck, Archive } from "lucide-react";
import type { ProductData } from "@/app/types";

/* ── Helpers ─────────────────────────────────────────────────────────── */

/** Fetch a URL and convert it to a PNG Blob via an offscreen canvas. */
async function fetchAsPng(src: string): Promise<Blob> {
  const res = await fetch(src);
  if (!res.ok) throw new Error(`Fetch failed: ${res.status}`);
  const blob = await res.blob();

  return new Promise<Blob>((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width  = img.naturalWidth;
      canvas.height = img.naturalHeight;
      canvas.getContext("2d")!.drawImage(img, 0, 0);
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error("Canvas toBlob failed"))),
        "image/png",
      );
    };
    img.onerror = () => reject(new Error("Image load failed"));
    img.src = URL.createObjectURL(blob);
  });
}

/** Trigger a browser download for an arbitrary Blob. */
function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Strip Shopify size suffixes and force .png extension. */
function filenameFromUrl(src: string, index: number): string {
  try {
    const pathname = new URL(src).pathname;
    const base = pathname.split("/").pop() ?? `image-${index + 1}`;
    const stripped = base.replace(/_\d+x\d*(\.[a-z]+)$/i, "$1");
    return stripped.replace(/\.[a-z]+$/i, ".png");
  } catch {
    return `image-${index + 1}.png`;
  }
}

/** Turn a product title into a safe ZIP filename. */
function slugifyTitle(title: string): string {
  return title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")   // replace non-alphanumeric runs with hyphen
    .replace(/^-+|-+$/g, "")       // trim leading/trailing hyphens
    .slice(0, 60)                  // cap length
    || "product-assets";
}

/* ── Per-card download ───────────────────────────────────────────────── */
type DlState = "idle" | "loading" | "done" | "error";

function AssetCard({ src, index }: { src: string; index: number }) {
  const [dlState, setDlState] = useState<DlState>("idle");

  const handleDownload = useCallback(async () => {
    setDlState("loading");
    try {
      const png = await fetchAsPng(src);
      saveBlob(png, filenameFromUrl(src, index));
      setDlState("done");
      setTimeout(() => setDlState("idle"), 2500);
    } catch {
      setDlState("error");
      setTimeout(() => setDlState("idle"), 2500);
    }
  }, [src, index]);

  return (
    <div className="group flex flex-col rounded-xl overflow-hidden border border-[var(--color-gold-border)] bg-white hover:border-[var(--color-gold)] hover:shadow-sm transition-all duration-200">

      {/* Image */}
      <div className="relative aspect-square bg-[var(--color-gold-muted)]">
        <Image
          src={src}
          alt={`Product image ${index + 1}`}
          fill
          sizes="170px"
          className="object-cover group-hover:scale-[1.03] transition-transform duration-300"
          unoptimized
        />
        <span className="absolute top-2 left-2 bg-black/30 backdrop-blur-sm text-white text-[9px] font-medium px-1.5 py-0.5 rounded-full">
          {index + 1}
        </span>
      </div>

      {/* Download bar */}
      <div className="flex items-center justify-between px-3 py-2 border-t border-[var(--color-gold-border)]/60">
        <span className="text-[10px] text-[var(--color-ink-muted)] truncate max-w-[90px]">
          {filenameFromUrl(src, index)}
        </span>
        <button
          onClick={handleDownload}
          disabled={dlState === "loading"}
          title={
            dlState === "done"  ? "Downloaded!" :
            dlState === "error" ? "Failed — try again" :
            "Download as PNG"
          }
          className={[
            "flex items-center gap-1 px-2 py-1 rounded-lg text-[10px] font-semibold tracking-wide transition-all shrink-0",
            dlState === "done"    ? "bg-green-50 text-green-700 border border-green-200" :
            dlState === "error"   ? "bg-red-50 text-red-600 border border-red-200" :
            dlState === "loading" ? "bg-[var(--color-gold-muted)] text-[var(--color-gold)] border border-[var(--color-gold-border)] opacity-70" :
                                    "bg-[var(--color-gold-muted)] text-[var(--color-gold)] border border-[var(--color-gold-border)] hover:bg-[var(--color-gold)] hover:text-white",
          ].join(" ")}
        >
          {dlState === "loading" && <Loader2 size={10} className="animate-spin" />}
          {dlState === "done"    && <CheckCheck size={10} />}
          {(dlState === "idle" || dlState === "error") && <Download size={10} />}
          {dlState === "loading" ? "Saving" : dlState === "done" ? "Saved" : dlState === "error" ? "Failed" : "Save"}
        </button>
      </div>
    </div>
  );
}

/* ── ZIP download ────────────────────────────────────────────────────── */
type ZipState = "idle" | "packing" | "zipping" | "done" | "error";

/* ── AssetGrid (exported) ─────────────────────────────────────────────── */
export function AssetGrid({ product }: { product: ProductData }) {
  const [zipState, setZipState]       = useState<ZipState>("idle");
  const [zipProgress, setZipProgress] = useState(0);

  async function handleDownloadZip() {
    setZipState("packing");
    setZipProgress(0);

    const zip = new JSZip();
    const folder = zip.folder(slugifyTitle(product.title))!;

    for (let i = 0; i < product.images.length; i++) {
      try {
        const png = await fetchAsPng(product.images[i]);
        folder.file(filenameFromUrl(product.images[i], i), png);
      } catch {
        // Skip failed images; the rest still pack
      }
      setZipProgress(i + 1);
    }

    try {
      setZipState("zipping");
      const zipBlob = await zip.generateAsync({ type: "blob", compression: "DEFLATE" });
      saveBlob(zipBlob, `${slugifyTitle(product.title)}.zip`);
      setZipState("done");
    } catch {
      setZipState("error");
    }

    setTimeout(() => {
      setZipState("idle");
      setZipProgress(0);
    }, 3500);
  }

  const hostname = (() => {
    try { return new URL(product.url).hostname.replace("www.", ""); }
    catch { return ""; }
  })();

  /* ── Empty state ── */
  if (product.images.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-14 gap-3 text-center">
        <ImageIcon size={28} className="text-[var(--color-gold)] opacity-40" />
        <p className="text-xs text-[var(--color-ink-muted)] max-w-[200px] leading-relaxed">
          No images were found at the Shopify endpoint for this product.
        </p>
      </div>
    );
  }

  /* ── ZIP button label ── */
  const zipLabel = (() => {
    if (zipState === "packing")
      return <><Loader2 size={11} className="animate-spin" />Packing {zipProgress}/{product.images.length}</>;
    if (zipState === "zipping")
      return <><Loader2 size={11} className="animate-spin" />Building ZIP…</>;
    if (zipState === "done")
      return <><CheckCheck size={11} />Downloaded!</>;
    if (zipState === "error")
      return <><Archive size={11} />Try again</>;
    return <><Archive size={11} />Download ZIP</>;
  })();

  return (
    <div className="px-5 pt-5 pb-6">

      {/* ── Section header ── */}
      <div className="flex items-center justify-between mb-4">
        <div>
          <p
            className="font-display text-base text-[var(--color-ink)]"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Product Assets
          </p>
          <p className="text-[10px] text-[var(--color-ink-muted)] mt-0.5">
            {product.images.length} image{product.images.length !== 1 ? "s" : ""}
            {hostname && <> · {hostname}</>}
          </p>
        </div>

        {/* ZIP download button */}
        <button
          onClick={handleDownloadZip}
          disabled={zipState === "packing" || zipState === "zipping"}
          className={[
            "flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[11px] font-semibold tracking-wide transition-all",
            zipState === "done"
              ? "bg-green-50 text-green-700 border border-green-200"
            : zipState === "error"
              ? "bg-red-50 text-red-600 border border-red-200"
            : (zipState === "packing" || zipState === "zipping")
              ? "bg-[var(--color-gold-muted)] text-[var(--color-gold)] border border-[var(--color-gold-border)] opacity-70 cursor-not-allowed"
            : "bg-[var(--color-gold)] text-white hover:bg-[var(--color-gold-light)] active:scale-95",
          ].join(" ")}
        >
          {zipLabel}
        </button>
      </div>

      {/* ── 2-column grid ── */}
      <div className="grid grid-cols-2 gap-3">
        {product.images.map((src, i) => (
          <AssetCard key={src + i} src={src} index={i} />
        ))}
      </div>

      {/* ── ZIP name hint ── */}
      {(zipState === "packing" || zipState === "zipping" || zipState === "done") && (
        <p className="mt-3 text-center text-[10px] text-[var(--color-ink-muted)] italic">
          {slugifyTitle(product.title)}.zip
        </p>
      )}
    </div>
  );
}

/* ── Empty state (no product) ─────────────────────────────────────── */
export function AssetGridEmpty() {
  return (
    <div className="flex flex-col items-center justify-center h-full gap-3 text-center py-12">
      <ImageIcon size={28} className="text-[var(--color-gold)] opacity-60" />
      <p
        className="font-display text-lg text-[var(--color-ink)]"
        style={{ fontFamily: "var(--font-display)" }}
      >
        Product images
      </p>
      <p className="text-xs text-[var(--color-ink-muted)] max-w-[220px] leading-relaxed">
        Fetch a product URL to view and download all images.
      </p>
    </div>
  );
}
