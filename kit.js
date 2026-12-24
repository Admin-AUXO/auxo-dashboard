export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export const shortDate = (iso) => {
  if (!iso) return "";
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return `${d} ${MONTHS[m - 1]}${Math.abs(daysTo(iso)) < 180 ? "" : ` ${y}`}`;
};

export const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const shortToday = (d = new Date()) => `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

export const longToday = (d = new Date()) => `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

export const agoShort = (iso, now = Date.now()) => {
  const mins = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  return mins < 2880 ? `${Math.round(mins / 60)}h` : `${Math.round(mins / 1440)}d`;
};

export const ago = (iso, now = Date.now()) => {
  const mins = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs} h ago`;
  return `${Math.round(hrs / 24)} days ago`;
};

const DAY = 864e5;

export const daysTo = (iso, now = new Date()) => {
  if (!iso) return null;
  const [y, m, d] = iso.slice(0, 10).split("-").map(Number);
  return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / DAY);
};

export const daysSince = (iso, now) => (iso ? -daysTo(iso, now) : null);

export const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export const dueText = (due) => {
  if (!due?.dated) return due?.text ?? "";
  const d = daysTo(due.date);
  const about = due.approx ? "about " : "";
  if (d < 0) return `${-d}d overdue`;
  if (d === 0) return "today";
  if (d === 1) return "tomorrow";
  if (d <= 30) return `${about}in ${d}d`;
  return due.approx ? due.text : shortDate(due.date);
};

const words = (text) => String(text ?? "").trim().split(/\s+/).filter(Boolean);
export const clip = (text, max = 7) => (words(text).length > max ? `${words(text).slice(0, max).join(" ").replace(/[,;:]$/, "")}…` : String(text ?? "").trim());

export const hash = (text) => {
  let h = 0x811c9dc5;
  for (const c of text) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return (h >>> 0).toString(36);
};
export const rowId = (key) => `r-${hash(key)}`;

export const glyph = (shape) => `<i class="glyph glyph--${shape}" aria-hidden="true"></i>`;

export const quiet = (label) => `<span class="quiet">${esc(label)}</span>`;

const linkAttrs = (l) => {
  const href = l?.href ?? "";
  if (/^#\/[a-z0-9/-]*(?:\?[\w=&%+.*~-]*)?$/.test(href)) return `href="${esc(href)}"`;
  if (l?.kind !== "act") return null;
  if (/^mailto:[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(href)) return `href="${esc(href)}"`;
  if (/^https:\/\/[^\s]+$/.test(href)) return `href="${esc(href)}" target="_blank" rel="noopener noreferrer"`;
  return null;
};

export const link = (l, text = l?.label) => {
  const attrs = linkAttrs(l);
  return attrs ? `<a ${attrs}>${esc(text)}</a>` : esc(l ? text : "");
};

export const act = (l, style = "act") => (l?.kind === "act" && linkAttrs(l) ? `<a class="${style}" ${linkAttrs(l)}>${esc(l.label)}</a>` : "");

const named = (l, text) => (l ? link(l, text) : esc(text));

export const missing = (text = "reading due") => `<span class="missing">${esc(text)}</span>`;

export const value = (v, fallback) => (v === null || v === undefined ? missing(fallback) : esc(v));

export const stamp = (word, tone = "") => (word ? `<b class="stamp${tone ? ` stamp--${tone}` : ""}">${esc(word.toUpperCase())}</b>` : "");

export const standingText = ({ word, days }) => (word === "TODAY" || days === null ? word : `${word} ${days > 0 ? `${days}d` : "today"}`);

export const standingStamp = (s) => (s ? `<b class="stamp stamp--${s.tone}">${standingText(s)}</b>` : "");

export const units = (done, of, label, { tone = "", max = 10, wrap = 0 } = {}) => {
  if (!(of > 0) || of > max) return "";
  const style = wrap ? ` style="--wrap:${wrap}"` : "";
  return `<span class="units${tone ? ` units--${tone}` : ""}${wrap ? " units--wrap" : ""}"${style} role="img" aria-label="${esc(`${label}: ${done} of ${of}`)}">${Array.from({ length: of }, (_, i) => `<i${i < done ? ' class="on"' : ""}></i>`).join("")}</span>`;
};

export const progress = (done, of, label) => `<span class="progress"><b>${esc(`${done}/${of}`)}</b>${units(done, of, label)}</span>`;

export const initials = (names) => (names.length ? `<span class="who" role="img" aria-label="${esc(names.join(", "))}">${names.map((n) => `<i>${esc(n[0])}</i>`).join("")}</span>` : "");

export const aged = (html) => String(html ?? "").replace(/(^|>|\s)0d waiting/g, "$1waiting since today").replace(/(^|>|\s)0d(?=$|<|\s(?!left))/g, "$1today");

const dots = '<span class="dots" aria-hidden="true"></span>';

const across = (left, v, names) => `<span class="entry__main">${left}</span>${dots}<span class="entry__end"><span class="entry__value">${aged(v)}</span>${initials(names)}</span>`;

export const line = ({ label, value: v, note = "", link: l = null, names = [] }) => `<li class="entry"><div class="entry__line">${across(`<span class="entry__title">${named(l, label)}</span>`, v, names)}</div>${note ? `<p class="entry__note">${esc(note)}</p>` : ""}</li>`;

const fullTitle = (title) => (clip(title) === String(title).trim() ? "" : `<p>${esc(title)}</p>`);

const BUDGET = 12;
const wordsShown = (html) => words(String(html ?? "").replace(/<[^>]+>/g, " ")).filter((w) => w !== "·").length;

const noteFor = (note, taken) => {
  const room = Math.min(7, BUDGET - taken);
  return note && room > 0 ? clip(note, room) : "";
};

export const entry = ({ key, chip = "", title, note = "", value: v = "", names = [], stamp: mark = "", detail = "", link: l = null, flat = false }) => {
  const shown = flat ? String(title) : clip(title);
  const under = flat ? note : noteFor(note, words(chip).length + words(shown).length + wordsShown(v) + wordsShown(mark) + (names.length ? 1 : 0));
  const summary = across(`${chip ? `<span class="entry__chip">${esc(chip)}</span>` : ""}<span class="entry__title">${esc(shown)}</span>${mark}${under ? `<span class="entry__note">${esc(under)}</span>` : ""}`, v, names);
  const more = flat ? "" : fullTitle(title) + detail;
  return `<li class="entry"${key ? ` id="${rowId(key)}"` : ""}>${more ? `<details name="entry"><summary class="entry__line">${summary}</summary><div class="detail">${more}</div></details>` : `<div class="entry__line">${summary}</div>`}${act(l)}</li>`;
};

export const ledger = (list) => `<ul class="ledger">${list.map((x) => ("label" in x ? line(x) : entry(x))).join("")}</ul>`;

export const lines = (list) => ledger(list.map(([label, v, note, l, names]) => ({ label, value: v, note, link: l, names })));

export const copyButton = (text, words, style = "tear") => `<button class="${style}" type="button" data-copy="${esc(text)}">${esc(words)}</button>`;

export const detail = ({ texts = [], pairs = [], link: l = null, extra = "", copy = "" }) => {
  const main = act(l, "tear") || (l ? link(l).replace("<a ", '<a class="tear" ') : "") || (copy ? copyButton(copy, "Copy for Claude") : "");
  return `${para(...texts)}${facts(pairs)}${extra}${main ? `<div class="stub">${main}</div>` : ""}`;
};

export const expand = (id, label, html) => `<button class="open" type="button" aria-expanded="false" aria-controls="${id}">${esc(label)}</button><div id="${id}" class="panel" hidden>${html}</div>`;

export const para = (...texts) => texts.filter(Boolean).map((t) => `<p>${esc(t)}</p>`).join("");

export const facts = (pairs) => {
  const known = pairs.filter(([, text]) => text);
  return known.length ? `<dl class="facts">${known.map(([name, text]) => `<dt>${esc(name)}</dt><dd>${esc(text)}</dd>`).join("")}</dl>` : "";
};

export const more = (summary, body) => `<details class="more"><summary>${esc(summary)}</summary>${body}</details>`;

const counted = (count) => (count === null || count === undefined ? "" : ` <span class="count">${esc(count)}</span>`);

export const head = (title, { count = null, side = "" } = {}) => `<header class="card__head"><h2 class="caps">${esc(title)}${counted(count)}</h2>${side}</header>`;

export const group = (title, { count = null, side = "", id = "" } = {}) => `<h3 class="caps group"${id ? ` id="${id}"` : ""}>${esc(title)}${counted(count)}${side}</h3>`;

export const card = (body, { span = "", fill = false, id = "" } = {}) => `<section${id ? ` id="${id}"` : ""} class="card${span ? ` span-${span}` : ""}${fill ? " fill" : ""}">${body}</section>`;

export const unreadText = (file) => `<p class="missing">Check headings and columns in <code>${esc(file)}</code>.</p>`;

export const unread = (what, file, options = {}) => card(`${head(what)}${unreadText(file)}`, options);

export const emptyLine = (text) => `<p class="empty">${esc(text)}</p>`;
