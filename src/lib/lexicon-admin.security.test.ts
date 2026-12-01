import { test } from "node:test";
import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";

const adminFunctions = readFileSync(new URL("./lexicon-admin.functions.ts", import.meta.url), "utf8");

test("no first-user administrator claim endpoint remains", () => {
  assert.equal(/claimAdminFn/.test(adminFunctions), false);
  assert.equal(/\.insert\s*\(/.test(adminFunctions), false);
  assert.equal(/supabaseAdmin/.test(adminFunctions), false);
});

test("every lexicon management action checks existing administrator authority", () => {
  for (const action of ["listLexiconsFn", "uploadLexiconFn", "activateLexiconFn"]) {
    const definition = adminFunctions.split(`export const ${action} =`)[1]?.split("export const ")[0];
    assert.ok(definition, `${action} must exist`);
    assert.ok(definition.includes(".middleware([requireSupabaseAuth])"));
    assert.ok(definition.includes("await assertAdmin(context as never)"));
  }
});