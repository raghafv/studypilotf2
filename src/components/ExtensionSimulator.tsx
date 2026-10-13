import { useEffect, useRef, useState } from "react";

const LIMIT = 90; // seconds in the demo budget

function detectBrowser(): "firefox" | "chromium" | null {
  if (typeof navigator === "undefined") return null;
  return /firefox/i.test(navigator.userAgent) ? "firefox" : "chromium";
}

export function ExtensionSimulator() {
  const [left, setLeft] = useState(LIMIT);
  const [running, setRunning] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [pos, setPos] = useState({ x: 16, y: 16 });
  const [browser, setBrowser] = useState<"firefox" | "chromium" | null>(null);
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<{ dx: number; dy: number } | null>(null);

  useEffect(() => setBrowser(detectBrowser()), []);
  useEffect(() => {
    if (!running || left <= 0) return;
    const id = setInterval(() => setLeft((s) => Math.max(0, s - 1)), 100);
    return () => clearInterval(id);
  }, [running, left]);

  const ratio = left / LIMIT;
  const hue = Math.round(212 * Math.max(0, (ratio - 0.07) / 0.93)); // blue → red
  const color = `hsl(${hue} 90% 56%)`;
  const blocked = left <= 0;

  const onDown = (e: React.PointerEvent) => {
    const r = frame.current!.getBoundingClientRect();
    drag.current = { dx: e.clientX - r.left - pos.x, dy: e.clientY - r.top - pos.y };
    (e.target as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    const r = frame.current!.getBoundingClientRect();
    setPos({
      x: Math.min(Math.max(0, e.clientX - r.left - drag.current.dx), r.width - 60),
      y: Math.min(Math.max(0, e.clientY - r.top - drag.current.dy), r.height - 40),
    });
  };

  return (
    <div className="grid items-center gap-10 lg:grid-cols-[1.2fr_1fr]">
      <div ref={frame} className="panel relative h-80 overflow-hidden select-none" aria-label="Extension demo">
        <div className="flex items-center gap-2 border-b border-border px-4 py-3">
          <span className="h-2.5 w-2.5 rounded-full bg-muted" />
          <span className="h-2.5 w-2.5 rounded-full bg-muted" />
          <span className="h-2.5 w-2.5 rounded-full bg-muted" />
          <span className="ml-3 rounded-full bg-accent px-3 py-1 text-xs text-muted-foreground">youtube.com</span>
        </div>
        {blocked ? (
          <div className="flex h-[calc(100%-45px)] flex-col items-center justify-center gap-3 text-center">
            <span className="text-4xl">🔒</span>
            <p className="font-display text-xl font-semibold">Time's up for today</p>
            <p className="text-sm text-muted-foreground">Limits refresh at 11:59 PM IST. Back to work.</p>
            <button onClick={() => { setLeft(LIMIT); setRunning(false); }} className="mt-2 rounded-full border border-border px-4 py-2 text-xs hover:bg-accent">
              Replay demo
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3 p-5 opacity-60">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="aspect-video rounded-xl bg-accent" />
            ))}
          </div>
        )}
        {!blocked && (
          <div
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={() => (drag.current = null)}
            onDoubleClick={() => setCollapsed((c) => !c)}
            style={{ left: pos.x, top: pos.y + 45, borderColor: color, boxShadow: `0 0 24px -6px ${color}` }}
            className="absolute cursor-grab touch-none border bg-card/90 backdrop-blur-xl transition-[border-color,box-shadow] duration-1000 active:cursor-grabbing rounded-2xl"
          >
            {collapsed ? (
              <span className="m-2 block h-4 w-4 rounded-full" style={{ background: color }} />
            ) : (
              <div className="px-4 py-2 font-display text-sm tabular-nums">
                <span className="text-muted-foreground">Left </span>
                {Math.floor(left / 60)}m {String(left % 60).padStart(2, "0")}s
              </div>
            )}
          </div>
        )}
      </div>

      <div>
        <p className="section-label">The extension</p>
        <h2 className="mt-4 font-display text-4xl leading-tight font-semibold tracking-tight">Try it right here.</h2>
        <p className="mt-5 text-muted-foreground">
          Give a site a daily budget. A small timer floats on the page, slowly shifting from blue to red. Drag it anywhere, double-click to shrink it to a dot. When it hits zero, the site closes until reset.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <button
            onClick={() => setRunning((r) => !r)}
            className="inline-flex h-12 items-center rounded-full bg-primary px-7 text-sm font-medium text-primary-foreground hover:bg-primary/88"
          >
            {running ? "Pause demo" : "Run the countdown"}
          </button>
          <a
            href="#get-started"
            className="inline-flex h-12 items-center rounded-full border border-border-strong px-7 text-sm font-medium hover:bg-accent"
          >
            {browser === "firefox" ? "Get it for Firefox" : "Get it for Chrome, Edge or Brave"}
          </a>
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          {browser === "firefox"
            ? "Firefox detected: sign in, open Extension, and download the Firefox build."
            : "Sign in, open Extension, download the folder and load it from chrome://extensions."}
        </p>
      </div>
    </div>
  );
}
