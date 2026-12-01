import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { clueModelSchema, DEFAULT_CLUE_MODEL } from "./crossword/clue-models";
export { CLUE_MODEL_OPTIONS } from "./crossword/clue-models";

const GenerateInput = z.object({
  seedWord: z
    .string()
    .trim()
    .min(1)
    .transform((value) => value.toUpperCase()),
  gridSize: z.number().int().min(3).max(15),
});

const CluesInput = z.object({
  words: z.array(z.string().min(1)).min(1).max(120),
  model: clueModelSchema.default(DEFAULT_CLUE_MODEL),
});


export const generateCrosswordFn = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => GenerateInput.parse(data))
  .handler(async ({ data }) => {
    const { seedWord, gridSize } = data;

    if (!/^[A-ZÑ]+$/.test(seedWord)) {
      throw new Error("La palabra semilla solo puede contener letras (A-Z, Ñ).");
    }
    if (seedWord.length < gridSize - 2 || seedWord.length > gridSize) {
      throw new Error(
        `La palabra semilla debe tener entre ${gridSize - 2} y ${gridSize} caracteres.`,
      );
    }

    const { generateCrossword } = await import("./crossword/generate.server");
    const { getActiveLexicon } = await import("./crossword/lexicon-store.server");
    const { lexicon, label } = await getActiveLexicon();

    if (!lexicon.contains(seedWord)) {
      // The word is still usable as a seed; the engine only needs it to fit.
      console.warn(`Seed word not in lexicon: ${seedWord}`);
    }

    return { ...generateCrossword(seedWord, gridSize, lexicon), lexiconLabel: label };
  });

export const generateCluesFn = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => CluesInput.parse(data))
  .handler(async ({ data }) => {
    const { generateCluesBatch } = await import("./crossword/clues.server");
    return generateCluesBatch(data.words, data.model);

  });
