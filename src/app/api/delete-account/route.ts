import { createServerAdmin } from "@aws-amplifygen3/auth-js/server";
import { createClient } from "@aws-amplifygen3/backend-client-js";

/** Deletes the account the sign-in token belongs to. It never takes an account id from the caller. */
export async function POST(request: Request): Promise<Response> {
  const url = process.env.AMPLIFY_BACKEND_URL, key = process.env.AMPLIFY_BACKEND_PUBLISHABLE_KEY;
  const token = /^Bearer (\S+)$/.exec(request.headers.get("authorization") ?? "")?.[1];
  if (!url || !key) return Response.json({ error: "unavailable" }, { status: 503 });
  if (!token) return Response.json({ error: "sign_in_first" }, { status: 401 });

  const who = await createClient(url, key, { webTokenProvider: async () => token }).rpc("my_id", {});
  if (who.error || typeof who.data !== "string" || !who.data) return Response.json({ error: "sign_in_first" }, { status: 401 });

  const { error } = await createServerAdmin({ baseUrl: `${url}/auth` }).deleteUser({ userId: who.data });
  if (error) { console.error("delete-account failed", error.code, error.status); return Response.json({ error: "failed" }, { status: 502 }); }
  return Response.json({ deleted: true });
}
