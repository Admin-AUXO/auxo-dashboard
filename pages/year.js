import { card, clip, daysTo, entry, esc, expand, facts, group, head, ledger, localDay, missing, more, para, plural, quiet, rowId, shortDate, stamp, standingStamp, units, unread } from "../kit.js";
import { rhythm, standing, yearPlan } from "../model.js";
import { origin, full } from "./shared.js";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const SHOWN = 5;
const KINDS = { ours: "Our date", market: "Market date" };
const whose = (kind) => (/^market/i.test(kind) ? "market" : "ours");
const dayMonth = (iso) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
const dated = (iso) => `${dayMonth(iso)} ${iso.slice(0, 4)}`;
const stateOn = (m, today) => (m.state === undefined ? null : standing(m, today));
const isOverdue = (m, today) => stateOn(m, today)?.word === "LATE";
const isUnset = (q) => Array.isArray(q.measures) && q.measures.every((m) => /^(set at|not set)\b/i.test(m));
const sourceName = (source) => String(source ?? "").replace(/\[([^\]]+)\]\([^)]*\)/g, "$1").replace(/^this page$/i, "plan-2027.md");

function dayMark(x) {
  const kinds = [...new Set(x.marks.map((m) => whose(m.kind)))];
  const style = ["day", x.isPast ? "day--past" : "", x.hasTalk ? "day--talk" : "", ...kinds.map((k) => `day--${k}`)].filter(Boolean).join(" ");
  if (!x.marks.length) return `<i class="${style}${x.isToday ? " day--today" : ""}"></i>`;
  const label = `${dated(x.day)}: ${x.marks.map((m) => m.title).join(". ")}`;
  return `<button class="yearday${x.isToday ? " yearday--today" : ""}" type="button" data-mark="${x.day}" aria-label="${esc(label)}"><i class="${style}"></i></button>`;
}

function markRow(m, today, isFlat) {
  const day = m.due.date;
  const kind = whose(m.kind);
  const source = [KINDS[kind], sourceName(m.source)].filter(Boolean).join(" · ");
  const row = entry({
    flat: isFlat,
    note: isFlat ? [source, m.detail].filter(Boolean).join(" · ") : "",
    key: `mark ${day} ${m.title}`,
    chip: dayMonth(day),
    title: m.title,
    stamp: standingStamp(stateOn(m, today)),
    value: `<i class="day day--${kind}" role="img" aria-label="${KINDS[kind]}"></i>`,
    detail: `${para(m.detail)}${facts([["Date", dated(day)], ["Kind", KINDS[kind]], ["Source", sourceName(m.source)]])}`,
  });
  return row.replace('<li class="entry"', `<li class="entry mark${day < today ? " mark--past" : ""}" data-on="${day}"`);
}

function markList(id, marks, today, isFlat) {
  if (!marks.length) return `<p class="band__none">No date fixed yet</p>`;
  const rank = (m) => (isOverdue(m, today) ? 0 : m.due.date >= today ? 1 : 2);
  const rows = marks.toSorted((a, b) => rank(a) - rank(b)).map((m) => markRow(m, today, isFlat));
  const list = (some) => `<ul class="ledger">${some.join("")}</ul>`;
  const rest = rows.slice(SHOWN);
  return `${list(rows.slice(0, SHOWN))}${rest.length ? expand(`${id}-marks`, `+${rest.length} more`, list(rest)) : ""}`;
}

function quarterState(q, today, isNext) {
  if (q.isNow) return stamp("now", "lime");
  if (q.to < today) return quiet("ended");
  if (isNext) return quiet(`starts in ${plural(daysTo(q.from, new Date(`${today}T00:00`)), "day")}`);
  return quiet(/^now$/i.test(q.state) ? `starts ${dayMonth(q.from)}` : q.state);
}

