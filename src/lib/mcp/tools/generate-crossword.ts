import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";

export default defineTool({
  name: "generate_crossword",
  title: "Generar crucigrama",
  description:
    "Genera una cuadrícula de crucigrama en español simétrica a partir de una palabra semilla y un tamaño de cuadrícula. Devuelve la cuadrícula, las entradas numeradas y las métricas de relleno y simetría.",
  inputSchema: {
    seed_word: z.string().describe("Palabra semilla en español (solo letras A-Z y Ñ)."),
    grid_size: z
      .number()
      .int()
      .describe("Tamaño de la cuadrícula (entre 3 y 15). La semilla debe medir entre grid_size-2 y grid_size letras."),
  },
  annotations: { readOnlyHint: true, openWorldHint: false },
  handler: async ({ seed_word, grid_size }) => {
    const seed = seed_word.trim().toUpperCase();
    const size = Math.trunc(grid_size);

    if (!/^[A-ZÑ]+$/.test(seed)) {
      return { content: [{ type: "text", text: "La palabra semilla solo puede contener letras (A-Z, Ñ)." }], isError: true };
    }
    if (size < 3 || size > 15) {
      return { content: [{ type: "text", text: "grid_size debe estar entre 3 y 15." }], isError: true };
    }
    if (seed.length < size - 2 || seed.length > size) {
      return {
        content: [{ type: "text", text: `La palabra semilla debe tener entre ${size - 2} y ${size} caracteres.` }],
        isError: true,
      };
    }

    const { generateCrossword } = await import("@/lib/crossword/generate.server");
    const { getActiveLexicon } = await import("@/lib/crossword/lexicon-store.server");
    const { lexicon, label } = await getActiveLexicon();
    const result = generateCrossword(seed, size, lexicon);

    const ascii = result.grid.map((row) => row.map((cell) => (cell === "#" ? "#" : cell || ".")).join(" ")).join("\n");
    const entries = result.entries
      .map((e) => `${e.number}${e.direction === "H" ? "H" : "V"}: ${e.word}`)
      .join("\n");

    return {
      content: [
        {
          type: "text",
          text: `Léxico: ${label}\n\n${ascii}\n\nEntradas:\n${entries}\n\nRelleno: ${(result.fillRatio * 100).toFixed(1)}% · Simetría: ${result.metrics.symmetryPercentage.toFixed(1)}% · Negras: ${result.metrics.blackPercentage.toFixed(1)}%`,
        },
      ],
      structuredContent: {
        grid: result.grid,
        entries: result.entries,
        fillRatio: result.fillRatio,
        iterations: result.iterations,
        metrics: result.metrics,
        lexiconLabel: label,
      },
    };
  },
});
