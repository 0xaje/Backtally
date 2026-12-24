import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import type { HiddenCase } from "./hidden/referee.ts";
import { tally } from "./hidden/run.ts";

const read = (name: string) => readFileSync(new URL(`./hidden/${name}`, import.meta.url), "utf8");
const text = read("cases.json");

test("the locked set has not been changed", () => {
  expect(createHash("sha256").update(text).digest("hex")).toBe(read("cases.sha256").trim());
});

test("locked results are exactly the published ones", () => {
  expect(tally(JSON.parse(text) as HiddenCase[])).toEqual(JSON.parse(read("results.json")));
}, 60_000); // Answers 780 payslips, which can pass the usual 5 seconds on a busy computer.