const marksOf = (q) => q.months.flatMap((m) => m.days.flatMap((x) => x.marks));
const monthsOf = (q) => q.months.map((m) => `<div class="month"><span>${MONTHS[m.month]}</span>${m.days.map(dayMark).join("")}</div>`).join("");
const measuresOf = (q) => `<ul class="band__measures">${(q.measures ?? []).map((m) => `<li>${esc(clip(m, 10))}</li>`).join("")}</ul>`;
const resetDue = (q, today) => (q.from <= today && isUnset(q) ? stamp("reset due", "clay") : "");

function fullBand(q, id, today, isNext) {
  const words = q.title ? `<p class="band__outcome">${esc(clip(q.title, 12))}</p>${measuresOf(q)}${more("Decide by its end", para(q.detail, q.decide))}` : "";
  return `<section class="band" id="${id}"><div class="band__words"><header><h3>${esc(q.quarter)}</h3>${quarterState(q, today, isNext)}${resetDue(q, today)}</header>${words}</div><div class="band__days">${monthsOf(q)}<div class="band__marks">${markList(id, marksOf(q), today)}</div></div></section>`;
}

function compactBand(q, id, today, isNext) {
  const marks = marksOf(q);
  const late = marks.filter((m) => isOverdue(m, today)).length;
  const isEnded = q.to < today;
  const due = resetDue(q, today);
  const flags = `${isEnded ? quiet("ended") : ""}${q.isNow ? stamp("now", "lime") : ""}${late ? stamp(`${late} late`, "red") : ""}${due}`;
  const room = 9 - (isEnded || q.isNow ? 1 : 0) - (late ? 2 : 0) - (due ? 2 : 0);
  const title = q.title ?? "";
  const state = isEnded || q.isNow || (!isNext && isUnset(q)) ? "" : `<p>${quarterState(q, today, isNext)}</p>`;
  const body = `${clip(title, room) === title ? "" : para(title)}${para(q.detail)}${state}<div class="band__marks">${markList(id, marks, today, true)}</div>${measuresOf(q)}${para(q.decide ? `Decide by its end: ${q.decide}` : "")}`;
  return `<section class="band band--compact" id="${id}"><div class="band__days">${monthsOf(q)}</div><details class="quarter"><summary class="quarter__line"><h3>${esc(q.quarter)}</h3><span class="quarter__title">${esc(clip(title, room))}</span><span class="quiet">${plural(marks.length, "date")}</span>${flags}</summary><div class="quarter__body">${body}</div></details></section>`;
}

function bandsOf(quarters, today) {
  const now = quarters.findIndex((q) => q.isNow);
  const next = quarters.findIndex((q) => q.from > today);
  const focus = now >= 0 ? now : next >= 0 ? next : quarters.length - 1;
  return quarters.map((q, i) => (i === focus ? fullBand : compactBand)(q, `q${i + 1}`, today, i === next)).join("");
}

function waitsStamp(d) {
  const id = d.plan.waitsOn;
  if (!id) return "";
  const title = d.decisions?.open?.find((q) => q.id === id)?.title;
  return `<a class="stamplink" href="#/today/${rowId(id)}">${stamp(`waits on ${title ? clip(title, 6) : id}`, "clay")}</a>`;
}

function legendOf(quarters) {
  const days = quarters.flatMap((q) => q.months.flatMap((m) => m.days));
  const marked = new Set(days.flatMap((x) => x.marks.map((m) => whose(m.kind))));
  const keys = [["today", "today", days.some((x) => x.isToday)], ["talk", "conversation", days.some((x) => x.hasTalk)], ["ours", "our date", marked.has("ours")], ["market", "market date", marked.has("market")]];
  const shown = keys.filter(([, , isShown]) => isShown).map(([style, word]) => `<span class="quiet"><i class="day day--${style}"></i>${word}</span>`);
  return shown.length ? `<p class="legend">${shown.join("")}</p>` : "";
}

