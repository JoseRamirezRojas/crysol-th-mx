import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";

export default defineTool({
  name: "generate_clues",
  title: "Generar pistas crípticas",
  description:
    "Escribe pistas crípticas en español para una lista de palabras (las respuestas del crucigrama), usando el modelo de IA indicado.",
  inputSchema: {
    words: z.array(z.string()).describe("Palabras/respuestas para las que escribir pistas (máximo 120)."),
    model: z
      .enum(["gemini-pro", "gemini-flash", "gpt-flagship", "gpt-fast"])
      .optional()
      .describe("Modelo de IA para redactar las pistas. Por defecto gemini-pro."),
  },
  annotations: { readOnlyHint: true, openWorldHint: true },
  handler: async ({ words, model }) => {
    const list = words.map((w) => w.trim().toUpperCase()).filter(Boolean).slice(0, 120);
    if (list.length === 0) {
      return { content: [{ type: "text", text: "Debes enviar al menos una palabra." }], isError: true };
    }

    const apiKey = process.env["LOVABLE_API_KEY"];
    if (!apiKey) {
      return { content: [{ type: "text", text: "Falta LOVABLE_API_KEY en el servidor." }], isError: true };
    }

    const { generateCluesBatch } = await import("@/lib/crossword/clues.server");
    const clues = await generateCluesBatch(list, apiKey, model ?? "gemini-pro");

    return {
      content: [{ type: "text", text: JSON.stringify(clues, null, 2) }],
      structuredContent: { clues },
    };
  },
});
