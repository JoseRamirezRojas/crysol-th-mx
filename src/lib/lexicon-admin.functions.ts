import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const UploadInput = z.object({
  filename: z.string().trim().min(1).max(200),
  content: z.string().min(1).max(40_000_000),
});

const ActivateInput = z.object({ id: z.string().uuid() });

type AuthedContext = { supabase: any; userId: string };

async function isAdmin(context: AuthedContext): Promise<boolean> {
  const { data, error } = await context.supabase
    .from("user_roles")
    .select("id")
    .eq("user_id", context.userId)
    .eq("role", "admin")
    .maybeSingle();
  if (error) throw new Error(error.message);
  return Boolean(data);
}

async function assertAdmin(context: AuthedContext) {
  if (!(await isAdmin(context))) {
    throw new Error("Solo un administrador puede modificar el léxico.");
  }
}

/** Grants admin to the first signed-in user when no admin exists yet. */
export const claimAdminFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count, error } = await supabaseAdmin
      .from("user_roles")
      .select("id", { count: "exact", head: true })
      .eq("role", "admin");
    if (error) throw new Error(error.message);
    if ((count ?? 0) > 0) return { granted: false as const };

    const { error: insertError } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: context.userId, role: "admin" });
    if (insertError) throw new Error(insertError.message);
    return { granted: true as const };
  });

export const getAdminStatusFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await (context.supabase as any).rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    return { isAdmin: Boolean(data) };
  });

export const listLexiconsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context as never);
    const { listLexicons } = await import("./crossword/upload.server");
    return listLexicons();
  });

export const uploadLexiconFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => UploadInput.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as never);
    const { storeLexicon } = await import("./crossword/upload.server");
    return storeLexicon(data.filename, data.content, context.userId);
  });

export const activateLexiconFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: unknown) => ActivateInput.parse(data))
  .handler(async ({ data, context }) => {
    await assertAdmin(context as never);
    const { activateLexicon } = await import("./crossword/upload.server");
    return activateLexicon(data.id);
  });
