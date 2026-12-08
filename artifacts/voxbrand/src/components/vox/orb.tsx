import { useEffect, useRef, type MutableRefObject } from "react";

export type OrbState = "idle" | "listening" | "processing" | "thinking" | "speaking" | "error";

export function Orb({ state, size = 260, levelRef }: { state: OrbState; size?: number; levelRef?: MutableRefObject<number> }) {
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (state !== "listening" || !levelRef) {
      if (bodyRef.current) bodyRef.current.style.transform = "";
      return;
    }
    let raf = 0;
    let smooth = 0;
    const loop = () => {
      smooth += ((levelRef.current ?? 0) - smooth) * 0.25;
      if (bodyRef.current) bodyRef.current.style.transform = `scale(${1 + smooth * 0.14})`;
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [state, levelRef]);

  return (
    <div className="orb" data-state={state} style={{ ["--orb-size" as string]: `${size}px` }} data-testid="status-orb" aria-label={`Assistant is ${state}`}>
      <div className="orb-halo" />
      <div className="orb-ring" />
      <div className="orb-ring r2" />
      <div className="orb-ring r3" />
      <div className="orb-body" ref={bodyRef}>
        <div className="orb-blob b1" />
        <div className="orb-blob b2" />
        <div className="orb-gloss" />
      </div>
    </div>
  );
}

export function Waveform({ state, levelRef, className = "" }: { state: OrbState; levelRef?: MutableRefObject<number>; className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    const N = 48;
    const hist = new Array(N).fill(0);
    let raf = 0;
    let t = 0;
    const color = getComputedStyle(document.documentElement).getPropertyValue("--primary").trim();
    const draw = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = c.clientWidth;
      const h = c.clientHeight;
      if (c.width !== w * dpr) {
        c.width = w * dpr;
        c.height = h * dpr;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      t += 1;
      let v = 0.04;
      if (state === "listening") v = Math.max(0.05, levelRef?.current ?? 0);
      else if (state === "speaking") v = 0.25 + 0.35 * Math.abs(Math.sin(t / 7) * Math.cos(t / 13)) + Math.random() * 0.15;
      else if (state === "thinking") v = 0.08 + 0.06 * Math.sin(t / 6);
      if (t % 2 === 0) {
        hist.shift();
        hist.push(v);
      }
      const gap = w / N;
      for (let i = 0; i < N; i++) {
        const a = hist[i];
        const bh = Math.max(3, a * h * 0.95);
        const x = i * gap + gap / 2;
        ctx.globalAlpha = 0.25 + (i / N) * 0.75;
        ctx.fillStyle = `hsl(${color})`;
        const bw = Math.max(2, gap * 0.45);
        ctx.beginPath();
        ctx.roundRect(x - bw / 2, h / 2 - bh / 2, bw, bh, bw / 2);
        ctx.fill();
      }
      raf = requestAnimationFrame(draw);
    };
    draw();
    return () => cancelAnimationFrame(raf);
  }, [state, levelRef]);
  return <canvas ref={ref} className={`h-12 w-full ${className}`} data-testid="canvas-waveform" aria-hidden />;
}
