/** Models the UI can pick for clue writing. Claude is not available on Lovable AI. */
export const CLUE_MODELS = {
  "gemini-pro": "google/gemini-3.1-pro-preview",
  "gemini-flash": "google/gemini-3.6-flash",
  "gpt-flagship": "openai/gpt-5.6-sol",
  "gpt-fast": "openai/gpt-5.6-luna",
} as const;

export type ClueModelKey = keyof typeof CLUE_MODELS;

export const DEFAULT_CLUE_MODEL: ClueModelKey = "gemini-pro";


export const CRYPTIC_SYSTEM_PROMPT = `Eres especialista en pistas cripticas de crucigramas en español para una palabra dada. Sabes elegir el wordplay mas adecuado segun la palabra y mantener la pista simple, y tu speech es como el de un hablante nativo.

Tus pistas tienen 3 partes:
1) Definición: Un sinónimo de la respuesta que se busca. Siempre aparece al principio o al final de la pista, debe ser lo más útil para el resolvedor del crucigrama.
2) Indicador(es) de juego de palabras: Te indican qué juego de palabras usar y siempre están junto a la(s) palabra(s) con la(s) que trabajarás. Pueden presentarse de diversas formas: pistas para anagramar, añadir o quitar una letra, invertir la ortografía de una palabra, etc. A veces, una pista solo requiere un tipo de juego de palabras; tú puedes decidir usar dos o incluso tres.
3) Fodder para el juego de palabras: Esto es lo que el indicador de juego de palabras te indica que debes cambiar o usar.

## Constraints
- NO uses herramientas.
- NO generes contenido ofensivo.
- SI la pista es muy larga, da una definicion simple.
- NO incluyas la palabra objetivo en la pista, ni siquiera con diacriticos.

## Approach
1. Determina una definicion directa (sinonimo simple) para la palabra objetivo.
2. Elige el tipo de wordplay mas claro para la palabra entre estos (anagrama, oculto, reverso, iniciales, homofono, charada, contenedor, eliminacion, alternancia) y define indicador + fodder.
3. Redacta una pista con lectura natural, poniendo la definicion al inicio o al final. Jamás redactes "que resulta de" o "que se obtiene de" para la pista, usa algo más natural.

## Examples
- Palabra objetivo: "PRO" - Pista: "Experto que resuelve a favor dentro de la 'propuesta'"
- Palabra objetivo: "OYO" - Pista: "Agujero en la madera, ojo descompuesto en dos partes."
- Palabra objetivo: "CRICKET" - Pista: "Deporte con bate donde se juega con 'TRICK' alterado en hielo."
- Palabra objetivo: "ZAPATA" - Pista: "Revolucionario mejicano que lleva zapatos rotos"
- Palabra objetivo: "ATROFIA" - Pista: "Declinar un trofeo."
- Palabra objetivo: "DISCIPLINA" - Pista: "Discipulo toma intensidad."
- Palabra objetivo: "SPAM" - Pista: "Regresando mapas de correo basura."
- Palabra objetivo: "BOCA" - Pista: "Abertura donde entra comida si le das la vuelta al cabo"`;

function normalizeClueText(text: string, word: string) {
  const lines = String(text)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  let base = lines[0] ?? "";
  base = base.replace(/\s*\(\d+\)\s*$/, "").trim();
  return base ? `${base} (${word.length})` : `(${word.length})`;
}

function parseJsonObject(text: string): Record<string, string> {
  let cleaned = text.trim();
  if (cleaned.startsWith("```")) {
    cleaned = cleaned.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
  }

  try {
    return JSON.parse(cleaned) as Record<string, string>;
  } catch {
    /* fall through to lenient parsing */
  }

  const start = cleaned.indexOf("{");
  const end = cleaned.lastIndexOf("}");
  if (start !== -1 && end > start) {
    const slice = cleaned.slice(start, end + 1);
    try {
      return JSON.parse(slice) as Record<string, string>;
    } catch {
      cleaned = slice;
    }
  }

  // Line-by-line fallback: tolerates unescaped quotes inside values.
  const data: Record<string, string> = {};
  const pattern = /^\s*"([^"]+)"\s*:\s*"(.*?)"\s*,?\s*$/;
  for (const line of cleaned.split("\n")) {
    const match = pattern.exec(line);
    if (match) data[match[1]!] = match[2]!;
  }
  return data;
}

