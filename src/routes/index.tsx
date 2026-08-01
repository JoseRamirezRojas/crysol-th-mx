import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import { generateCluesFn, generateCrosswordFn } from "@/lib/crossword.functions";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CRySOL · Generador de crucigramas crípticos en español" },
      {
        name: "description",
        content:
          "Genera crucigramas simétricos en español con relleno por Trie y pistas crípticas escritas por IA, editables al instante.",
      },
      { property: "og:title", content: "CRySOL · Generador de crucigramas crípticos" },
      {
        property: "og:description",
        content:
          "Motor de relleno con Trie y pistas crípticas en español generadas por IA, editables en el navegador.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

type CrosswordResult = Awaited<ReturnType<typeof generateCrosswordFn>>;
type Entry = CrosswordResult["entries"][number];

function Index() {
  const generateCrossword = useServerFn(generateCrosswordFn);
  const generateClues = useServerFn(generateCluesFn);

  const [seedWord, setSeedWord] = useState("DISCIPLINA");
  const [gridSize, setGridSize] = useState(11);
  const [result, setResult] = useState<CrosswordResult | null>(null);
  const [clues, setClues] = useState<Record<number, string>>({});
  const [status, setStatus] = useState<"idle" | "grid" | "clues">("idle");
  const [error, setError] = useState<string | null>(null);

  const numbersByCell = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of result?.entries ?? []) {
      const key = `${entry.row}-${entry.col}`;
      if (!map.has(key)) map.set(key, entry.number);
    }
    return map;
  }, [result]);

  const horizontals = (result?.entries ?? []).filter((entry) => entry.direction === "H");
  const verticals = (result?.entries ?? []).filter((entry) => entry.direction === "V");

  async function handleGenerate(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setResult(null);
    setClues({});
    setStatus("grid");

    try {
      const grid = await generateCrossword({
        data: { seedWord: seedWord.trim(), gridSize },
      });
      setResult(grid);
      setStatus("clues");

      const words = grid.entries.map((entry) => entry.word);
      const generated = await generateClues({ data: { words } });
      const byIndex: Record<number, string> = {};
      for (const entry of grid.entries) {
        byIndex[entry.index] = generated[entry.word] ?? `(${entry.length})`;
      }
      setClues(byIndex);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Error inesperado.");
    } finally {
      setStatus("idle");
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <header className="mb-8 text-center">
        <p className="font-mono text-xs uppercase tracking-[0.35em] text-muted-foreground">
          Edición diaria · Motor Trie + IA
        </p>
        <h1 className="mt-3 font-display text-5xl font-bold tracking-tight sm:text-6xl">CRySOL</h1>
        <p className="mt-3 text-muted-foreground">
          Generador inteligente de crucigramas con pistas crípticas en español
        </p>
        <Link
          to="/admin"
          className="mt-3 inline-block text-xs uppercase tracking-wide text-muted-foreground underline underline-offset-4"
        >
          Administrar léxico
        </Link>
      </header>


      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <section className="panel h-fit p-6">
          <h2 className="rule-heading pb-2 text-xl font-semibold">Configuración</h2>

          <form onSubmit={handleGenerate} className="mt-5 space-y-5">
            <div>
              <label
                htmlFor="size"
                className="mb-1.5 block text-sm font-semibold uppercase tracking-wide"
              >
                Tamaño del crucigrama
              </label>
              <input
                id="size"
                type="number"
                min={3}
                max={15}
                value={gridSize}
                onChange={(event) => setGridSize(Number(event.target.value))}
                className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono outline-none focus:border-ring focus:ring-2 focus:ring-ring/30"
              />
              <p className="mt-1 text-xs text-muted-foreground">Entre 3 y 15 casillas por lado.</p>
            </div>

            <div>
              <label
                htmlFor="seed"
                className="mb-1.5 block text-sm font-semibold uppercase tracking-wide"
              >
                Palabra semilla
              </label>
              <input
                id="seed"
                value={seedWord}
                onChange={(event) => setSeedWord(event.target.value.toUpperCase())}
                className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono uppercase tracking-widest outline-none focus:border-ring focus:ring-2 focus:ring-ring/30"
              />
              <p className="mt-1 text-xs text-muted-foreground">
                Debe medir entre {gridSize - 2} y {gridSize} letras.
              </p>
            </div>

            <button
              type="submit"
              disabled={status !== "idle"}
              className="w-full rounded-md bg-accent px-4 py-3 font-semibold uppercase tracking-wide text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {status === "grid"
                ? "Generando grilla…"
                : status === "clues"
                  ? "Redactando pistas…"
                  : "Generar crucigrama"}
            </button>
          </form>

          {error ? (
            <p className="mt-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}

          {result ? (
            <dl className="mt-6 grid grid-cols-2 gap-3 border-t border-border pt-5 font-mono text-sm">
              <Metric label="Relleno" value={`${(result.fillRatio * 100).toFixed(1)} %`} />
              <Metric label="Iteraciones" value={String(result.iterations)} />
              <Metric label="Casillas negras" value={`${result.metrics.blackPercentage.toFixed(1)} %`} />
              <Metric label="Tiempo grilla" value={`${result.elapsedMs} ms`} />
            </dl>
          ) : null}
        </section>

        <section className="space-y-6">
          <div className="panel p-6">
            <h2 className="rule-heading pb-2 text-xl font-semibold">Grilla</h2>
            {result ? (
              <div className="mt-5 overflow-x-auto">
                <div
                  className="mx-auto grid w-fit border border-foreground"
                  style={{ gridTemplateColumns: `repeat(${result.grid.length}, minmax(0, 1fr))` }}
                >
                  {result.grid.map((row, r) =>
                    row.map((cell, c) => {
                      const number = numbersByCell.get(`${r}-${c}`);
                      const isBlock = cell === "#";
                      return (
                        <div
                          key={`${r}-${c}`}
                          className={`relative flex h-9 w-9 items-center justify-center border border-border font-mono text-sm font-semibold uppercase sm:h-10 sm:w-10 ${
                            isBlock ? "bg-foreground" : "bg-card"
                          }`}
                        >
                          {!isBlock && number ? (
                            <span className="absolute left-0.5 top-0 text-[9px] font-normal text-muted-foreground">
                              {number}
                            </span>
                          ) : null}
                          {isBlock ? "" : cell.trim()}
                        </div>
                      );
                    }),
                  )}
                </div>
              </div>
            ) : (
              <p className="mt-5 text-sm text-muted-foreground">
                Configura el tamaño y la semilla, y pulsa «Generar crucigrama».
              </p>
            )}
          </div>

          {result ? (
            <div className="panel p-6">
              <h2 className="rule-heading pb-2 text-xl font-semibold">Pistas (editables)</h2>
              <div className="mt-5 grid gap-8 md:grid-cols-2">
                <ClueColumn
                  title="Horizontales →"
                  entries={horizontals}
                  clues={clues}
                  loading={status === "clues"}
                  onChange={(index, value) => setClues((prev) => ({ ...prev, [index]: value }))}
                />
                <ClueColumn
                  title="Verticales ↓"
                  entries={verticals}
                  clues={clues}
                  loading={status === "clues"}
                  onChange={(index, value) => setClues((prev) => ({ ...prev, [index]: value }))}
                />
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">{label}</dt>
      <dd className="text-base font-semibold">{value}</dd>
    </div>
  );
}

function ClueColumn({
  title,
  entries,
  clues,
  loading,
  onChange,
}: {
  title: string;
  entries: Entry[];
  clues: Record<number, string>;
  loading: boolean;
  onChange: (index: number, value: string) => void;
}) {
  return (
    <div>
      <h3 className="mb-3 font-display text-lg font-semibold">{title}</h3>
      <ul className="space-y-3">
        {entries.map((entry) => (
          <li key={entry.index} className="border-b border-border pb-3">
            <p className="font-mono text-xs uppercase tracking-wide text-muted-foreground">
              {entry.number}. {entry.word} ({entry.length})
            </p>
            <textarea
              value={clues[entry.index] ?? (loading ? "Redactando…" : "")}
              onChange={(event) => onChange(entry.index, event.target.value)}
              rows={2}
              className="mt-1.5 w-full resize-y rounded-md border border-input bg-background px-2.5 py-1.5 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/30"
            />
          </li>
        ))}
      </ul>
    </div>
  );
}
