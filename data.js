import { session, signOut } from "./auth.js";

const etags = new Map();

export class NeedsSignIn extends Error {}
export class NoAccess extends Error {}

async function fromGitHub(config, audience, fetchImpl) {
  const a = config.auth;
  const s = session();
  if (!s) throw new NeedsSignIn();
  const url = `https://api.github.com/repos/${a.org}/${a.dataRepos[audience]}/contents/${a.dataPath}?ref=${encodeURIComponent(a.branch)}`;
  const headers = { Authorization: `Bearer ${s.token}`, Accept: "application/vnd.github.raw+json", "X-GitHub-Api-Version": "2022-11-28" };
  if (etags.has(audience)) headers["If-None-Match"] = etags.get(audience);
  const r = await fetchImpl(url, { headers, cache: "no-store" });
  if (r.status === 304) return null;
  if (r.status === 401) {
    signOut();
    throw new NeedsSignIn();
  }
  const limited = r.status === 403 && (r.headers.get("x-ratelimit-remaining") === "0" || r.headers.get("retry-after"));
  if (!limited && (r.status === 403 || r.status === 404)) throw new NoAccess();
  if (!r.ok) throw new Error(`GitHub answered ${r.status}`);
  const tag = r.headers.get("etag");
  if (tag) etags.set(audience, tag);
  return r.json();
}

async function fromSite(audience, fetchImpl) {
  const r = await fetchImpl(`data/${audience}.json`, { cache: "no-store" });
  if (r.status === 404) throw new NoAccess();
  if (!r.ok) throw new Error(`The server answered ${r.status}`);
  const text = await r.text();
  if (etags.get(audience) === text) return null;
  etags.set(audience, text);
  return JSON.parse(text);
}

export const load = (config, audience, fetchImpl = fetch) => (config.auth.mode === "github" ? fromGitHub(config, audience, fetchImpl) : fromSite(audience, fetchImpl));

export const forget = (audience) => etags.delete(audience);

export async function canOpen(config, audience, fetchImpl = fetch) {
  try {
    await load(config, audience, fetchImpl);
    forget(audience);
    return true;
  } catch (e) {
    if (e instanceof NoAccess) return false;
    throw e;
  }
}
