import { LEXICON_BUCKET } from "./lexicon-store.server";

export interface StoredLexicon {
  id: string;
  originalFilename: string;
  wordCount: number;
  byteSize: number;
  createdAt: string;
}

/** Normalizes an uploaded wordlist: uppercase, letters only, deduped. */
export function normalizeWordlist(raw: string): string[] {
  const seen = new Set<string>();
  for (const line of raw.split(/\r?\n/)) {
    const word = line.trim().toUpperCase();
    if (word.length < 3 || word.length > 15) continue;
    if (!/^[A-ZÑ]+$/.test(word)) continue;
    seen.add(word);
  }
  return [...seen].sort();
}

export async function storeLexicon(
  filename: string,
  raw: string,
  userId: string,
): Promise<StoredLexicon> {
  const words = normalizeWordlist(raw);
  if (words.length < 100) {
    throw new Error(
      `El archivo solo contiene ${words.length} palabras válidas. Revisa que sea una lista de palabras (una por línea).`,
    );
  }

  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const content = words.join("\n");
  const storagePath = `${Date.now()}-${filename.replace(/[^\w.-]/g, "_")}`;

  const { error: uploadError } = await supabaseAdmin.storage
    .from(LEXICON_BUCKET)
    .upload(storagePath, new Blob([content], { type: "text/plain" }), {
      contentType: "text/plain; charset=utf-8",
      upsert: false,
    });
  if (uploadError) throw new Error(`No se pudo guardar el archivo: ${uploadError.message}`);

  await supabaseAdmin.from("lexicon_versions").update({ is_active: false }).eq("is_active", true);

  const { data, error } = await supabaseAdmin
    .from("lexicon_versions")
    .insert({
      storage_path: storagePath,
      original_filename: filename,
      word_count: words.length,
      byte_size: content.length,
      is_active: true,
      uploaded_by: userId,
    })
    .select("id, original_filename, word_count, byte_size, created_at")
    .single();

  if (error || !data) throw new Error(error?.message ?? "No se pudo registrar la versión.");

  return {
    id: data.id,
    originalFilename: data.original_filename,
    wordCount: data.word_count,
    byteSize: data.byte_size,
    createdAt: data.created_at,
  };
}

export async function listLexicons(): Promise<Array<StoredLexicon & { isActive: boolean }>> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data, error } = await supabaseAdmin
    .from("lexicon_versions")
    .select("id, original_filename, word_count, byte_size, created_at, is_active")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    originalFilename: row.original_filename,
    wordCount: row.word_count,
    byteSize: row.byte_size,
    createdAt: row.created_at,
    isActive: row.is_active,
  }));
}

export async function activateLexicon(id: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  await supabaseAdmin.from("lexicon_versions").update({ is_active: false }).eq("is_active", true);
  const { error } = await supabaseAdmin
    .from("lexicon_versions")
    .update({ is_active: true })
    .eq("id", id);
  if (error) throw new Error(error.message);
  return { ok: true as const };
}
