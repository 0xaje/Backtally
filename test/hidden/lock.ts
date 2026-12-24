/** Makes the hidden test set once and records its fingerprint. Refuses to replace it. */
import { createHash } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import { makeCases } from "./referee.ts";

const file = new URL("./cases.json", import.meta.url);
if (existsSync(file)) throw new Error("The hidden set is locked. Do not replace it.");
const cases = makeCases(20261224, { "one mistake": 280, "no known cause": 300, "two mistakes": 100, "one time misremembered": 100 });
const text = JSON.stringify(cases) + "\n";
writeFileSync(file, text);
writeFileSync(new URL("./cases.sha256", import.meta.url), createHash("sha256").update(text).digest("hex") + "\n");
console.log(`Locked ${cases.length} cases.`);
