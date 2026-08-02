import bundledWordlist from "./big_DOWL.txt?raw";
import { fromText, type Lexicon } from "./lexicon";

export const LEXICON_BUCKET = "lexicon";

let bundledLexicon: Lexicon | null = null;
let cachedVersionId: string | null = null;
let cachedLexicon: Lexicon | null = null;

export function getBundledLexicon(): Lexicon {
  if (!bundledLexicon) bundledLexicon = fromText(bundledWordlist);
  return bundledLexicon;
}

export interface ActiveLexicon {
  lexicon: Lexicon;
  source: "uploaded" | "bundled";
  label: string;
}

/**
 * Returns the lexicon marked active in the database, falling back to the
 * wordlist bundled with the app (big_DOWL.txt).
 */
export async function getActiveLexicon(): Promise<ActiveLexicon> {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: version, error } = await supabaseAdmin
      .from("lexicon_versions")
      .select("id, storage_path, original_filename")
      .eq("is_active", true)
      .maybeSingle();

    if (error || !version) {
      return { lexicon: getBundledLexicon(), source: "bundled", label: "big_DOWL.txt (incluido)" };
    }

    if (cachedVersionId === version.id && cachedLexicon) {
      return { lexicon: cachedLexicon, source: "uploaded", label: version.original_filename };
    }

    const { data: file, error: downloadError } = await supabaseAdmin.storage
      .from(LEXICON_BUCKET)
      .download(version.storage_path);

    if (downloadError || !file) {
      return { lexicon: getBundledLexicon(), source: "bundled", label: "big_DOWL.txt (incluido)" };
    }

    const text = await file.text();
    cachedLexicon = fromText(text);
    cachedVersionId = version.id;
    return { lexicon: cachedLexicon, source: "uploaded", label: version.original_filename };
  } catch (caught) {
    console.error("No se pudo cargar el léxicon subido:", caught);
    return { lexicon: getBundledLexicon(), source: "bundled", label: "big_DOWL.txt (incluido)" };
  }
}
