import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import {
  Download,
  FileText,
  Image as ImageIcon,
  Layers,
  Maximize2,
  Plus,
  StickyNote,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  readImageSize,
  downloadCanvasImage,
  uploadCanvasImage,
  useCanvasBoards,
  useCanvasItems,
  useCreateBoard,
  useCreateItem,
  useDeleteBoard,
  useDeleteItem,
  useUpdateItem,
  type CanvasItem,
} from "@/lib/canvas";
import { CanvasItemView } from "@/components/canvas/CanvasItemView";
import { exportBoardToPdf, PAGE_SIZES, type PageSizeId } from "@/lib/canvas-export";

export function CanvasWorkspace() {
  const { data: boards, isLoading } = useCanvasBoards();
  const createBoard = useCreateBoard();
  const deleteBoard = useDeleteBoard();
  const [boardId, setBoardId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("");

  const board = boards?.find((b) => b.id === boardId) ?? null;
  useEffect(() => {
    if (!boardId && boards?.length) setBoardId(boards[0]!.id);
  }, [boards, boardId]);

  const grouped = useMemo(() => {
    const map = new Map<string, typeof boards>();
    for (const b of boards ?? []) {
      const list = map.get(b.category) ?? [];
      list.push(b);
      map.set(b.category, list as typeof boards);
    }
    return [...map.entries()];
  }, [boards]);

  const { data: items } = useCanvasItems(boardId);
  const createItem = useCreateItem(boardId);
  const updateItem = useUpdateItem(boardId);
  const deleteItem = useDeleteItem(boardId);

  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState({ x: 0, y: 0, scale: 1 });
  const viewport = useRef<HTMLDivElement>(null);
  const [exporting, setExporting] = useState(false);
  const [pageSize, setPageSize] = useState<PageSizeId>("a4l");

  const topZ = (items ?? []).reduce((m, i) => Math.max(m, i.z_index), 0);

  const centreOfView = useCallback(() => {
    const rect = viewport.current?.getBoundingClientRect();
    const w = rect?.width ?? 800;
    const h = rect?.height ?? 600;
    return { x: (w / 2 - view.x) / view.scale, y: (h / 2 - view.y) / view.scale };
  }, [view]);

  const addNote = useCallback(
    (kind: "note" | "text") => {
      const c = centreOfView();
      createItem.mutate({
        kind,
        text_content: "",
        x: c.x - 110,
        y: c.y - 80,
        width: 220,
        height: 160,
        z_index: topZ + 1,
        color: "yellow",
      });
    },
    [centreOfView, createItem, topZ],
  );

  const addImageFile = useCallback(
    async (file: File | Blob) => {
      if (!boardId) return;
      try {
        const ext = (file as File).name?.split(".").pop()?.toLowerCase() || (file.type.split("/")[1] ?? "png");
        const path = await uploadCanvasImage(file, ext);
        const size = await readImageSize(await downloadCanvasImage(path));
        const max = 420;
        const ratio = size.h / size.w;
        const width = Math.min(max, size.w);
        const c = centreOfView();
        createItem.mutate({
          kind: "image",
          image_path: path,
          x: c.x - width / 2,
          y: c.y - (width * ratio) / 2,
          width,
          height: width * ratio,
          z_index: topZ + 1,
        });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Could not add that image");
      }
    },
    [boardId, centreOfView, createItem, topZ],
  );

  /** Ctrl+V anywhere on the page drops the clipboard onto the board. */
  useEffect(() => {
    if (!boardId) return;
    const onPaste = (e: ClipboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;
      const files = [...(e.clipboardData?.items ?? [])].filter((i) => i.type.startsWith("image/"));
      if (files.length) {
        e.preventDefault();
        for (const f of files) {
          const blob = f.getAsFile();
          if (blob) void addImageFile(blob);
        }
        return;
      }
      const text = e.clipboardData?.getData("text/plain")?.trim();
      if (text) {
        e.preventDefault();
        const c = centreOfView();
        createItem.mutate({
          kind: "text",
          text_content: text,
          x: c.x - 140,
          y: c.y - 90,
          width: 280,
          height: 180,
          z_index: topZ + 1,
        });
      }
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  }, [boardId, addImageFile, centreOfView, createItem, topZ]);

  /* Native, non-passive wheel listener: React's onWheel can't preventDefault,
     which would let the page scroll behind the board on pinch-zoom. */
  useEffect(() => {
    const el = viewport.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1;
      if (!e.ctrlKey && !e.metaKey) {
        setView((v) => ({ ...v, x: v.x - e.deltaX * unit, y: v.y - e.deltaY * unit }));
        return;
      }
      const rect = el.getBoundingClientRect();
      const mx = e.clientX - rect.left;
      const my = e.clientY - rect.top;
      setView((v) => {
        const scale = Math.min(3, Math.max(0.2, v.scale * Math.exp(-e.deltaY * unit * 0.0015)));
        const k = scale / v.scale;
        return { scale, x: mx - (mx - v.x) * k, y: my - (my - v.y) * k };
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [boardId]);

  function startPan(e: React.PointerEvent) {
    setSelected(null);
    const start = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
    const move = (ev: PointerEvent) =>
      setView((v) => ({ ...v, x: start.vx + (ev.clientX - start.x), y: start.vy + (ev.clientY - start.y) }));
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  function fitToContent() {
    const list = items ?? [];
    const rect = viewport.current?.getBoundingClientRect();
    if (!list.length || !rect) return setView({ x: 0, y: 0, scale: 1 });
    const minX = Math.min(...list.map((i) => i.x)) - 40;
    const minY = Math.min(...list.map((i) => i.y)) - 40;
    const maxX = Math.max(...list.map((i) => i.x + i.width)) + 40;
    const maxY = Math.max(...list.map((i) => i.y + i.height)) + 40;
    const scale = Math.min(2, Math.max(0.2, Math.min(rect.width / (maxX - minX), rect.height / (maxY - minY))));
    setView({ scale, x: -minX * scale, y: -minY * scale });
  }

  function focusItem(item: CanvasItem) {
    const rect = viewport.current?.getBoundingClientRect();
    if (!rect) return;
    setSelected(item.id);
    setView((v) => ({
      ...v,
      x: rect.width / 2 - (item.x + item.width / 2) * v.scale,
      y: rect.height / 2 - (item.y + item.height / 2) * v.scale,
    }));
  }

  async function runExport() {
    if (!board) return;
    setExporting(true);
    try {
      await exportBoardToPdf(board.name, items ?? [], pageSize);
      toast.success("PDF downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Export failed");
    } finally {
      setExporting(false);
    }
  }

  const selectedItem = (items ?? []).find((i) => i.id === selected) ?? null;

  return (
    <div className="grid h-full min-h-0 gap-4 lg:grid-cols-[260px_1fr]">
      {/* Sidebar: boards by category + outline of everything on the open board */}
      <aside className="hidden min-h-0 space-y-4 overflow-y-auto rounded-2xl border border-border bg-card/60 p-3 lg:block">
        <div>
          <p className="section-label">Boards</p>
          <div className="mt-2 space-y-3">
            {isLoading ? <p className="text-xs text-muted-foreground">Loading…</p> : null}
            {grouped.map(([category, list]) => (
              <div key={category}>
                <p className="text-[10px] uppercase tracking-widest text-muted-foreground">{category}</p>
                <div className="mt-1 space-y-1">
                  {(list ?? []).map((b) => (
                    <div key={b.id} className="group flex items-center gap-1">
                      <button
                        onClick={() => {
                          setBoardId(b.id);
                          setSelected(null);
                        }}
                        className={cn(
                          "flex-1 truncate rounded-md px-2 py-1.5 text-left text-sm transition-colors",
                          b.id === boardId ? "bg-primary text-primary-foreground" : "hover:bg-accent",
                        )}
                      >
                        {b.name}
                      </button>
                      <button
                        title="Delete board"
                        onClick={() => {
                          if (!confirm(`Delete "${b.name}" and everything on it?`)) return;
                          deleteBoard.mutate(b.id, {
                            onSuccess: () => b.id === boardId && setBoardId(null),
                          });
                        }}
                        className="opacity-0 transition-opacity group-hover:opacity-100"
                      >
                        <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>

          <form
            className="mt-3 space-y-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (!newName.trim()) return;
              createBoard.mutate(
                { name: newName.trim(), category: newCategory.trim() || "General" },
                {
                  onSuccess: (b) => {
                    setBoardId(b.id);
                    setNewName("");
                  },
                },
              );
            }}
          >
            <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New board name" />
            <Input
              value={newCategory}
              onChange={(e) => setNewCategory(e.target.value)}
              placeholder="Category (chapter / subject)"
            />
            <Button type="submit" size="sm" className="w-full">
              <Plus className="mr-1 size-4" /> Add board
            </Button>
          </form>
        </div>

        <div>
          <p className="section-label flex items-center gap-1">
            <Layers className="size-3.5" /> On this board
          </p>
          <div className="mt-2 max-h-72 space-y-1 overflow-y-auto">
            {(items ?? []).length === 0 ? (
              <p className="text-xs text-muted-foreground">Nothing yet, paste an image or add a note.</p>
            ) : null}
            {(items ?? []).map((it) => (
              <button
                key={it.id}
                onClick={() => focusItem(it)}
                className={cn(
                  "flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent",
                  it.id === selected && "bg-accent",
                )}
              >
                {it.kind === "image" ? <ImageIcon className="size-3.5 shrink-0" /> : it.kind === "note" ? <StickyNote className="size-3.5 shrink-0" /> : <FileText className="size-3.5 shrink-0" />}
                <span className="truncate">
                  {it.kind === "image" ? (it.text_content || "Image") : it.text_content || "Empty note"}
                </span>
                {it.is_flashcard ? <span className="ml-auto text-[10px] text-primary">card</span> : null}
              </button>
            ))}
          </div>
        </div>
      </aside>

      <section className="flex min-h-0 flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card/60 p-2">
          <Button size="sm" variant="secondary" onClick={() => addNote("note")} disabled={!boardId}>
            <StickyNote className="mr-1 size-4" /> Sticky
          </Button>
          <Button size="sm" variant="secondary" onClick={() => addNote("text")} disabled={!boardId}>
            <FileText className="mr-1 size-4" /> Text
          </Button>
          <label className="inline-flex">
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                for (const f of Array.from(e.target.files ?? [])) void addImageFile(f);
                e.target.value = "";
              }}
            />
            <span
              className={cn(
                "inline-flex h-8 cursor-pointer items-center rounded-md bg-secondary px-3 text-sm font-medium text-secondary-foreground",
                !boardId && "pointer-events-none opacity-50",
              )}
            >
              <ImageIcon className="mr-1 size-4" /> Image
            </span>
          </label>

          <div className="ml-auto flex items-center gap-1">
            <Button size="icon" variant="ghost" onClick={() => setView((v) => ({ ...v, scale: Math.max(0.2, v.scale * 0.9) }))}>
              <ZoomOut className="size-4" />
            </Button>
            <span className="w-12 text-center text-xs text-muted-foreground">{Math.round(view.scale * 100)}%</span>
            <Button size="icon" variant="ghost" onClick={() => setView((v) => ({ ...v, scale: Math.min(3, v.scale * 1.1) }))}>
              <ZoomIn className="size-4" />
            </Button>
            <Button size="icon" variant="ghost" onClick={fitToContent} title="Fit to content">
              <Maximize2 className="size-4" />
            </Button>
            <Dialog>
              <DialogTrigger asChild>
                <Button size="sm" variant="outline" disabled={!boardId}>
                  <Download className="mr-1 size-4" /> Export
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Export board as PDF</DialogTitle>
                </DialogHeader>
                <Select value={pageSize} onValueChange={(v) => setPageSize(v as PageSizeId)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(PAGE_SIZES).map(([id, s]) => (
                      <SelectItem key={id} value={id}>
                        {s.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button onClick={runExport} disabled={exporting}>
                  {exporting ? "Rendering…" : "Download PDF"}
                </Button>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {selectedItem ? (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-border bg-card/60 p-2 text-xs">
            <span className="text-muted-foreground">Selected item</span>
            <Button
              size="sm"
              variant={selectedItem.is_flashcard ? "default" : "outline"}
              onClick={() => updateItem.mutate({ id: selectedItem.id, is_flashcard: !selectedItem.is_flashcard })}
            >
              {selectedItem.is_flashcard ? "Flashcard on" : "Make flashcard"}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => updateItem.mutate({ id: selectedItem.id, z_index: topZ + 1 })}
            >
              Bring to front
            </Button>
            {selectedItem.kind === "note" ? (
              <div className="flex items-center gap-1">
                {["yellow", "pink", "blue", "green", "violet"].map((c) => (
                  <button
                    key={c}
                    onClick={() => updateItem.mutate({ id: selectedItem.id, color: c })}
                    className={cn(
                      "size-5 rounded-full border",
                      c === "yellow" && "bg-amber-200",
                      c === "pink" && "bg-pink-200",
                      c === "blue" && "bg-sky-200",
                      c === "green" && "bg-emerald-200",
                      c === "violet" && "bg-violet-200",
                    )}
                  />
                ))}
              </div>
            ) : null}
            <span className="ml-auto text-muted-foreground">
              Double-click to {selectedItem.kind === "image" ? "flip a flashcard" : "edit text"}
            </span>
          </div>
        ) : null}

        <div
          ref={viewport}
          onPointerDown={startPan}
          className="relative min-h-0 flex-1 cursor-grab touch-none overflow-hidden rounded-2xl border border-border bg-[radial-gradient(circle,var(--color-border)_1px,transparent_1px)] [background-size:24px_24px]"
        >
          {!boardId ? (
            <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
              Create a board on the left to start.
            </div>
          ) : (
            <div
              className="absolute left-0 top-0 origin-top-left"
              style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.scale})` }}
            >
              {(items ?? []).map((item) => (
                <CanvasItemView
                  key={item.id}
                  item={item}
                  scale={view.scale}
                  selected={item.id === selected}
                  onSelect={() => setSelected(item.id)}
                  onPatch={(patch) => updateItem.mutate({ id: item.id, ...patch }, { onSuccess: () => {} })}
                  onCommit={(patch) => updateItem.mutate({ id: item.id, ...patch })}
                  onDelete={() => deleteItem.mutate(item)}
                />
              ))}
            </div>
          )}
        </div>
        <p className="shrink-0 text-xs text-muted-foreground">
          Paste with Ctrl/Cmd+V anywhere. Drag the background to pan, Ctrl/Cmd + scroll to zoom. Everything autosaves.
        </p>
      </section>
    </div>
  );
}
