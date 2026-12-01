import { describe, test } from "node:test";
import { strict as assert } from "node:assert";
import { CLUE_MODELS, CLUE_MODEL_OPTIONS, DEFAULT_CLUE_MODEL, clueModelSchema } from "./clue-models";

describe("clue model selection", () => {
  test("uses the fast, inexpensive GPT-6 Luna by default", () => {
    assert.equal(DEFAULT_CLUE_MODEL, "gpt-fast");
    assert.equal(CLUE_MODELS[DEFAULT_CLUE_MODEL], "openai/gpt-6-luna");
    assert.equal(clueModelSchema.default(DEFAULT_CLUE_MODEL).parse(undefined), "gpt-fast");
  });

  test("replaces all four previous models with current models", () => {
    assert.equal(CLUE_MODELS["gemini-pro"], "google/gemini-4-argon");
    assert.equal(CLUE_MODELS["gemini-flash"], "google/gemini-3.8-flash");
    assert.equal(CLUE_MODELS["gpt-flagship"], "openai/gpt-6.1-sol");
    assert.equal(CLUE_MODELS["gpt-fast"], "openai/gpt-6-luna");
  });

  test("allows Claude Sonnet alongside the four replacements", () => {
    assert.equal(CLUE_MODELS["claude-sonnet"], "anthropic/claude-sonnet-5-5");
    assert.equal(clueModelSchema.parse("claude-sonnet"), "claude-sonnet");
    assert.deepEqual(CLUE_MODEL_OPTIONS.map((option) => option.key).sort(), Object.keys(CLUE_MODELS).sort());
    assert.equal(clueModelSchema.safeParse("unavailable-model").success, false);
  });
});