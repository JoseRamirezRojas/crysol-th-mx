import { defineMcp } from "@lovable.dev/mcp-js";
import generateCrosswordTool from "./tools/generate-crossword";
import checkWordTool from "./tools/check-word";

export default defineMcp({
  name: "crysol",
  title: "CRYSOL",
  version: "0.1.0",
  instructions:
    "Herramientas de CRySOL, generador de crucigramas crípticos en español. Usa `generate_crossword` para crear una cuadrícula simétrica a partir de una palabra semilla y `check_word` para consultar el léxico activo.",
  tools: [generateCrosswordTool, checkWordTool] as never,
});
