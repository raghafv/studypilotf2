/** Render a canvas board into a PDF page of any size. */
import { jsPDF } from "jspdf";
import type { CanvasItem } from "@/lib/canvas";
import { downloadCanvasImage } from "@/lib/canvas";

export const PAGE_SIZES = {
  a4: { label: "A4 portrait", w: 595, h: 842 },
  a4l: { label: "A4 landscape", w: 842, h: 595 },
  letter: { label: "Letter", w: 612, h: 792 },
  a3: { label: "A3 portrait", w: 842, h: 1191 },
  fit: { label: "Fit to content", w: 0, h: 0 },
} as const;

export type PageSizeId = keyof typeof PAGE_SIZES;

const STICKY_HEX: Record<string, string> = {
  yellow: "#fde68a",
  pink: "#fbcfe8",
  blue: "#bfdbfe",
  green: "#bbf7d0",
  violet: "#ddd6fe",
};

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of paragraph.split(" ")) {
      const next = line ? `${line} ${word}` : word;
      if (ctx.measureText(next).width > maxWidth && line) {
        lines.push(line);
        line = word;
      } else {
        line = next;
      }
    }
    lines.push(line);
  }
  return lines;
}

function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

export async function exportBoardToPdf(
  boardName: string,
  items: CanvasItem[],
  sizeId: PageSizeId,
) {
  if (!items.length) throw new Error("Nothing on this board yet");

  const minX = Math.min(...items.map((i) => i.x)) - 40;
  const minY = Math.min(...items.map((i) => i.y)) - 40;
  const maxX = Math.max(...items.map((i) => i.x + i.width)) + 40;
  const maxY = Math.max(...items.map((i) => i.y + i.height)) + 40;
  const contentW = Math.max(1, maxX - minX);
  const contentH = Math.max(1, maxY - minY);

  const scale = 2;
  const surface = document.createElement("canvas");
  surface.width = Math.min(6000, contentW * scale);
  surface.height = Math.min(6000, contentH * scale);
  const ctx = surface.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  const s = surface.width / contentW;
  ctx.scale(s, s);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, contentW, contentH);

  for (const item of [...items].sort((a, b) => a.z_index - b.z_index)) {
    const x = item.x - minX;
    const y = item.y - minY;
    ctx.save();
    ctx.translate(x + item.width / 2, y + item.height / 2);
    ctx.rotate((item.rotation * Math.PI) / 180);
    ctx.translate(-item.width / 2, -item.height / 2);

    if (item.kind === "image" && item.image_path) {
      const objectUrl = URL.createObjectURL(await downloadCanvasImage(item.image_path));
      try {
        const img = await loadImage(objectUrl);
        if (img) ctx.drawImage(img, 0, 0, item.width, item.height);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } else {
      ctx.fillStyle = item.kind === "note" ? (STICKY_HEX[item.color] ?? "#fde68a") : "#ffffff";
      ctx.fillRect(0, 0, item.width, item.height);
      ctx.strokeStyle = "#d4d4d8";
      ctx.strokeRect(0, 0, item.width, item.height);
      ctx.fillStyle = "#111827";
      ctx.font = "16px sans-serif";
      ctx.textBaseline = "top";
      const lines = wrapText(ctx, item.text_content || "", item.width - 24);
      lines.forEach((line, i) => ctx.fillText(line, 12, 12 + i * 22));
    }
    ctx.restore();
  }

  const size = PAGE_SIZES[sizeId];
  const pageW = sizeId === "fit" ? Math.min(2000, contentW) : size.w;
  const pageH = sizeId === "fit" ? Math.min(2000, contentH) : size.h;
  const pdf = new jsPDF({ unit: "pt", format: [pageW, pageH], orientation: pageW > pageH ? "landscape" : "portrait" });

  const fit = Math.min((pageW - 32) / contentW, (pageH - 32) / contentH);
  const drawW = contentW * fit;
  const drawH = contentH * fit;
  pdf.addImage(
    surface.toDataURL("image/jpeg", 0.92),
    "JPEG",
    (pageW - drawW) / 2,
    (pageH - drawH) / 2,
    drawW,
    drawH,
  );
  pdf.save(`${boardName.replace(/[^\w-]+/g, "_") || "canvas"}.pdf`);
}
