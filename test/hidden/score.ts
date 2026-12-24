/** Scores the locked set and saves the result, failures included. */
import { readFileSync, writeFileSync } from "node:fs";
import { tally } from "./run.ts";

const result = tally(JSON.parse(readFileSync(new URL("./cases.json", import.meta.url), "utf8")));
writeFileSync(new URL("./results.json", import.meta.url), JSON.stringify(result, null, 2) + "\n");
console.table(result);
