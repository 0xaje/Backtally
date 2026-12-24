/**
 * Checks the sealed challenge against a running backend: `npm run test:backend`.
 * Uses the local one by default, or AMPLIFY_BACKEND_URL and AMPLIFY_BACKEND_PUBLISHABLE_KEY.
 */
import { existsSync, readFileSync } from "node:fs";
import { createClient } from "@aws-amplifygen3/backend-client-js";
import { findMistake } from "../../src/engine/hourly/find.ts";
import type { HourlyInput } from "../../src/engine/hourly/types.ts";

const local = existsSync("amplify.local.json") ? JSON.parse(readFileSync("amplify.local.json", "utf8")).local?.endpoint : undefined;
const url = process.env.AMPLIFY_BACKEND_URL ?? local, key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY ?? "hpk_v1.local";
if (!url) throw new Error("No backend found. Start it with: aws amplifygen3 local run");
const db = createClient(url, key);
const each = Number(process.argv[2] ?? 12);

let failed = 0;
const check = (name: string, ok: boolean, more = "") => { if (!ok) failed++; console.log(`${ok ? "pass" : "FAIL"}  ${name}${more && ` (${more})`}`); };
const make = async (mistake: string) => {
  const { data, error } = await db.rpc("create_challenge", { p_mistake: mistake, p_own_test: true });
  if (error) throw new Error(error.message);
  return data as { id: string; sealed: boolean; input: HourlyInput };
};
const submit = (id: string, answer: string) => db.rpc("submit_challenge_answer", { p_challenge: id, p_answer: answer });

const kinds = ["missing-shift", "no-evening-extra", "extra-break", "old-rate", "rounded-down", "minutes-as-decimals", "unknown", "random"];
let sameCorrectPay = 0, hiddenFits = 0, known = 0, total = 0;
const tally: Record<string, Record<string, number>> = {};
await Promise.all(kinds.map(async (kind) => {
  for (let i = 0; i < each; i++) {
    const c = await make(kind);
    const r = findMistake(c.input);
    const answer = r.status === "explained" && r.explanations[0]!.kinds.length === 1 ? r.explanations[0]!.kinds[0]! : "unsure";
    const { data, error } = await submit(c.id, answer);
    if (error) throw new Error(error.message);
    const reveal = data as { outcome: string; hidden: string; shouldPay: number };
    total++;
    if (reveal.shouldPay === r.correct.total) sameCorrectPay++;
    if (reveal.hidden !== "unknown") { known++; if (r.tested.some((t) => t.kind === reveal.hidden && t.fits)) hiddenFits++; }
    (tally[kind] ??= {})[reveal.outcome] = (tally[kind]![reveal.outcome] ?? 0) + 1;
  }
}));
console.table(tally);
check("both calculations agree on correct pay", sameCorrectPay === total, `${sameCorrectPay} of ${total}`);
check("the hidden mistake is always among those that fit", hiddenFits === known, `${hiddenFits} of ${known}`);
check("no confident wrong answers", !Object.values(tally).some((t) => t["wrong"]));

const c = await make("random");
check("the app is told only the payslip", Object.keys(c).sort().join() === "id,input,sealed" && Object.keys(c.input).sort().join() === "paid,rules,shifts" && !JSON.stringify(c).includes("hidden"));
for (const table of ["challenges", "challenge_results"]) {
  const read = await db.from(table).select("*");
  check(`visitors cannot read ${table}`, read.error?.code === "42501", read.error?.code);
  const write = await db.from(table).delete().eq("own_test", true);
  check(`visitors cannot delete from ${table}`, write.error?.code === "42501", write.error?.code);
}
for (const fn of ["referee_pay", "pick"]) check(`visitors cannot call private ${fn}`, !!(await db.rpc(fn, {})).error);
check("a made-up mistake is refused", !!(await db.rpc("create_challenge", { p_mistake: "x'; drop table challenges" })).error);
check("a bad answer is refused and does not use up the turn", !!(await submit(c.id, "unknown")).error);
const two = await Promise.all([submit(c.id, "unsure"), submit(c.id, "old-rate")]);
check("two answers at once: only one counts", two.filter((r) => !r.error).length === 1);
check("a later answer is refused", !!(await submit(c.id, "unsure")).error);
const totals = (await db.rpc("accuracy_totals", {})).data as { visitors: object; ownTests: Record<string, number> };
check("totals are counts only, own tests apart", Object.values(totals.ownTests).reduce((a, b) => a + b, 0) >= total, JSON.stringify(totals));
console.log(failed ? `${failed} failed` : "All backend checks passed");
process.exit(failed ? 1 : 0);
