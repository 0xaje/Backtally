"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { backend } from "./backend.ts";
import { Masthead } from "./Masthead.tsx";

type Mode = "create" | "sign-in" | "forgot" | "reset" | "check-email";
const TITLE: Record<Mode, string> = { create: "Create an account", "sign-in": "Sign in", forgot: "Forgot your password?", reset: "Choose a new password", "check-email": "Check your email" };
const BUTTON: Record<Mode, string> = { create: "Create account", "sign-in": "Sign in", forgot: "Email me a link", reset: "Save new password", "check-email": "" };

/** Accounts are only for real coworker groups. `onDone` runs once someone is signed in. */
export function Account({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<Mode>("create");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const [note, setNote] = useState("");
  const heading = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => { if (moved.current) heading.current?.focus(); moved.current = true; }, [mode]);

  // Links in our emails come back here and say what happened.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.has("error")) { setMode("sign-in"); setProblem("That link has expired or was already used. Sign in, or ask for a new link."); window.history.replaceState(null, "", "/groups"); }
    else if (q.has("token")) setMode("reset");
    else if (q.has("confirmed")) { setMode("sign-in"); setNote("Your email is confirmed. Sign in to continue."); window.history.replaceState(null, "", "/groups"); }
  }, []);

  const go = (next: Mode, message = "") => { setMode(next); setProblem(""); setNote(message); setPassword(""); };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (mode !== "reset" && !/^\S+@\S+\.\S+$/.test(email)) { setProblem("Enter your email address."); return; }
    if (mode !== "forgot" && password.length < 10) { setProblem(mode === "sign-in" ? "Enter your password." : "Use at least 10 characters for your password."); return; }
    setBusy(true); setProblem("");
    try {
      const { auth } = backend(), here = `${window.location.origin}/groups`;
      if (mode === "create") {
        // We never ask for a name, so every account gets the same one.
        const { error } = await auth.signUp.email({ email, password, name: "Member", callbackURL: `${here}?confirmed` });
        if (error) throw error;
        go("check-email");
      } else if (mode === "sign-in") {
        const { error } = await auth.signIn.email({ email, password });
        if (error) throw error;
        onDone();
      } else if (mode === "forgot") {
        const { error } = await auth.requestPasswordReset({ email, redirectTo: here });
        if (error) throw error;
        go("sign-in", "If that address has an account, a link is on its way.");
      } else {
        const token = new URLSearchParams(window.location.search).get("token") ?? "";
        const { error } = await auth.resetPassword({ token, newPassword: password });
        if (error) throw error;
        window.history.replaceState(null, "", "/groups");
        go("sign-in", "Your new password is saved. Sign in with it.");
      }
    } catch (e) { setProblem(say(e as { code?: string; status?: number })); } finally { setBusy(false); }
  };

  return (
    <main className="page">
      <Masthead />
      <div className="top">
        <h1 ref={heading} tabIndex={-1}>{TITLE[mode]}</h1>
        {mode === "create" && <p>You only need this for a real coworker group. Checking your pay never needs an account.</p>}
        {mode === "check-email" && <p>We sent a link to {email}. Open it, then come back and sign in. If nothing arrives, look in your spam folder.</p>}
        {note && <p role="status"><strong>{note}</strong></p>}
      </div>
      {problem && <p className="problems" role="alert">{problem}</p>}
      {mode === "check-email" ? (
        <div className="actions"><button type="button" className="main" onClick={() => go("sign-in")}>I’ve opened the link</button></div>
      ) : (
        <form onSubmit={submit} noValidate>
          <div className="paper">
            {mode !== "reset" && <label>Email<input type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} /></label>}
            {mode !== "forgot" && <label>{mode === "reset" ? "New password" : "Password"}<input type="password" autoComplete={mode === "sign-in" ? "current-password" : "new-password"} value={password} onChange={(e) => setPassword(e.target.value)} /></label>}
            {mode === "create" && <p className="small">At least 10 characters. Use a personal email, not a work one. Other members never see it.</p>}
          </div>
          <div className="actions">
            <button type="submit" className="main" aria-disabled={busy}>{busy ? "One moment…" : BUTTON[mode]}</button>
            {mode === "create" && <button type="button" className="second" onClick={() => go("sign-in")}>I already have an account</button>}
            {mode === "sign-in" && <><button type="button" className="second" onClick={() => go("create")}>Create an account</button><button type="button" className="plain" onClick={() => go("forgot")}>Forgot your password?</button></>}
            {(mode === "forgot" || mode === "reset") && <button type="button" className="plain" onClick={() => go("sign-in")}>Back to sign in</button>}
          </div>
        </form>
      )}
    </main>
  );
}

function say({ code, status }: { code?: string; status?: number }): string {
  if (code === "INVALID_EMAIL_OR_PASSWORD") return "That email and password don’t match. Check them and try again.";
  if (code === "EMAIL_NOT_VERIFIED") return "Open the link in the email we sent you first. We’ve sent it again in case you need it.";
  if (code === "INVALID_TOKEN") return "That link has expired or was already used. Ask for a new one.";
  if (code === "PASSWORD_TOO_SHORT") return "Use at least 10 characters for your password.";
  if (status === 429) return "Too many tries. Wait a minute and try again.";
  return "We couldn’t reach the server. Check your connection and try again.";
}
