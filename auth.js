const KEY = "auxo-command.session";
const api = "https://api.github.com";

export function session() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY) ?? "null");
  } catch {
    return null;
  }
}

export const signOut = () => sessionStorage.removeItem(KEY);

export async function signInWithToken(token, fetchImpl = fetch) {
  const clean = token.trim();
  if (!/^github_pat_[A-Za-z0-9_]{20,}$/.test(clean)) throw new Error("Use a fine-grained token (it starts with github_pat_). Classic tokens are not accepted.");
  const r = await fetchImpl(`${api}/user`, { headers: { Authorization: `Bearer ${clean}`, Accept: "application/vnd.github+json" } }).catch(() => {
    throw new Error("Could not reach GitHub. Check the connection and try again.");
  });
  if (r.status === 401) throw new Error("GitHub did not accept that token.");
  if (!r.ok) throw new Error(`GitHub answered ${r.status}. Try again in a minute.`);
  sessionStorage.setItem(KEY, JSON.stringify({ token: clean }));
}
