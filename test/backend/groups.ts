/**
 * Privacy checks for coworker groups and "Was this right?": `npm run test:groups`.
 * Makes throwaway accounts, so it only ever runs against the local backend.
 */
import { randomUUID } from "node:crypto";
import { execFile, execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createClient } from "@aws-amplifygen3/backend-client-js";

const settings = JSON.parse(readFileSync("amplify.local.json", "utf8"));
const url: string = settings.local.endpoint;
const container = `amplify_${settings.project.name}`;
const sql = (q: string) => execFileSync("docker", ["exec", "-i", container, "psql", "-U", "amplify_admin", "-d", "amplify", "-At", "-c", q], { encoding: "utf8" }).trim();
const client = () => createClient(url, "hpk_v1.local");

let failed = 0;
const check = (name: string, ok: boolean, more = "") => { if (!ok) failed++; console.log(`${ok ? "pass" : "FAIL"}  ${name}${!ok && more ? ` (${more})` : ""}`); };
const show = (r: { data: unknown; error: unknown }) => JSON.stringify(r.data ?? r.error);
const month = `${new Date().toISOString().slice(0, 7)}-01`;
const run = randomUUID().slice(0, 8);

// Accounts must confirm their email. Here the confirmation link is read from the local mail catcher.
const mail = settings.local.mail_port ?? 8025;
async function person(n: number) {
  const db = client(), email = `t${n}-${run}@example.com`, password = randomUUID();
  const up = await db.auth.signUp.email({ email, password, name: "Member" });
  if (up.error) throw new Error(up.error.message);
  if (n === 0) {
    const early = await db.auth.signIn.email({ email, password });
    check("an unconfirmed email cannot sign in", !!early.error);
  }
  let link: string | undefined;
  for (let i = 0; i < 20 && !link; i++) {
    const found = await (await fetch(`http://localhost:${mail}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json() as { messages: { ID: string }[] };
    if (found.messages[0]) {
      const m = await (await fetch(`http://localhost:${mail}/api/v1/message/${found.messages[0].ID}`)).json() as { Text: string; HTML: string };
      link = /https?:\/\/[^\s"<>]+verify[^\s"<>]+/.exec(`${m.Text} ${m.HTML}`)?.[0]?.replaceAll("&amp;", "&");
    }
    if (!link) await new Promise((r) => setTimeout(r, 250));
  }
  if (!link) throw new Error("No confirmation email arrived");
  await fetch(link, { redirect: "manual" });
  const inn = await db.auth.signIn.email({ email, password });
  if (inn.error) throw new Error(inn.error.message);
  return db;
}

const visitor = client();
for (const table of ["groups", "group_members", "group_reports", "answer_feedback"]) check(`a visitor cannot read ${table}`, (await visitor.from(table).select("*")).error?.code === "42501");
for (const [fn, args] of [["create_group", {}], ["join_group", { p_code: "X" }], ["my_groups", {}], ["group_pattern", { p_group: randomUUID(), p_month: month }]] as const)
  check(`a visitor cannot call ${fn}`, !!(await visitor.rpc(fn, args)).error);
check("private counting function cannot be called", !!(await visitor.rpc("pattern", { p_group: randomUUID(), p_month: month })).error);

const demo = (await visitor.rpc("open_demo_group", {})).data as { group: string; patterns: unknown[] };
check("example group: four people show nothing", demo.patterns.length === 0);
const joined = await visitor.rpc("set_demo_report", { p_group: demo.group, p_on: true });
check("example group: the fifth shows a range", JSON.stringify((joined.data as typeof demo).patterns) === '[{"kind":"small-gap","people":"5 to 9"}]', show(joined));
check("example group: adding twice changes nothing", show(await visitor.rpc("set_demo_report", { p_group: demo.group, p_on: true })) === show(joined));
check("example group: taking it back hides it", ((await visitor.rpc("set_demo_report", { p_group: demo.group, p_on: false })).data as typeof demo).patterns.length === 0);

const people = await Promise.all([0, 1, 2, 3, 4, 5].map(person));
const [owner, ...others] = people as [typeof visitor, ...(typeof visitor)[]];
const stranger = others.pop()!;
const made = (await owner.rpc("create_group", {})).data as { group: string; code: string };
check("the invite code is only stored as a hash", made.code.length === 12 && sql(`select count(*) from public.groups g where g::text like '%${made.code}%'`) === "0");
check("a wrong code is refused", !!(await stranger.rpc("join_group", { p_code: "AAAAAAAAAAAA" })).error);
for (const o of others) await o.rpc("join_group", { p_code: ` ${made.code.toLowerCase().replace(/(.{4})/g, "$1-")}` });

const see = async (db: typeof visitor, m = month) => (await db.rpc("group_pattern", { p_group: made.group, p_month: m })).data as { patterns: { people: string }[]; mine: string[] };
const report = (db: typeof visitor, on = true, m = month, kind = "extra-missing") => db.rpc("set_group_report", { p_group: made.group, p_month: m, p_kind: kind, p_on: on });
for (const db of [owner, ...others.slice(0, 3)]) await report(db);
await report(owner);
const four = await see(others[3]!);
check("four coworkers: a member sees nothing at all", four.patterns.length === 0 && four.mine.length === 0, JSON.stringify(four));
await report(others[3]!);
const five = await see(owner);
check("five coworkers: everyone sees only a range", JSON.stringify(five) === '{"mine":["extra-missing"],"patterns":[{"kind":"extra-missing","people":"5 to 9"}]}', JSON.stringify(five));
check("another month shows nothing", (await see(owner, "2026-01-01")).patterns.length === 0);

for (const table of ["groups", "group_members", "group_reports"]) check(`a member cannot read ${table}`, (await owner.from(table).select("*")).error?.code === "42501");
const outside = [await stranger.rpc("group_pattern", { p_group: made.group, p_month: month }), await report(stranger), await stranger.rpc("leave_group", { p_group: made.group })];
check("a stranger cannot see, add to or leave the group", outside.every((r) => r.error?.message.includes("not_a_member")));
const missing = await stranger.rpc("group_pattern", { p_group: randomUUID(), p_month: month });
check("a stranger cannot tell a real group from a made-up one", missing.error?.message === outside[0]!.error?.message);
check("the example functions cannot reach a real group", !!(await visitor.rpc("set_demo_report", { p_group: made.group, p_on: true })).error);
check("future, old and mid-month dates are refused", (await Promise.all(["2099-01-01", "2020-01-01", `${month.slice(0, 8)}02`].map((m) => report(owner, true, m)))).every((r) => r.error));
check("a made-up kind is refused", !!(await report(owner, true, month, "my boss is ...")).error);
await others[0]!.rpc("leave_group", { p_group: made.group });
check("leaving takes the person's reports with them", (await see(owner)).patterns.length === 0 && !!(await others[0]!.rpc("group_pattern", { p_group: made.group, p_month: month })).error);
const many = await Promise.all(Array.from({ length: 8 }, () => stranger.rpc("create_group", {})));
check("one person can be in at most five groups", many.filter((r) => !r.error).length === 5);

check("feedback is saved", !(await visitor.rpc("give_feedback", { p_answer: "yes", p_kind: "old-rate", p_own_test: true })).error);
check("free text in feedback is refused", !!(await visitor.rpc("give_feedback", { p_answer: "yes", p_kind: "I earn 1400" })).error && !!(await visitor.rpc("give_feedback", { p_answer: "maybe", p_kind: "old-rate" })).error);

// The app's own delete route: only the token's owner goes, and nobody can name another person.
const site = "http://localhost:3000/api/delete-account";
const ask = (token?: string) => fetch(site, { method: "POST", headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify({ userId: "someone-else" }) });
const count = () => Number(sql(`select count(*) from auth."user" where email like 't%-${run}@example.com'`));
const before = count(), token = (await stranger.auth.getSession()).data.session!.access_token;
const forged = `${token.slice(0, -6)}${token.endsWith("AAAAAA") ? "BBBBBB" : "AAAAAA"}`;
check("deleting needs a real sign-in", (await Promise.all([ask(), ask("hpk_v1.local"), ask(forged)])).every((r) => r.status === 401) && count() === before);
check("a visitor cannot ask who they are", !!(await visitor.rpc("my_id", {})).error);
check("a person can delete only their own account", (await ask(token)).ok && count() === before - 1);
check("a deleted account's old sign-in no longer works", !!(await stranger.rpc("create_group", {})).error && !(await ask(token)).ok);

// Accounts from earlier runs that stopped half-way go too. Only this test uses these addresses.
const accounts = sql(`select email from auth."user" where email ~ '^t[0-9]-[0-9a-f]{8}@example[.]com$'`).split(/\s+/).filter(Boolean);
const removed = await Promise.all(accounts.map((email) => new Promise<boolean>((done) => execFile("aws", ["amplifygen3", "local", "backend", "user", "delete", "--email", email, "--yes"], (e, _, err) => { if (e) console.log(err.slice(0, 300)); done(!e); }))));
check("test accounts are deleted", removed.length >= people.length - 1 && removed.every(Boolean));
check("deleting accounts removes their memberships and reports", sql(`select (select count(*) from public.group_members where group_id = '${made.group}') + (select count(*) from public.group_reports where group_id = '${made.group}')`) === "0");
sql(`delete from public.groups where id = '${made.group}' or (not is_demo and not exists (select 1 from public.group_members m where m.group_id = groups.id))`);
console.log(failed ? `${failed} failed` : "All group checks passed");
process.exit(failed ? 1 : 0);
