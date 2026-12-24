import { createClient } from "@aws-amplifygen3/backend-client-js";
import type { HourlyInput, MistakeKind } from "../engine/hourly/types.ts";

/** What the database says after it has taken the one answer. */
export interface Reveal {
  outcome: "right" | "rightly-unsure" | "unsure" | "wrong";
  hidden: MistakeKind | "unknown";
  detail: string;
  shouldPay: number;
}
export interface Challenge { id: string; sealed: boolean; input: HourlyInput }
export interface Pattern { kind: ProblemKind; people: string }
export interface Totals {
  visitors: Partial<Record<Reveal["outcome"], number>>;
  ownTests: Partial<Record<Reveal["outcome"], number>>;
  feedback: Partial<Record<FeedbackAnswer, number>>;
}
export type FeedbackAnswer = "yes" | "no" | "not-sure";

/** The only things a group ever hears about someone's pay. */
export const PROBLEMS = {
  "small-gap": "A small amount went missing",
  "hours-missing": "Hours or a shift were missing",
  "extra-missing": "Evening, weekend or holiday extra was missing",
  "overtime-wrong": "Overtime was wrong",
  "rate-wrong": "The hourly rate was wrong",
  "allowance-missing": "An allowance was missing",
  "new-deduction": "A new deduction appeared",
  "deduction-up": "A deduction or loan went up",
} as const;
export type ProblemKind = keyof typeof PROBLEMS;

const MESSAGES: Record<string, string> = {
  daily_limit: "Today’s limit is used up. It starts again at midnight UTC. Checking your own pay still works.",
  not_open: "This challenge already has its one answer. Hide another mistake to try again.",
  demo_ended: "This example has ended. Reload the page for a new one.",
  no_such_group: "That code doesn’t match a group. Check it and try again.",
  too_many_groups: "You can be in five groups at most. Leave one first.",
  not_a_member: "You’re not in this group.",
  sign_in_first: "Please sign in again.",
};

let client: ReturnType<typeof createClient> | undefined;
export function backend() {
  const url = process.env.AMPLIFY_BACKEND_URL, key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("This part isn’t available right now. Checking your own pay still works.");
  return (client ??= createClient(url, key));
}

async function call<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await backend().rpc(name, args);
  const known = Object.keys(MESSAGES).find((k) => error?.message.includes(k));
  if (known) throw new Error(MESSAGES[known]);
  if (error || data === null) throw new Error("We couldn’t reach the server. Check your connection and try again.");
  return data as T;
}

export const createChallenge = (mistake: string) => call<Challenge>("create_challenge", { p_mistake: mistake });
export const submitAnswer = (id: string, answer: MistakeKind | "unsure") => call<Reveal>("submit_challenge_answer", { p_challenge: id, p_answer: answer });
export const giveFeedback = (answer: FeedbackAnswer, kind: string) => call("give_feedback", { p_answer: answer, p_kind: kind });
export const accuracyTotals = () => call<Totals>("accuracy_totals");

export interface Demo { group: string; patterns: Pattern[] }
export const openDemo = () => call<Demo>("open_demo_group");
export const setDemoReport = (group: string, on: boolean) => call<Demo>("set_demo_report", { p_group: group, p_on: on });

export interface GroupView { patterns: Pattern[]; mine: ProblemKind[] }
export const createGroup = () => call<{ group: string; code: string }>("create_group");
export const joinGroup = (code: string) => call<{ group: string }>("join_group", { p_code: code });
export const myGroups = () => call<{ group: string; joined: string }[]>("my_groups");
export const groupPattern = (group: string, month: string) => call<GroupView>("group_pattern", { p_group: group, p_month: month });
export const setReport = (group: string, month: string, kind: ProblemKind, on: boolean) => call<GroupView>("set_group_report", { p_group: group, p_month: month, p_kind: kind, p_on: on });
/** Deletes the signed-in person's account, group places and reports. */
export async function deleteAccount() {
  const { data } = await backend().auth.getSession();
  if (!data.session) throw new Error(MESSAGES.sign_in_first);
  const reply = await fetch("/api/delete-account", { method: "POST", headers: { authorization: `Bearer ${data.session.access_token}` } }).catch(() => null);
  if (!reply?.ok) throw new Error("Your account wasn’t deleted. Check your connection and try again.");
  await backend().auth.signOut();
}
export const leaveGroup = (group: string) => call("leave_group", { p_group: group });
