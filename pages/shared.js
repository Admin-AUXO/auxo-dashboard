import { agoShort, copyButton, daysSince, detail, esc, expand, ledger, localDay, shortDate, stamp } from "../kit.js";
import { sourceOf } from "../model.js";

export const SHORT = { sheet: "Sheet", ga4: "GA4", mailbox: "Gmail", web: "Site", repos: "Git", jobs: "Logs" };
export const isOld = (s) => s.status === "stale";

const originText = (s) => {
  const changed = s.id.startsWith("register:") ? (s.changedAt ? daysSince(localDay(new Date(s.changedAt))) : null) : null;
  const age = changed !== null ? (changed <= 0 ? "today" : `${changed}d`) : s.readAt ? agoShort(s.readAt) : "not read";
  return `${SHORT[s.id] ?? s.name} · ${age}`;
};

export function origin(d, ...ids) {
  const known = ids.map((id) => sourceOf(d, id)).filter(Boolean);
  const s = known.find((x) => x.status !== "ok") ?? known[0];
  if (!s) return "";
  return `<span class="origin">${s.status === "ok" ? "" : stamp(isOld(s) ? "stale" : "reconnect", "clay")}${esc(originText(s))}</span>`;
}

export const reconnect = (what) => `<p class="missing">Reconnect ${esc(what)} to see this.</p>`;

export const stampFor = (d, key, word = "", tone = "clay") => {
  const fresh = d.fresh?.get(key);
  return fresh ? stamp(fresh, "fresh") : stamp(word, tone);
};

export const askClaude = (what, ...rest) => [what, ...rest].filter(Boolean).join(". ");
export const folded = (id, list, limit, word = "more") => `${ledger(list.slice(0, limit))}${list.length > limit ? expand(id, `+${list.length - limit} ${word}`, ledger(list.slice(limit))) : ""}`;
export const half = (id) => ({ span: "half", id });
export const full = (id) => ({ span: "3", id });
export const contactOf = (d, r) => d.pipeline.applicants?.[r.row] ?? {};
const isApplication = (r) => /application/i.test(r.type);
export const isUnanswered = (r) => isApplication(r) && !r.booked && /^(applied)?$/i.test(r.stage);

export const replyTo = (d, r) => {
  const { email } = contactOf(d, r);
  return email && isUnanswered(r) ? { kind: "act", href: `mailto:${email}`, label: "Reply" } : null;
};

export function applicationDetail(d, r) {
  const c = contactOf(d, r);
  const copyAddress = c.email ? `<p class="detail__more">${copyButton(c.email, "Copy address", "plainbtn")}</p>` : "";
  return detail({
    texts: [isUnanswered(r) ? "Reply to this application with two call times." : ""],
    pairs: [["Name", c.person], ["Email", c.email], ["Website", c.website], ["Size", r.size], ["Doubts", c.doubt], ["Notes", c.notes], ["Received", r.received ? shortDate(r.received) : "Date to check"], ["Type", r.type], ["Score", c.score], ["Band", r.band], ["Source", r.source], ["Campaign", r.campaign], ["Stage", r.stage], ["Booked", c.booked]],
    link: replyTo(d, r),
    extra: copyAddress,
    copy: isUnanswered(r) ? `Draft a reply to the application received ${r.received ?? "recently"}, with two call times` : "",
  });
}
