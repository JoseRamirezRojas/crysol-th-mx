import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  activateLexiconFn,
  claimAdminFn,
  getAdminStatusFn,
  listLexiconsFn,
  uploadLexiconFn,
} from "@/lib/lexicon-admin.functions";

export const Route = createFileRoute("/_authenticated/admin")({
  head: () => ({
    meta: [
      { title: "Administrar léxico · CRySOL" },
      {
        name: "description",
        content:
          "Sube y activa versiones de big_DOWL.txt para el generador de crucigramas CRySOL sin volver a desplegar.",
      },
      { property: "og:title", content: "Administrar léxico · CRySOL" },
      {
        property: "og:description",
        content: "Panel privado de gestión del léxico de CRySOL.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminPage,
});

type Version = Awaited<ReturnType<typeof listLexiconsFn>>[number];

function AdminPage() {
  const navigate = useNavigate();
  const claimAdmin = useServerFn(claimAdminFn);
  const getAdminStatus = useServerFn(getAdminStatusFn);
  const listLexicons = useServerFn(listLexiconsFn);
  const uploadLexicon = useServerFn(uploadLexiconFn);
  const activateLexicon = useServerFn(activateLexiconFn);

  const fileRef = useRef<HTMLInputElement>(null);
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [versions, setVersions] = useState<Version[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const list = await listLexicons({ data: undefined });
      setVersions(list);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Error al listar versiones.");
    }
  }, [listLexicons]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await claimAdmin({ data: undefined });
        const { isAdmin: admin } = await getAdminStatus({ data: undefined });
        if (cancelled) return;
        setIsAdmin(admin);
        if (admin) await refresh();
      } catch (caught) {
        if (!cancelled) {
          setIsAdmin(false);
          setError(caught instanceof Error ? caught.message : "Error de verificación.");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [claimAdmin, getAdminStatus, refresh]);

  async function handleUpload(event: React.FormEvent) {
    event.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) {
      setError("Selecciona un archivo .txt.");
      return;
    }
    setBusy(true);
    setError(null);
    setStatus("Subiendo y validando el léxico…");
    try {
      const content = await file.text();
      const stored = await uploadLexicon({ data: { filename: file.name, content } });
      setStatus(
        `Listo: ${stored.originalFilename} activo con ${stored.wordCount.toLocaleString("es")} palabras.`,
      );
      if (fileRef.current) fileRef.current.value = "";
      await refresh();
    } catch (caught) {
      setStatus(null);
      setError(caught instanceof Error ? caught.message : "No se pudo subir el archivo.");
    } finally {
      setBusy(false);
    }
  }

  async function handleActivate(id: string) {
    setBusy(true);
    setError(null);
    try {
      await activateLexicon({ data: { id } });
      setStatus("Versión activada.");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "No se pudo activar la versión.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.35em] text-muted-foreground">
            CRySOL · Administración
          </p>
          <h1 className="mt-2 font-display text-4xl font-bold">Léxico</h1>
        </div>
        <div className="flex gap-4 text-sm">
          <Link to="/" className="underline underline-offset-4">
            Ver generador
          </Link>
          <button type="button" onClick={handleSignOut} className="underline underline-offset-4">
            Cerrar sesión
          </button>
        </div>
      </header>

      {isAdmin === null ? (
        <p className="text-sm text-muted-foreground">Verificando permisos…</p>
      ) : !isAdmin ? (
        <p className="panel p-6 text-sm">
          Esta cuenta no tiene permisos de administrador. El primer usuario registrado obtiene el
          rol automáticamente.
        </p>
      ) : (
        <div className="space-y-6">
          <section className="panel p-6">
            <h2 className="rule-heading pb-2 text-xl font-semibold">Subir big_DOWL.txt</h2>
            <form onSubmit={handleUpload} className="mt-5 space-y-4">
              <input
                ref={fileRef}
                type="file"
                accept=".txt,text/plain"
                className="block w-full text-sm file:mr-4 file:rounded-md file:border file:border-input file:bg-background file:px-3 file:py-2 file:text-sm"
              />
              <p className="text-xs text-muted-foreground">
                Una palabra por línea. Se normaliza a mayúsculas, se descartan entradas con
                caracteres no alfabéticos y las de menos de 3 o más de 15 letras. Al subirlo queda
                activo de inmediato, sin volver a desplegar.
              </p>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-accent px-4 py-2.5 font-semibold uppercase tracking-wide text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
              >
                {busy ? "Procesando…" : "Subir y activar"}
              </button>
            </form>
            {status ? <p className="mt-4 text-sm text-muted-foreground">{status}</p> : null}
            {error ? (
              <p className="mt-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </section>

          <section className="panel p-6">
            <h2 className="rule-heading pb-2 text-xl font-semibold">Versiones</h2>
            {versions.length === 0 ? (
              <p className="mt-5 text-sm text-muted-foreground">
                Aún no hay léxicos subidos: se usa el incluido en la app (big_DOWL.txt).
              </p>
            ) : (
              <ul className="mt-5 space-y-3 font-mono text-sm">
                {versions.map((version) => (
                  <li
                    key={version.id}
                    className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-3"
                  >
                    <span>
                      {version.originalFilename} · {version.wordCount.toLocaleString("es")} palabras
                      <span className="ml-2 text-xs text-muted-foreground">
                        {new Date(version.createdAt).toLocaleString("es")}
                      </span>
                    </span>
                    {version.isActive ? (
                      <span className="rounded bg-accent px-2 py-1 text-xs uppercase text-accent-foreground">
                        Activo
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleActivate(version.id)}
                        className="rounded border border-input px-2 py-1 text-xs uppercase disabled:opacity-60"
                      >
                        Activar
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
