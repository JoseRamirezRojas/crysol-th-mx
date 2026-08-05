import { defineMcp } from "@lovable.dev/mcp-js";
import generateCrosswordTool from "./tools/generate-crossword";
import generateCluesTool from "./tools/generate-clues";
import checkWordTool from "./tools/check-word";

export default defineMcp({
  name: "crysol",
  title: "CRYSOL",
  version: "0.1.0",
  instructions:
    "Herramientas de CRySOL, generador de crucigramas crípticos en español. Usa `generate_crossword` para crear una cuadrícula simétrica a partir de una palabra semilla, `generate_clues` para redactar pistas crípticas de las respuestas y `check_word` para consultar el léxico activo.",
  tools: [generateCrosswordTool, generateCluesTool, checkWordTool] as never,
});
