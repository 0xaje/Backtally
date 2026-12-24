/** Practice cases for tuning. Usage: node test/hidden/practice.ts "<group>" <count> [seed] */
import { makeCases, type HiddenCase } from "./referee.ts";
import { tally } from "./run.ts";

const [group, count, seed = "11"] = process.argv.slice(2);
const none = { "one mistake": 0, "no known cause": 0, "two mistakes": 0, "one time misremembered": 0 };
const cases = makeCases(Number(seed), { ...none, [group as HiddenCase["group"]]: Number(count) });
const started = performance.now();
console.log(JSON.stringify(tally(cases)), `${((performance.now() - started) / cases.length).toFixed(1)} ms each`);
