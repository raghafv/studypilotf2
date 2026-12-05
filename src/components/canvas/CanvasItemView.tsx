import { useEffect, useRef, useState } from "react";
import { Lightbulb, RotateCw, Trash2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCanvasImageUrl, type CanvasItem } from "@/lib/canvas";

const STICKY_BG: Record<string, string> = {
  yellow: "bg-amber-200/90 text-neutral-900",
  pink: "bg-pink-200/90 text-neutral-900",
  blue: "bg-sky-200/90 text-neutral-900",
  green: "bg-emerald-200/90 text-neutral-900",
  violet: "bg-violet-200/90 text-neutral-900",
};

type Props = {
  item: CanvasItem;
  scale: number;
  selected: boolean;
  onSelect: () => void;
  onPatch: (patch: Partial<CanvasItem>) => void;
  onCommit: (patch: Partial<CanvasItem>) => void;
  onDelete: () => void;
};

export function CanvasItemView({ item, scale, selected, onSelect, onPatch, onCommit, onDelete }: Props) {
  const url = useCanvasImageUrl(item.image_path);
  const [editing, setEditing] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [draft, setDraft] = useState(item.text_content);
  const [hintDraft, setHintDraft] = useState(item.hint);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => setDraft(item.text_content), [item.text_content]);
  useEffect(() => setHintDraft(item.hint), [item.hint]);

  function startDrag(e: React.PointerEvent, mode: "move" | "resize" | "rotate") {
    if (editing) return;
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    onSelect();
    const start = { x: e.clientX, y: e.clientY };
    const origin = { x: item.x, y: item.y, w: item.width, h: item.height, r: item.rotation };
    const centre = box.current?.getBoundingClientRect();
    const cx = centre ? centre.left + centre.width / 2 : 0;
    const cy = centre ? centre.top + centre.height / 2 : 0;
    let latest: Partial<CanvasItem> = {};

    const move = (ev: PointerEvent) => {
      const dx = (ev.clientX - start.x) / scale;
      const dy = (ev.clientY - start.y) / scale;
      if (mode === "move") latest = { x: origin.x + dx, y: origin.y + dy };
      else if (mode === "resize") {
        const ratio = origin.h / origin.w;
        const w = Math.max(80, origin.w + dx);
        latest = { width: w, height: ev.shiftKey ? w * ratio : Math.max(60, origin.h + dy) };
      } else {
        const angle = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90;
        latest = { rotation: ev.shiftKey ? Math.round(angle / 15) * 15 : Math.round(angle) };
      }
      onPatch(latest);
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      if (Object.keys(latest).length) onCommit(latest);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  const showBack = item.is_flashcard && flipped;

  return (
    <div
      ref={box}
      className={cn(
        "group absolute select-none rounded-xl shadow-lg transition-shadow",
        selected ? "ring-2 ring-primary" : "ring-1 ring-border/60",
      )}
      style={{
        left: item.x,
        top: item.y,
        width: item.width,
        height: item.height,
        transform: `rotate(${item.rotation}deg)`,
        zIndex: item.z_index + 1,
      }}
      onPointerDown={(e) => startDrag(e, "move")}
      onDoubleClick={() => {
        if (item.kind === "image") {
          if (item.is_flashcard) setFlipped((f) => !f);
        } else setEditing(true);
      }}
    >
      {showBack ? (
        <div className="flex h-full w-full flex-col rounded-xl bg-card p-3 text-sm">
          <p className="mb-1 text-[10px] uppercase tracking-widest text-muted-foreground">Hint / solution</p>
          <textarea
            value={hintDraft}
            onChange={(e) => setHintDraft(e.target.value)}
            onPointerDown={(e) => e.stopPropagation()}
            onBlur={() => onCommit({ hint: hintDraft })}
            placeholder="Write the solution or hint here…"
            className="h-full w-full resize-none bg-transparent outline-none"
          />
        </div>
      ) : item.kind === "image" ? (
        url ? (
          <img
            src={url}
            alt={item.text_content || "Pasted canvas image"}
            draggable={false}
            className="h-full w-full rounded-xl object-contain"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center rounded-xl bg-muted text-xs text-muted-foreground">
            Loading…
          </div>
        )
      ) : editing ? (
        <textarea
          autoFocus
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onPointerDown={(e) => e.stopPropagation()}
          onBlur={() => {
            setEditing(false);
            onCommit({ text_content: draft });
          }}
          className={cn(
            "h-full w-full resize-none rounded-xl p-3 text-sm outline-none",
            item.kind === "note" ? (STICKY_BG[item.color] ?? STICKY_BG["yellow"]) : "bg-card text-foreground",
          )}
        />
      ) : (
        <div
          className={cn(
            "h-full w-full overflow-hidden whitespace-pre-wrap rounded-xl p-3 text-sm",
            item.kind === "note" ? (STICKY_BG[item.color] ?? STICKY_BG["yellow"]) : "bg-card text-foreground",
          )}
        >
          {item.text_content || <span className="opacity-50">Double-click to write…</span>}
        </div>
      )}

      {item.is_flashcard ? (
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => setFlipped((f) => !f)}
          title="Flip flashcard"
          className="absolute -top-3 -left-3 rounded-full bg-primary p-1.5 text-primary-foreground shadow"
        >
          <Lightbulb className="size-3.5" />
        </button>
      ) : null}

      {selected ? (
        <>
          <button
            onPointerDown={(e) => startDrag(e, "rotate")}
            title="Rotate"
            className="absolute -top-8 left-1/2 -translate-x-1/2 cursor-grab rounded-full bg-secondary p-1.5 text-secondary-foreground shadow"
          >
            <RotateCw className="size-3.5" />
          </button>
          <button
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onDelete}
            title="Delete"
            className="absolute -top-3 -right-3 rounded-full bg-destructive p-1.5 text-destructive-foreground shadow"
          >
            <Trash2 className="size-3.5" />
          </button>
          <div
            onPointerDown={(e) => startDrag(e, "resize")}
            title="Resize (hold shift to keep ratio)"
            className="absolute -bottom-2 -right-2 size-4 cursor-nwse-resize rounded-sm border-2 border-primary bg-background"
          />
        </>
      ) : null}
    </div>
  );
}
