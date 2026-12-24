"use client";
import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Account } from "./Account.tsx";
import { backend, createGroup, deleteAccount, groupPattern, joinGroup, leaveGroup, myGroups, PROBLEMS, setReport, type GroupView, type ProblemKind } from "./backend.ts";
import { Masthead } from "./Masthead.tsx";
import { Notice } from "./Notice.tsx";

/** Kept while someone makes an account, because the email link opens a new tab. */
const INVITE = "backtally.invite";
const keep = (code: string | null) => { try { if (code) localStorage.setItem(INVITE, code); else localStorage.removeItem(INVITE); } catch { /* Storage is blocked. The code can be typed. */ } };
const kept = () => { try { return localStorage.getItem(INVITE); } catch { return null; } };

type Membership = { group: string; joined: string };
type State = { at: "loading" } | { at: "signed-out" } | { at: "error"; message: string } | { at: "in"; groups: Membership[] };

const nice = (date: string, options: Intl.DateTimeFormatOptions) => new Date(`${date}T00:00:00Z`).toLocaleDateString("en-GB", { ...options, timeZone: "UTC" });
const lastMonths = () => Array.from({ length: 12 }, (_, i) => { const d = new Date(); return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1)).toISOString().slice(0, 10); });

/** Real coworker groups. Needs an account so that each person counts once. */
export function Groups() {
  const [state, setState] = useState<State>({ at: "loading" });
  const [code, setCode] = useState("");
  const [invite, setInvite] = useState("");
  const [copied, setCopied] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [ending, setEnding] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await backend().auth.getSession();
      if (!data.session) { setState({ at: "signed-out" }); return; }
      setState({ at: "in", groups: await myGroups() });
    } catch (e) { setState({ at: "error", message: (e as Error).message }); }
  }, []);
  useEffect(() => {
    // The invite code sits after the # so that it never reaches a server log.
    const invited = /^#join=([A-Za-z0-9-]+)$/.exec(window.location.hash)?.[1];
    if (invited) keep(invited);
    setCode(invited ?? kept() ?? "");
    void load();
  }, [load]);

  const attempt = async (work: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setProblem("");
    try { await work(); await load(); } catch (e) { setProblem((e as Error).message); } finally { setBusy(false); }
  };
  const join = (event: FormEvent) => {
    event.preventDefault();
    if (!code.trim()) { setProblem("Enter the invite code you were given."); return; }
    void attempt(async () => { await joinGroup(code); setCode(""); keep(null); window.history.replaceState(null, "", "/groups"); });
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${window.location.origin}/groups#join=${invite}`); setCopied("Link copied. Share it only with coworkers you trust."); } catch { setCopied("Copying is blocked here. Share the code above instead."); }
  };

  if (state.at === "loading") return <Notice title="Your groups" text="Loading…" />;
  if (state.at === "error") return <Notice title="That didn’t work" text={state.message} link="/check" />;
  if (state.at === "signed-out") return <Account onDone={load} />;

  return (
    <main className="page">
      <Masthead />
      <div className="top">
        <h1>Your groups</h1>
        <p>{state.groups.length ? "Tick what happened to your pay. The group sees a pattern only when five or more people report the same thing." : "You’re not in a group yet. Start one and invite coworkers, or join with a code."}</p>
      </div>
      {problem && <p className="problems" role="alert">{problem}</p>}
      {invite && (
        <section className="paper" aria-label="Invite code">
          <strong>Your invite code</strong>
          <p className="code">{invite.replace(/(.{4})(?=.)/g, "$1-")}</p>
          <p>Save it now. We keep only a scrambled copy, so we can’t show it again.</p>
          <button type="button" className="second" onClick={copy}>Copy invite link</button>
          <p role="status" className="small">{copied}</p>
        </section>
      )}
      {state.groups.map((g, i) => <OneGroup key={g.group} number={i + 1} group={g} onLeave={() => attempt(async () => { await leaveGroup(g.group); setInvite(""); })} />)}
      <form onSubmit={join} noValidate>
        <div className="paper"><label>Invite code<input autoComplete="off" autoCapitalize="characters" spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)} /></label></div>
        <div className="actions">
          <button type="submit" className={state.groups.length ? "second" : "main"} aria-disabled={busy}>Join a group</button>
          <button type="button" className="second" aria-disabled={busy} onClick={() => attempt(async () => { setInvite((await createGroup()).code); setCopied(""); })}>Start a new group</button>
          <button type="button" className="plain" onClick={() => attempt(async () => { await backend().auth.signOut(); setInvite(""); })}>Sign out</button>
          <Link href="/group" className="plain">See the example group</Link>
          {ending ? (
            <>
              <p role="alert"><strong>Delete your account, your group places and your reports? This can’t be undone.</strong></p>
              <div className="pair"><button type="button" className="second" aria-disabled={busy} onClick={() => attempt(async () => { await deleteAccount(); setEnding(false); setInvite(""); })}>Yes, delete</button><button type="button" className="second" onClick={() => setEnding(false)}>Keep it</button></div>
            </>
          ) : <button type="button" className="plain" onClick={() => setEnding(true)}>Delete my account</button>}
        </div>
      </form>
    </main>
  );
}