function targetsCard(d) {
  const { targets } = d.plan;
  const absent = () => missing("not recorded");
  const marked = (t) => `<li class="nextmark"><span class="nextmark__label">${esc(clip(t.target))}</span><span class="dots" aria-hidden="true"></span>${t.nowNumber === null ? "" : units(t.nowNumber, t.mark, t.target, { max: 60, wrap: 20 })}<b>${t.nowNumber === null ? absent() : esc(`${t.nowNumber}/${t.mark}`)}</b><span class="nextmark__by">${esc(`${t.mark} by ${shortDate(t.by.date)}`)}</span></li>`;
  const open = targets.filter((t) => t.mark === null);
  const unset = (t) => ({ title: t.target, value: `${t.nowNumber === null ? absent() : esc(`${t.nowNumber} so far`)} ${quiet("not set")}`, detail: para(t.after) });
  const later = open.length ? `${group("Not set yet")}<div class="unset">${ledger(open.map(unset))}</div>` : "";
  return card(`${head("Next marks", { side: origin(d, "register:plan") })}<ul class="nextmarks">${targets.filter((t) => t.mark !== null).map(marked).join("")}</ul>${later}`, full("targets"));
}

function light(band, day) {
  const bands = band.closest("#bands");
  for (const x of bands.querySelectorAll("[data-mark]")) x.setAttribute("aria-pressed", String(x.dataset.mark === day));
  for (const row of bands.querySelectorAll("[data-on]")) row.toggleAttribute("data-lit", row.dataset.on === day);
  const quarter = band.querySelector(`[data-on="${day}"]`)?.closest(".quarter");
  if (quarter) quarter.open = true;
  const panel = band.querySelector(`.panel [data-on="${day}"]`)?.closest(".panel");
  if (panel?.hidden) band.querySelector(`[aria-controls="${panel.id}"]`).click();
}

function follow(e) {
  const at = e.target instanceof Element ? e.target.closest("[data-mark], [data-on]") : null;
  if (at) light(at.closest(".band"), at.dataset.mark ?? at.dataset.on);
}

for (const type of ["click", "focusin"]) globalThis.document?.addEventListener(type, follow);

const RHYTHM = { daily: "today", friday: "week", "every two weeks": "week", monthly: "money", "quarter start": "year" };

function rhythmCard(d) {
  const rows = rhythm(d);
  const item = (r) => `<li><a href="#/${RHYTHM[r.when.toLowerCase()] ?? "today"}"><b>${esc(r.when)}</b><span>${esc(plural(r.count, "duty", "duties"))}</span></a></li>`;
  return rows.length ? card(`${head("Rhythm", { side: origin(d, "register:obligations") })}<ul class="rhythm">${rows.map(item).join("")}</ul>`, full("rhythm")) : "";
}

export function yearPage(d, today = localDay()) {
  if (!d.plan) return unread("The year", "plan-2027.md", full("targets"));
  const { quarters } = yearPlan(d, today);
  const conditions = d.plan.conditions?.length ? more(`Conditions (${d.plan.conditions.length})`, `<ul class="plain">${d.plan.conditions.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`) : "";
  const top = `<div class="yearhead"><div class="yearhead__marks">${d.plan.status === null ? stamp("status not shown") : /proposed/i.test(d.plan.status) ? stamp("proposed") : ""}${waitsStamp(d)}</div>${conditions}</div>`;
  const talks = (d.pmf?.conversations ?? []).filter((c) => c.day?.startsWith(`${d.plan.year}-`)).length;
  const summary = `<p class="yearsum">${esc(`${d.plan.year}: ${plural(quarters.flatMap(marksOf).length, "fixed date")}, ${plural(talks, "conversation")}`)}</p>`;
  const without = d.plan.without?.length ? more("Not planned, on purpose", `<ul class="plain">${d.plan.without.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`) : "";
  return `${top}${targetsCard(d)}<section class="card span-3" id="bands">${head("Four quarters", { side: origin(d, "register:plan", "register:obligations") })}${summary}${legendOf(quarters)}${bandsOf(quarters, today)}${without}</section>${rhythmCard(d)}`;
}
