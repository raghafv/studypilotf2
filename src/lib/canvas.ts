/**
 * Canvas data layer: boards (grouped by category), items placed on a board and
 * pasted images kept in the private `canvas` storage bucket.
 */
import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type CanvasBoard = Database["public"]["Tables"]["canvas_boards"]["Row"];
export type CanvasItem = Database["public"]["Tables"]["canvas_items"]["Row"];
export type CanvasItemInsert = Database["public"]["Tables"]["canvas_items"]["Insert"];

export const STICKY_COLORS = ["yellow", "pink", "blue", "green", "violet"] as const;
export type StickyColor = (typeof STICKY_COLORS)[number];

async function uid() {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

export function useCanvasBoards() {
  return useQuery({
    queryKey: ["canvas_boards"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("canvas_boards")
        .select("*")
        .order("created_at", { ascending: true });
      if (error) throw error;
      return data as CanvasBoard[];
    },
  });
}

export function useCreateBoard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { name: string; category: string }) => {
      const user_id = await uid();
      if (!user_id) throw new Error("Not signed in");
      const { data, error } = await supabase
        .from("canvas_boards")
        .insert({ user_id, name: input.name, category: input.category || "General" })
        .select("*")
        .single();
      if (error) throw error;
      return data as CanvasBoard;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["canvas_boards"] }),
  });
}

export function useUpdateBoard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string; name?: string; category?: string }) => {
      const { id, ...patch } = input;
      const { error } = await supabase.from("canvas_boards").update(patch).eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["canvas_boards"] }),
  });
}

export function useDeleteBoard() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("canvas_boards").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["canvas_boards"] }),
  });
}

export function useCanvasItems(boardId: string | null) {
  return useQuery({
    queryKey: ["canvas_items", boardId],
    enabled: !!boardId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("canvas_items")
        .select("*")
        .eq("board_id", boardId!)
        .order("z_index", { ascending: true });
      if (error) throw error;
      return data as CanvasItem[];
    },
  });
}

export function useCreateItem(boardId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: Partial<CanvasItemInsert>) => {
      const user_id = await uid();
      if (!user_id || !boardId) throw new Error("No board");
      const { data, error } = await supabase
        .from("canvas_items")
        .insert({ ...input, user_id, board_id: boardId } as CanvasItemInsert)
        .select("*")
        .single();
      if (error) throw error;
      return data as CanvasItem;
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["canvas_items", boardId] }),
  });
}

/** Optimistic patch, canvas dragging must feel instant, the write follows. */
export function useUpdateItem(boardId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (input: { id: string } & Partial<CanvasItem>) => {
      const { id, ...patch } = input;
      const { error } = await supabase.from("canvas_items").update(patch).eq("id", id);
      if (error) throw error;
    },
    onMutate: async (input) => {
      const key = ["canvas_items", boardId];
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<CanvasItem[]>(key);
      qc.setQueryData<CanvasItem[]>(key, (old) =>
        (old ?? []).map((it) => (it.id === input.id ? { ...it, ...input } : it)),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(["canvas_items", boardId], ctx.prev);
    },
  });
}

export function useDeleteItem(boardId: string | null) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (item: CanvasItem) => {
      const { error } = await supabase.from("canvas_items").delete().eq("id", item.id);
      if (error) throw error;
      if (item.image_path) await supabase.storage.from("canvas").remove([item.image_path]);
    },
    onSuccess: () => void qc.invalidateQueries({ queryKey: ["canvas_items", boardId] }),
  });
}

export async function uploadCanvasImage(file: Blob, ext = "png") {
  const user_id = await uid();
  if (!user_id) throw new Error("Not signed in");
  const path = `${user_id}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from("canvas").upload(path, file, {
    contentType: file.type || `image/${ext}`,
    upsert: false,
  });
  if (error) throw error;
  return path;
}

export async function downloadCanvasImage(path: string) {
  const { data, error } = await supabase.storage.from("canvas").download(path);
  if (error || !data) throw error ?? new Error("Could not load canvas image");
  return data;
}

export function useCanvasImageUrl(path: string | null) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    let signedOut = false;
    let objectUrl: string | null = null;
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        signedOut = true;
        if (objectUrl) URL.revokeObjectURL(objectUrl);
        objectUrl = null;
        setUrl(null);
      }
    });

    if (!path) {
      setUrl(null);
      return () => subscription.unsubscribe();
    }

    setUrl(null);
    downloadCanvasImage(path)
      .then((blob) => {
        if (!alive || signedOut) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => alive && setUrl(null));
    return () => {
      alive = false;
      subscription.unsubscribe();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);
  return url;
}

export function readImageSize(source: Blob | string) {
  return new Promise<{ w: number; h: number }>((resolve) => {
    const img = new Image();
    const url = typeof source === "string" ? source : URL.createObjectURL(source);
    const objectUrl = typeof source === "string" ? null : url;
    const cleanup = () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
    img.onload = () => {
      cleanup();
      resolve({ w: img.naturalWidth, h: img.naturalHeight });
    };
    img.onerror = () => {
      cleanup();
      resolve({ w: 320, h: 240 });
    };
    img.src = url;
  });
}
