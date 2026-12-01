import { z } from "zod";

export const CLUE_MODELS = {
  "gemini-pro": "google/gemini-4-argon",
  "gemini-flash": "google/gemini-3.8-flash",
  "gpt-flagship": "openai/gpt-6.1-sol",
  "gpt-fast": "openai/gpt-6-luna",
  "claude-sonnet": "anthropic/claude-sonnet-5-5",
} as const;

export type ClueModelKey = keyof typeof CLUE_MODELS;
export const DEFAULT_CLUE_MODEL: ClueModelKey = "gpt-fast";
export const clueModelSchema = z.enum([
  "gemini-pro", "gemini-flash", "gpt-flagship", "gpt-fast", "claude-sonnet",
]);

export const CLUE_MODEL_OPTIONS = [
  { key: "gpt-fast", label: "GPT-6 Luna", hint: "Rápido y económico · Predeterminado" },
  { key: "gemini-flash", label: "Gemini 3.8 Flash", hint: "Gemini rápido" },
  { key: "gemini-pro", label: "Gemini 4 Argon", hint: "Razonamiento avanzado de Google" },
  { key: "gpt-flagship", label: "GPT-6.1 Sol", hint: "Razonamiento avanzado de OpenAI" },
  { key: "claude-sonnet", label: "Claude Sonnet 5.5", hint: "Redacción y razonamiento de Anthropic" },
] as const satisfies ReadonlyArray<{ key: ClueModelKey; label: string; hint: string }>;