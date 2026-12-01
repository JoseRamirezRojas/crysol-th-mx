import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState } from "react";
import {
  CLUE_MODEL_OPTIONS,
  generateCluesFn,
  generateCrosswordFn,
} from "@/lib/crossword.functions";
import { CrosswordBackground } from "@/components/CrosswordBackground";
import { PrintableCrossword } from "@/components/PrintableCrossword";
import { DEFAULT_CLUE_MODEL } from "@/lib/crossword/clue-models";


export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "CRySOL · Generador de crucigramas crípticos en español" },
      {
        name: "description",
        content:
          "Genera crucigramas simétricos en español con relleno con un Trie y pistas crípticas escritas por IA, editables al instante.",
      },
      { property: "og:title", content: "CRySOL · Generador de crucigramas crípticos en español" },
      {
        property: "og:description",
        content: "Genera crucigramas simétricos en español con relleno con un Trie y pistas crípticas escritas por IA, editables al instante.",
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
  const [clueModel, setClueModel] =
    useState<(typeof CLUE_MODEL_OPTIONS)[number]["key"]>(DEFAULT_CLUE_MODEL);
  const [result, setResult] = useState<CrosswordResult | null>(null);


  const [clues, setClues] = useState<Record<number, string>>({});
  const [status, setStatus] = useState<"idle" | "grid" | "clues">("idle");
  const [error, setError] = useState<string | null>(null);
  const [cluesMs, setCluesMs] = useState<number | null>(null);
  const [gridMs, setGridMs] = useState<number | null>(null);
  const [heapMb, setHeapMb] = useState<number | null>(null);

  const seedCheck = useMemo(() => validateSeed(seedWord, gridSize), [seedWord, gridSize]);
  const seedVisual = useMemo(() => seedVisualState(seedWord, gridSize), [seedWord, gridSize]);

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
    setCluesMs(null);
    setGridMs(null);
    setStatus("grid");

    try {
      const gridStart = performance.now();
      const grid = await generateCrossword({
        data: { seedWord: seedWord.trim(), gridSize },
      });
      setGridMs(Math.round(performance.now() - gridStart));
      setResult(grid);
      setStatus("clues");

      const words = grid.entries.map((entry) => entry.word);
      const cluesStart = performance.now();
      const generated = await generateClues({ data: { words, model: clueModel } });
      setCluesMs(Math.round(performance.now() - cluesStart));
      const byIndex: Record<number, string> = {};
      for (const entry of grid.entries) {
        byIndex[entry.index] = generated[entry.word] ?? `(${entry.length})`;
      }
      setClues(byIndex);
      setHeapMb(readHeapMb());
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Error inesperado.");
    } finally {
      setStatus("idle");
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
      <CrosswordBackground />
      {result ? (
        <PrintableCrossword
          grid={result.grid}
          entries={result.entries}
          clues={clues}
          title={`Semilla: ${seedWord.trim()}`}
        />
      ) : null}
      <header className="mb-8 text-center">

        {/* <p className="font-mono text-xs uppercase tracking-[0.35em] text-muted-foreground">
          Edición diaria · Motor Trie + IA
        </p> */}
        <h1 className="mt-3 font-display text-5xl font-bold tracking-tight sm:text-6xl">CRySOL</h1>
        <p className="mt-3 text-muted-foreground">
          Generador inteligente de crucigramas con pistas crípticas en español
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[380px_1fr]">
        <section className="panel no-print h-fit p-6">
          <h2 className="rule-heading pb-2 text-xl font-semibold">Configuración</h2>

          <form onSubmit={handleGenerate} className="mt-5 space-y-5">
            <div>
              <label htmlFor="size" className="mb-1.5 block text-sm font-semibold uppercase tracking-wide">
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
              <label htmlFor="seed" className="mb-1.5 block text-sm font-semibold uppercase tracking-wide">
                Palabra semilla
              </label>
              <input
                id="seed"
                value={seedWord}
                onChange={(event) => setSeedWord(event.target.value.toUpperCase())}
                className="w-full rounded-md border border-input bg-background px-3 py-2 font-mono uppercase tracking-widest outline-none focus:border-ring focus:ring-2 focus:ring-ring/30"
              />
              <p className={`mt-1 text-xs ${seedVisual.textClass}`}>{seedCheck.message}</p>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={`h-full transition-all ${seedVisual.barClass}`}
                  style={{ width: `${Math.min(100, (seedWord.length / Math.max(1, gridSize)) * 100)}%` }}
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="clue-model"
                className="mb-1.5 block text-sm font-semibold uppercase tracking-wide"
              >
                Modelo para las pistas
              </label>
              <select
                id="clue-model"
                value={clueModel}
                onChange={(event) =>
                  setClueModel(event.target.value as (typeof CLUE_MODEL_OPTIONS)[number]["key"])
                }
                className="w-full rounded-md border border-input bg-background px-3 py-2 outline-none focus:border-ring focus:ring-2 focus:ring-ring/30"
              >
                {CLUE_MODEL_OPTIONS.map((option) => (
                  <option key={option.key} value={option.key}>
                    {option.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-muted-foreground">
                {CLUE_MODEL_OPTIONS.find((option) => option.key === clueModel)?.hint}
              </p>
            </div>



            <button
              type="submit"
              disabled={status !== "idle" || !seedCheck.ok}
              className="w-full rounded-md bg-accent px-4 py-3 font-semibold uppercase tracking-wide text-accent-foreground transition-opacity hover:opacity-90 disabled:opacity-60"
            >
              {status === "grid"
                ? "Generando cuadrícula…"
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
              <Metric label="Simetría" value={`${result.metrics.symmetryPercentage.toFixed(1)} %`} />
              <Metric label="Tiempo cuadrícula" value={gridMs === null ? "n/d" : `${gridMs} ms`} />
              <Metric
                label="Tiempo pistas"
                value={cluesMs === null ? (status === "clues" ? "…" : "n/d") : `${(cluesMs / 1000).toFixed(2)} s`}
              />
              <Metric label="Memoria usada" value={heapMb === null ? "n/d" : `${heapMb.toFixed(1)} MB`} />
            </dl>
          ) : null}
        </section>

        <section className="space-y-6">
          <div className="panel p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="rule-heading flex-1 pb-2 text-xl font-semibold">Cuadrícula</h2>
              {result ? (
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="no-print rounded-md border border-foreground px-3 py-1.5 text-xs font-semibold uppercase tracking-wide transition-colors hover:bg-foreground hover:text-background"
                >
                  Imprimir
                </button>
              ) : null}
            </div>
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

function readHeapMb(): number | null {
  const perf = performance as Performance & { memory?: { usedJSHeapSize: number } };
  const used = perf.memory?.usedJSHeapSize;
  return typeof used === "number" ? used / (1024 * 1024) : null;
}

function validateSeed(seed: string, gridSize: number): { ok: boolean; message: string } {
  const min = gridSize - 2;
  if (seed.length === 0) return { ok: false, message: `Escribe una palabra de ${min} a ${gridSize} letras.` };
  if (!/^[A-ZÑ]+$/.test(seed)) return { ok: false, message: "Solo se permiten letras (A-Z, Ñ), sin tildes ni espacios." };
  if (seed.length < min)
    return { ok: false, message: `Faltan ${min - seed.length} letra(s): mínimo ${min}, actual ${seed.length}.` };
  if (seed.length > gridSize)
    return { ok: false, message: `Sobran ${seed.length - gridSize} letra(s): máximo ${gridSize}.` };
  return { ok: true, message: `Longitud válida: ${seed.length} de ${min}–${gridSize} letras.` };
}

function seedVisualState(seed: string, gridSize: number): { textClass: string; barClass: string } {
  const min = gridSize - 2;
  if (seed.length === 0) return { textClass: "text-muted-foreground", barClass: "bg-muted" };
  if (!/^[A-ZÑ]+$/.test(seed)) return { textClass: "text-destructive", barClass: "bg-destructive" };
  if (seed.length > gridSize) return { textClass: "text-destructive", barClass: "bg-destructive" };
  if (seed.length >= min && seed.length <= gridSize) return { textClass: "text-success", barClass: "bg-success" };
  const ratio = seed.length / min;
  if (ratio < 0.5) return { textClass: "text-warning/80", barClass: "bg-warning/60" };
  return { textClass: "text-warning", barClass: "bg-warning" };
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
