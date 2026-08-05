import { defineTool } from "@lovable.dev/mcp-js";
import { z } from "zod";

export default defineTool({
  name: "check_word",
  title: "Consultar el léxico",
  description:
    "Comprueba si una palabra existe en el léxico activo de CRySOL (el diccionario usado para rellenar las cuadrículas).",
  inputSchema: {
    word: z.string().describe("Palabra a consultar (solo letras A-Z y Ñ)."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: async ({ word }) => {
    const value = word.trim().toUpperCase();
    if (!/^[A-ZÑ]+$/.test(value)) {
      return { content: [{ type: "text", text: "La palabra solo puede contener letras (A-Z, Ñ)." }], isError: true };
    }

    const { getActiveLexicon } = await import("@/lib/crossword/lexicon-store.server");
    const { lexicon, label } = await getActiveLexicon();
    const exists = lexicon.contains(value);

    return {
      content: [{ type: "text", text: `${value} ${exists ? "sí está" : "no está"} en el léxico (${label}).` }],
      structuredContent: { word: value, exists, lexiconLabel: label },
    };
  },
});