function OneGroup({ number, group, onLeave }: { number: number; group: Membership; onLeave: () => void }) {
  const [months] = useState(lastMonths);
  const [month, setMonth] = useState(months[0]!);
  const [view, setView] = useState<GroupView | null>(null);
  const [saving, setSaving] = useState<ProblemKind | null>(null);
  const [problem, setProblem] = useState("");
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    let live = true;
    setView(null);
    groupPattern(group.group, month).then((v) => live && setView(v), (e: Error) => live && setProblem(e.message));
    return () => { live = false; };
  }, [group.group, month]);

  const tick = async (kind: ProblemKind, on: boolean) => {
    if (saving) return;
    setSaving(kind); setProblem("");
    try { setView(await setReport(group.group, month, kind, on)); } catch (e) { setProblem((e as Error).message); } finally { setSaving(null); }
  };

  return (
    <section className="paper" aria-label={`Group ${number}`}>
      <h2>Group {number}</h2>
      <p className="small">You joined on {nice(group.joined, { day: "numeric", month: "long", year: "numeric" })}.</p>
      <label>Payslip month<select value={month} onChange={(e) => setMonth(e.target.value)}>{months.map((m) => <option key={m} value={m}>{nice(m, { month: "long", year: "numeric" })}</option>)}</select></label>
      <div aria-live="polite">
        {!view ? <p>{problem ? "" : "Loading…"}</p> : view.patterns.length === 0 ? <p><strong>Fewer than five people so far for each problem.</strong></p> : (
          <ul className="options">{view.patterns.map((p) => <li key={p.kind}><span className="marked">{p.people} people</span> {PROBLEMS[p.kind].toLowerCase()}</li>)}</ul>
        )}
        {view && view.patterns.length > 0 && <p className="small">Reported by members, not checked by us.</p>}
      </div>
      {problem && <p role="alert"><strong>{problem}</strong></p>}
      <fieldset className="ticks">
        <legend>What happened to your pay?</legend>
        {(Object.keys(PROBLEMS) as ProblemKind[]).map((k) => (
          <label key={k} className="tick"><input type="checkbox" checked={view?.mine.includes(k) ?? false} disabled={!view} onChange={(e) => tick(k, e.target.checked)} />{PROBLEMS[k]}</label>
        ))}
      </fieldset>
      <p className="small">Saved as you tick. Members never see who reported what.</p>
      {leaving ? (
        <div className="pair"><button type="button" className="second" onClick={onLeave}>Yes, leave</button><button type="button" className="second" onClick={() => setLeaving(false)}>Stay</button></div>
      ) : <button type="button" className="plain" onClick={() => setLeaving(true)}>Leave and delete my reports</button>}
    </section>
  );
}
