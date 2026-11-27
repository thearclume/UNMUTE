import type { ReactNode } from "react";

/** UNMUTE brand mark: three voice bars in a rounded tile. */
export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-lg border-2 border-ink bg-pine shadow-block-sm ${className}`}
      aria-hidden
    >
      <svg viewBox="0 0 24 24" className="h-[62%] w-[62%] text-card">
        <rect x="4" y="9" width="3.2" height="6" rx="1.1" fill="currentColor" />
        <rect x="10.4" y="5" width="3.2" height="14" rx="1.1" fill="currentColor" />
        <rect x="16.8" y="8" width="3.2" height="8" rx="1.1" fill="currentColor" />
      </svg>
    </span>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark className={compact ? "h-8 w-8" : "h-9 w-9"} />
      <span className="font-display text-xl font-extrabold tracking-tight">
        UNMUTE
      </span>
    </span>
  );
}

/**
 * UnmuteMark — the platform's signature: the moment of UNMUTING.
 * A microphone with sound arcs radiating out and gently "breathing"
 * (staggered pulse) — voice, being heard, made visual. Static when
 * animate=false. Color follows `text-*` (currentColor).
 */
export function UnmuteMark({
  className = "",
  size = "h-9",
  animate = true,
}: {
  className?: string;
  size?: string;
  animate?: boolean;
}) {
  const arc = (d: string, delay?: number, opacity = 0.9) => (
    <path
      d={d}
      opacity={opacity}
      className={animate ? "blink" : undefined}
      style={animate && delay !== undefined ? { animationDelay: `${delay}s` } : undefined}
    />
  );
  return (
    <span className={`inline-flex ${className}`} aria-hidden>
      <svg
        viewBox="0 0 32 24"
        className={`${size} w-auto`}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      >
        {/* microphone */}
        <rect x="13.5" y="2.5" width="5" height="11" rx="2.5" fill="currentColor" stroke="none" />
        <path d="M10 11a6 6 0 0 0 12 0" />
        <path d="M16 17v3.5" />
        {/* radiating voice — the unmuting */}
        {arc("M7.5 8.5a7 7 0 0 0 0 6.5", 0)}
        {arc("M4 6a11.5 11.5 0 0 0 0 11.5", 0.3, 0.55)}
        {arc("M24.5 8.5a7 7 0 0 1 0 6.5", 0.15)}
        {arc("M28 6a11.5 11.5 0 0 1 0 11.5", 0.45, 0.55)}
      </svg>
    </span>
  );
}

export function Badge({
  children,
  tone = "sand",
}: {
  children: ReactNode;
  tone?: "sand" | "pine" | "clay" | "sun" | "danger";
}) {
  const tones: Record<string, string> = {
    sand: "bg-sand text-ink",
    pine: "bg-pine-tint text-pine-deep",
    clay: "bg-clay-tint text-clay-deep",
    sun: "bg-sun-tint text-[#7a5b12]",
    danger: "bg-danger-tint text-danger",
  };
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border border-ink/20 px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wide ${tones[tone]}`}
    >
      {children}
    </span>
  );
}

export function SectionTitle({
  eyebrow,
  title,
  className = "",
}: {
  eyebrow?: string;
  title: string;
  className?: string;
}) {
  return (
    <div className={className}>
      {eyebrow && (
        <p className="mb-2 text-sm font-bold uppercase tracking-[0.14em] text-clay-deep">
          {eyebrow}
        </p>
      )}
      <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
        {title}
      </h2>
    </div>
  );
}

export function MicIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" />
    </svg>
  );
}

export function EarIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M6 8.5a6 6 0 1 1 12 0c0 3-2 3.5-3.2 5-.9 1.1-1 2.4-2 3.4a3 3 0 0 1-4.6-.7" />
      <path d="M9.5 8.5a2.5 2.5 0 0 1 5 0c0 1.5-1 2-1.8 2.8" />
    </svg>
  );
}

export function EditIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M17 3a2.8 2.8 0 0 1 4 4L7.5 20.5 2 22l1.5-5.5Z" />
    </svg>
  );
}

export function SendIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M22 2 11 13" />
      <path d="M22 2 15 22l-4-9-9-4Z" />
    </svg>
  );
}
