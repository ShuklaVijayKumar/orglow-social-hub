"use client";

import { useState } from "react";
import { Check, Copy, Instagram, Facebook, Leaf } from "lucide-react";
import type { GeneratedPosts } from "@/app/types";

/* ── Platform metadata ── */
const PLATFORMS = [
  {
    key: "instagram" as const,
    label: "Instagram",
    icon: Instagram,
    accent: "#C13584",
    bg: "bg-[#FDF4FA]",
    border: "#F0C7E8",
  },
  {
    key: "facebook" as const,
    label: "Facebook",
    icon: Facebook,
    accent: "#1877F2",
    bg: "bg-[#F0F6FF]",
    border: "#C2D9F8",
  },
  {
    key: "pinterest" as const,
    label: "Pinterest",
    icon: null,
    accent: "#E60023",
    bg: "bg-[#FFF0F1]",
    border: "#FFBCC1",
  },
];

/* ── Pinterest SVG (not in Lucide) ──────────────────────────────────── */
function PinterestIcon({ size = 16, color = "currentColor" }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <path d="M12 0C5.373 0 0 5.373 0 12c0 5.084 3.163 9.426 7.627 11.174-.105-.949-.2-2.405.042-3.441.218-.937 1.407-5.965 1.407-5.965s-.359-.719-.359-1.782c0-1.668.967-2.914 2.171-2.914 1.023 0 1.518.769 1.518 1.69 0 1.029-.655 2.568-.994 3.995-.283 1.194.599 2.169 1.777 2.169 2.133 0 3.772-2.249 3.772-5.495 0-2.873-2.064-4.882-5.012-4.882-3.414 0-5.418 2.561-5.418 5.207 0 1.031.397 2.138.893 2.738a.36.36 0 0 1 .083.345l-.333 1.36c-.053.22-.174.267-.402.161-1.499-.698-2.436-2.889-2.436-4.649 0-3.785 2.75-7.262 7.929-7.262 4.163 0 7.398 2.967 7.398 6.931 0 4.136-2.607 7.464-6.227 7.464-1.216 0-2.359-.632-2.75-1.378l-.748 2.853c-.271 1.043-1.002 2.35-1.492 3.146C9.57 23.812 10.763 24 12 24c6.627 0 12-5.373 12-12S18.627 0 12 0z" />
    </svg>
  );
}

/* ── Copy button ─────────────────────────────────────────────────────── */
function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  return (
    <button
      onClick={handleCopy}
      className="flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-semibold tracking-wide transition-all"
      style={
        copied
          ? { background: "#F0FFF4", color: "#16A34A", border: "1px solid #86EFAC" }
          : {
              background: "var(--color-gold-muted)",
              color: "var(--color-gold)",
              border: "1px solid var(--color-gold-border)",
            }
      }
    >
      {copied ? <Check size={11} /> : <Copy size={11} />}
      {copied ? "Copied!" : "Copy"}
    </button>
  );
}

/* ── Single PostCard ─────────────────────────────────────────────────── */
function PostCard({
  label,
  icon: Icon,
  accent,
  bg,
  border,
  text,
}: {
  label: string;
  icon: React.ComponentType<{ size?: number; color?: string }> | null;
  accent: string;
  bg: string;
  border: string;
  text: string;
}) {
  return (
    <div
      className={`rounded-xl overflow-hidden ${bg}`}
      style={{ border: `1px solid ${border}` }}
    >
      {/* Card header */}
      <div
        className="flex items-center justify-between px-4 py-2.5"
        style={{ borderBottom: `1px solid ${border}` }}
      >
        <div className="flex items-center gap-2">
          {Icon ? (
            <Icon size={15} color={accent} />
          ) : (
            <PinterestIcon size={15} color={accent} />
          )}
          <span
            className="text-[11px] font-semibold tracking-wider uppercase"
            style={{ color: accent }}
          >
            {label}
          </span>
        </div>
        <CopyButton text={text} />
      </div>

      {/* Post body — the AI writes the full post including hashtags and CTA */}
      <div className="px-4 py-3">
        <p className="text-[12.5px] text-[var(--color-ink)] leading-relaxed whitespace-pre-line">
          {text}
        </p>
      </div>
    </div>
  );
}

/* ── Seasonal context banner ─────────────────────────────────────────── */
function SeasonalBanner({ context }: { context: string }) {
  if (!context) return null;
  return (
    <div className="flex items-start gap-2.5 rounded-xl px-4 py-3 bg-[var(--color-gold-muted)] border border-[var(--color-gold-border)]">
      <Leaf size={13} className="text-[var(--color-gold)] mt-0.5 shrink-0" />
      <p className="text-[11px] text-[var(--color-ink-muted)] leading-relaxed italic">
        {context}
      </p>
    </div>
  );
}

/* ── PostCards (exported) ────────────────────────────────────────────── */
export function PostCards({ posts }: { posts: GeneratedPosts }) {
  return (
    <div className="flex flex-col gap-3">
      {posts.seasonal_context && (
        <SeasonalBanner context={posts.seasonal_context} />
      )}
      {PLATFORMS.map((p) => (
        <PostCard
          key={p.key}
          label={p.label}
          icon={p.icon}
          accent={p.accent}
          bg={p.bg}
          border={p.border}
          text={posts[p.key]}
        />
      ))}
    </div>
  );
}
