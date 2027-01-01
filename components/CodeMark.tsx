"use client";
import { useEffect, useRef } from "react";

// The Beeper mark spelled out in receipt text that thins out and drifts away to the right: "leave no trace".
// Same art as the X header, drawn live so it stays sharp at any size.
const SRC = "RECEIPT STORED=FALSE LOG=NONE PROMPT=NULL CHAIN=XLAYER PROOF.OF.BILL BURNER.SESSION BASE.URL=USEBEEPER.IO/V1 LIST=100.00 PAY=90.00 VERIFY() ROOT=0X41BE07D2 SIG=0X9F3CA71E OKB ORDER.FILL ";
const RECTS: [number, number, number, number][] = [[0, 0, 18, 6.6], [0, 0, 8, 45.6], [0, 39, 18, 6.6], [53, 0, 18, 6.6], [63, 0, 8, 45.6], [53, 39, 18, 6.6]];
const SQUARES: [number, number][] = [[15.5, 15.6], [38, 15.6]];

export default function CodeMark({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const draw = () => {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr; canvas.height = h * dpr;
      const x = canvas.getContext("2d");
      if (!x) return;
      x.setTransform(dpr, 0, 0, dpr, 0, 0);
      x.clearRect(0, 0, w, h);
      // The mark takes the left 62% of the box; the rest is where its characters drift off to.
      const s = (w * 0.62) / 71, oy = (h - 46 * s) / 2;
      const inRect = (px: number, py: number, [a, b, rw, rh]: [number, number, number, number]) => px >= a * s && px < (a + rw) * s && py >= oy + b * s && py < oy + (b + rh) * s;
      const inSq = (px: number, py: number) => SQUARES.some(([a, b]) => inRect(px, py, [a, b, 17.6, 17]));
      const size = Math.max(6, s * 0.95), cw = size * 0.62, ch = size * 0.92;
      let seed = 11;
      const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const start = 54 * s, end = 71 * s, far = w;
      let k = 0;
      for (let py = oy; py < oy + 46 * s; py += ch) {
        for (let px = 0; px < end; px += cw) {
          const c = SRC[k++ % SRC.length];
          const sq = inSq(px, py);
          if (!sq && !RECTS.some((q) => inRect(px, py, q))) continue;
          const t = Math.max(0, (px - start) / (end - start));
          if (r() < t * 0.55) continue;
          let dx = 0, a = 0.72 + 0.28 * r();
          if (r() < t * 0.6) { dx = Math.pow(r(), 2) * (far - px) * t; a *= 1 - dx / (far - px + 1); }
          x.fillStyle = `rgba(237,237,237,${a.toFixed(2)})`;
          x.font = `${sq || r() < 0.08 ? 700 : 500} ${size}px ${getComputedStyle(document.body).getPropertyValue("--font-mono-ui") || "monospace"}, monospace`;
          x.fillText(c, px + dx, py + ch);
        }
      }
    };
    document.fonts?.ready.then(draw);
    draw();
    const ro = new ResizeObserver(draw);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  return <canvas ref={ref} aria-hidden className={className} />;
}
