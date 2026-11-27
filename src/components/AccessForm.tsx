"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function AccessForm() {
  const router = useRouter();
  const [code, setCode] = useState("");

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const c = code.trim().toUpperCase();
    if (c) router.push(`/exam/${c}`);
  };

  return (
    <form onSubmit={submit} className="w-full max-w-md">
      <label
        htmlFor="exam-code"
        className="mb-2 block text-sm font-bold uppercase tracking-[0.12em] text-moss"
      >
        Enter your exam code
      </label>
      <div className="flex flex-col gap-3 sm:flex-row">
        <input
          id="exam-code"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="e.g. SPEAK1"
          autoComplete="off"
          spellCheck={false}
          className="h-14 flex-1 rounded-xl border-2 border-ink bg-card px-4 font-display text-lg font-semibold uppercase tracking-[0.18em] placeholder:font-sans placeholder:text-base placeholder:font-normal placeholder:normal-case placeholder:tracking-normal placeholder:text-moss/60 shadow-block focus:outline-none focus-visible:outline-3 focus-visible:outline-clay"
        />
        <button
          type="submit"
          disabled={!code.trim()}
          className="h-14 rounded-xl border-2 border-ink bg-pine px-6 font-display text-lg font-bold text-card shadow-block transition hover:bg-pine-deep active:translate-y-[2px] active:shadow-none disabled:opacity-40"
        >
          Start exam →
        </button>
      </div>
      <p className="mt-3 text-sm text-moss">
        Your teacher shares a 6-letter code before the exam.{" "}
        <span className="font-semibold text-ink">
          Trying it out? Use the sample code <button type="button" className="rounded border border-ink/30 bg-sun px-1.5 font-mono font-bold" onClick={() => setCode("SPEAK1")}>SPEAK1</button>.
        </span>
      </p>
    </form>
  );
}