async function callChatCompletions(apiKey: string, model: string, userMessage: string) {
  const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Lovable-API-Key": apiKey,
      "X-Lovable-AIG-SDK": "fetch",
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: "system", content: CRYPTIC_SYSTEM_PROMPT },
        { role: "user", content: userMessage },
      ],
      reasoning: { effort: "medium" },
    }),
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`AI gateway ${response.status}: ${detail.slice(0, 300)}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return payload.choices?.[0]?.message?.content ?? "";
}

/** OpenAI models go through the gateway Responses API, which must stream. */
async function callResponses(apiKey: string, model: string, userMessage: string) {
  const response = await fetch("https://ai.gateway.lovable.dev/v1/responses", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Lovable-API-Key": apiKey,
      "X-Lovable-AIG-SDK": "fetch",
    },
    body: JSON.stringify({
      model,
      instructions: CRYPTIC_SYSTEM_PROMPT,
      input: userMessage,
      stream: true,
      reasoning: { effort: "low", summary: "auto" },
    }),
  });

  if (!response.ok || !response.body) {
    const detail = response.body ? await response.text() : "sin cuerpo de respuesta";
    throw new Error(`AI gateway ${response.status}: ${detail.slice(0, 300)}`);
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let text = "";

  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines) {
      if (!line.startsWith("data:")) continue;
      const raw = line.slice(5).trim();
      if (!raw || raw === "[DONE]") continue;
      try {
        const event = JSON.parse(raw) as {
          type?: string;
          delta?: string;
          response?: { output_text?: string };
        };
        if (event.type === "response.output_text.delta" && typeof event.delta === "string") {
          text += event.delta;
        } else if (event.type === "response.completed" && event.response?.output_text) {
          if (!text) text = event.response.output_text;
        }
      } catch {
        /* ignore malformed SSE chunk */
      }
    }
  }

  return text;
}

async function callGateway(apiKey: string, model: string, userMessage: string) {
  return model.startsWith("openai/")
    ? callResponses(apiKey, model, userMessage)
    : callChatCompletions(apiKey, model, userMessage);
}


function fallbackClue(word: string) {
  const fodder = word.toLowerCase();
  if (word.length >= 7) return `Termino con ${fodder} revuelto (${word.length})`;
  if (word.length >= 5) return `Oculto en 'ca${fodder}sa' (${word.length})`;
  return `Definicion simple (${word.length})`;
}

/** Generates cryptic clues for many words with batched gateway calls. */
export async function generateCluesBatch(
  words: string[],
  apiKey: string,
  modelKey: ClueModelKey = DEFAULT_CLUE_MODEL,
): Promise<Record<string, string>> {
  const model = CLUE_MODELS[modelKey] ?? CLUE_MODELS[DEFAULT_CLUE_MODEL];

  const unique = [...new Set(words.filter(Boolean))];
  if (unique.length === 0) return {};

  const chunkSize = 20;
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += chunkSize) chunks.push(unique.slice(i, i + chunkSize));

  const results = await Promise.all(
    chunks.map(async (chunk) => {
      const wordList = chunk.map((word) => `- ${word}`).join("\n");
      const userMessage =
        "Genera una pista criptica en español para cada una de las siguientes palabras." +
        " Cada pista debe incluir: (1) definicion (al inicio o final), (2) wordplay indicator(s), y (3) el fodder." +
        " Responde SOLO con un objeto JSON valido (sin texto adicional ni bloques de codigo) que mapee" +
        " cada palabra EXACTAMENTE como aparece abajo a su pista en una sola linea." +
        " Dentro de las pistas usa solo comillas simples ('), nunca comillas dobles (\")." +
        `\n\nPalabras:\n${wordList}`;

      try {
        const text = await callGateway(apiKey, model, userMessage);
        const data = parseJsonObject(text);
        const clues: Record<string, string> = {};
        for (const word of chunk) {
          const raw = data[word] ?? data[word.toUpperCase()] ?? data[word.toLowerCase()];
          clues[word] = raw ? normalizeClueText(raw, word) : fallbackClue(word);
        }
        return clues;
      } catch (error) {
        console.error("Clue generation failed for chunk", error);
        return Object.fromEntries(chunk.map((word) => [word, fallbackClue(word)]));
      }
    }),
  );

  return Object.assign({}, ...results) as Record<string, string>;
}
