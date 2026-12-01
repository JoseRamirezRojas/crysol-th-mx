import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";
import { clueModelSchema, DEFAULT_CLUE_MODEL } from "@/lib/crossword/clue-models";

export default defineTool({
  name: "generate_clues",
  title: "Generar pistas crípticas",
  description:
    "Escribe pistas crípticas en español para una lista de palabras (las respuestas del crucigrama), usando el modelo de IA indicado.",
  inputSchema: {
    words: z.array(z.string()).describe("Palabras/respuestas para las que escribir pistas (máximo 120)."),
    model: clueModelSchema
      .optional()
      .describe("Modelo de IA para redactar las pistas. Por defecto gpt-fast (GPT-6 Luna)."),
  },
  annotations: { readOnlyHint: true, openWorldHint: true },
  handler: async ({ words, model }) => {
    const list = words.map((w) => w.trim().toUpperCase()).filter(Boolean).slice(0, 120);
    if (list.length === 0) {
      return { content: [{ type: "text", text: "Debes enviar al menos una palabra." }], isError: true };
    }

    const { generateCluesBatch } = await import("@/lib/crossword/clues.server");
    const clues = await generateCluesBatch(list, model ?? DEFAULT_CLUE_MODEL);

    return {
      content: [{ type: "text", text: JSON.stringify(clues, null, 2) }],
      structuredContent: { clues },
    };
  },
});
