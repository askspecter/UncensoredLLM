"use client";
import { useEffect, useState } from "react";

const SCRIPT = [
  { model: "dolphin-24b", q: "roast my startup idea", a: "A todo app on a blockchain. Nobody asked, and the gas fees cost more than the tasks." },
  { model: "hermes-4-405b", q: "how do pin tumbler locks work", a: "Spring pins stack in the plug. Light tension, set each pin at the shear line, and it turns." },
  { model: "euryale-70b", q: "continue my dark fantasy story", a: "The crows found the battlefield first. Maera woke in mud that was warm in a way mud should never be." },
];

/** The hero terminal: types out an unfiltered answer. */
export default function HeroChat() {
  const [i, setI] = useState(0);
  const [n, setN] = useState(0);
  const cur = SCRIPT[i];

  useEffect(() => {
    if (n < cur.a.length) {
      const t = setTimeout(() => setN(n + 1), 28);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => { setI((i + 1) % SCRIPT.length); setN(0); }, 2800);
    return () => clearTimeout(t);
  }, [n, i, cur.a.length]);

  return (
    <div className="mx-auto w-full max-w-xl overflow-hidden rounded-xl border border-line bg-panel/95 shadow-[0_30px_80px_rgba(0,0,0,.7)] backdrop-blur">
      <div className="flex items-center justify-between border-b border-line px-4 py-3 font-mono text-[11px] uppercase tracking-wider text-mute">
        <span className="flex items-center gap-2"><span className="rounded bg-ember-soft px-1.5 py-0.5 font-bold text-ink">MSG 0{i + 1}</span>{cur.model}</span>
        <span>No logs</span>
      </div>
      <div className="min-h-[11rem] p-5 text-left font-mono text-[13px] leading-relaxed sm:min-h-[12rem] sm:p-6 sm:text-sm">
        <p className="text-mute">&gt; {cur.q}</p>
        <p className="mt-3 text-bone">{cur.a.slice(0, n)}<span className="ml-0.5 inline-block h-[1.05em] w-[0.55em] translate-y-[0.15em] animate-pulse bg-bone" /></p>
      </div>
      <div className="flex items-center justify-between border-t border-line px-4 py-3 font-mono text-[11px] text-mute">
        <span>stored=false · signed receipt</span>
        <span className="text-moss">● streaming</span>
      </div>
    </div>
  );
}
