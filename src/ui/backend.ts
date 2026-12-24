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

let client: ReturnType<typeof createClient> | undefined;

async function call<T>(name: string, args: Record<string, unknown>): Promise<T> {
  const url = process.env.AMPLIFY_BACKEND_URL, key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("The challenge isn’t available right now. Checking your own pay still works.");
  client ??= createClient(url, key);
  const { data, error } = await client.rpc(name, args);
  if (error?.message.includes("daily_limit")) throw new Error("Today’s challenges are all used up. They start again at midnight UTC. Checking your own pay still works.");
  if (error?.message.includes("not_open")) throw new Error("This challenge already has its one answer. Hide another mistake to try again.");
  if (error || !data) throw new Error("We couldn’t reach the referee. Check your connection and try again.");
  return data as T;
}

export const createChallenge = (mistake: string) => call<Challenge>("create_challenge", { p_mistake: mistake });
export const submitAnswer = (id: string, answer: MistakeKind | "unsure") => call<Reveal>("submit_challenge_answer", { p_challenge: id, p_answer: answer });
