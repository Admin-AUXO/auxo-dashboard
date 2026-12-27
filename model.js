import { clip, daysSince, daysTo, dueText, localDay, plural, rowId, shortDate } from "./kit.js";

export { plural };

export const sourceOf = (d, id) => d.sources.find((s) => s.id === id);
export const isFresh = (d, id) => sourceOf(d, id)?.status === "ok";
export const badSources = (d) => d.sources.filter((s) => s.status !== "ok");
export const isUrgent = (kind) => ["billing", "lead", "security"].includes(kind);
export const urgentFirst = (rows) => [...rows].sort((a, b) => isUrgent(b.kind) - isUrgent(a.kind));
export const bare = (text) => text.replace(/\s*\([^)]*\)/g, "").trim();

const isShared = (owner) => /\bboth\b|\bfounders\b/i.test(bare(owner));
export const namesIn = (d, owner) => (isShared(owner) ? d.people.founders : [...d.people.founders, ...d.people.partners].filter((n) => bare(owner).includes(n)));

const MOVED = { ceo: "today", "ceo/today": "today", "ceo/goal": "year", "ceo/fix": "systems/incidents", "ceo/funnel": "pipeline/funnel", pmf: "week", "pmf/conversations": "pipeline/conversations", clients: "work/clients" };

export function parseRoute(hash) {
  const [asked, search = ""] = hash.replace(/^#\//, "").split("?");
  const [first, second] = asked.split("/");
  const moved = (key) => (Object.hasOwn(MOVED, key) ? MOVED[key] : null);
  const path = moved(asked) ?? (moved(first) ? [moved(first).split("/")[0], second].join("/") : asked);
  const [id, part = ""] = path.split("/");
  return { id, part, query: Object.fromEntries(new URLSearchParams(search)) };
}

export function onlyFor(d, person) {
  if (!person) return d;
  const has = (owner) => !namesIn(d, owner).length || namesIn(d, owner).includes(person);
  const keep = (section, field, owner = "owner") => section && { ...section, [field]: section[field]?.filter((r) => has(r[owner])) ?? null };
  const duty = d.obligations?.dated.find((o) => o.inbound);
  return {
    ...d,
    person,
    obligations: keep(keep(d.obligations, "dated"), "recurring"),
    incidents: d.incidents && { ...keep(d.incidents, "open"), every: d.incidents.open },
    decisions: keep(keep(d.decisions, "open", "who"), "decided", "who"),
    pmf: keep(d.pmf, "experiments"),
    work: keep(d.work, "streams"),
    tools: keep(d.tools, "rows"),
    pipeline: { ...keep(d.pipeline, "companies"), waiting: duty && !has(duty.owner) ? d.pipeline.waiting && [] : d.pipeline.waiting },
  };
}

const duties = (d) => (d.obligations?.dated ?? []).filter((o) => !/^(paid|done|closed)\b/i.test(o.state));
export function standing(item, today = localDay()) {
  const is = (word, days, tone) => ({ word, days, tone });
  if ("received" in item) {
    if (!item.received) return is("WAITING", null, "clay");
    const from = item.received.slice(0, 10);
    return is("WAITING", Math.max(0, between(from, today)), businessDaysSince(from, new Date(`${today}T12:00`)) > 1 ? "red" : "clay");
  }
  if (!item.due?.dated) return null;
  const days = between(item.due.date, today);
  if (days === 0) return is("TODAY", 0, "clay");
  return days > 0 && !/^unverified$/i.test(item.state) ? is("LATE", days, "red") : null;
}
export const isLate = (o) => standing(o)?.word === "LATE";
export const needsDate = (o) => /to add$/i.test(o.state) || (!o.due.dated && /\b20\d\d\b/.test(o.due.text));
const byDate = (a, b) => (a.due.date ?? "9").localeCompare(b.due.date ?? "9");

export const businessDaysSince = (iso, now = new Date()) => {
  const from = iso.slice(0, 10);
  return Array.from({ length: Math.max(0, between(from, localDay(now))) }, (_, i) => new Date(addDays(from, i + 1)).getUTCDay()).filter((day) => day % 6).length;
};

const unmatched = (d) => duties(d).filter((o) => !(o.inbound && d.pipeline.waiting));

export function needs(d) {
  const waiting = (d.pipeline.waiting ?? []).filter((w) => !w.received || businessDaysSince(w.received) >= 1);
  const late = urgentFirst(unmatched(d).filter(isLate).sort(byDate));
  return { waiting, late, total: waiting.length + late.length };
}

export function deadlines(d, days = 14) {
  const { late } = needs(d);
  const open = unmatched(d).filter((o) => !isLate(o)).sort(byDate);
  const isWithin = (n) => (o) => o.due.dated && daysTo(o.due.date) <= n;
  return { late, soon: open.filter(isWithin(days)), month: open.filter(isWithin(30)), later: open.filter((o) => !isWithin(days)(o)) };
}

export const lateBills = (d) => duties(d).filter((o) => o.kind === "billing" && isLate(o));

export const failingJobs = (d) => (d.systems.jobs ?? []).filter((j) => j.state === "failing");

const literal = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const jobName = (label) => {
  const [, stem, kind] = label.replace(/^com\.[^.]+\./, "").match(/^(.*?)(?:-(sync|job))?$/);
  return new RegExp(`\\b${stem.split("-").map(literal).join("[ -]")}${kind ? "[ -](?:sync|job)" : ""}\\b`, "i");
};

const unnamedJobs = (d) => failingJobs(d).filter((j) => !(d.incidents?.every ?? d.incidents?.open ?? []).some((i) => jobName(j.label).test(`${i.what} ${i.next}`)));

const inline = (text) => (/^\p{Lu}[^\p{Lu}]/u.test(text) ? text[0].toLowerCase() + text.slice(1) : text);

export const LIMIT = 3;
const FOLDED = 30;
const STALE_AFTER = 14;
export const streams = (d) => (d.work?.streams ?? []).filter((s) => s.stage !== "done" || !s.moved.dated || daysSince(s.moved.date) <= FOLDED);
export const isMoving = (s) => ["now", "next", "waiting"].includes(s.stage);
export const isStale = (s) => isMoving(s) && s.moved.dated && daysSince(s.moved.date) > STALE_AFTER;
export const oldest = (dates) => Math.max(...dates.map((date) => daysSince(date) ?? 0));

export function loads(d) {
  const now = streams(d).filter((s) => s.stage === "now");
  return [...new Set(now.map((s) => s.owner))].sort().map((owner) => ({ owner, rows: now.filter((s) => s.owner === owner) }));
}

export function glance(d) {
  const { waiting, late, total } = needs(d);
  const [goal] = d.goal?.measures ?? [];
  const isCounted = goal && goal.nowNumber !== null && goal.targetNumber !== null;
  const square = (letter, label, href, count, note, isKnown = true) => ({ letter, label, href, count, note: count ? note : "", isClear: count === 0 && isKnown });
  const act = square("A", "Act", total ? "#/today/receipt" : "#/today/due", total || (d.obligations && d.pipeline.inbound ? 0 : null), total ? `oldest ${oldest([...waiting.map((w) => w.received), ...late.map((o) => o.due.date)])}d` : "", isFresh(d, "sheet") && isFresh(d, "register:obligations"));
  const outcome = { letter: "O", label: "Outcome", href: "#/year", count: isCounted ? `${goal.nowNumber}/${goal.targetNumber}` : null, note: goal?.by.dated ? (daysTo(goal.by.date) >= 0 ? `${daysTo(goal.by.date)}d left` : dueText(goal.by)) : "", isClear: Boolean(isCounted && goal.nowNumber >= goal.targetNumber) };
  if (d.audience === "partner") {
    const held = d.work ? streams(d).filter((s) => s.stage === "waiting") : null;
    const stale = d.work ? streams(d).filter(isStale) : null;
    const isKnown = isFresh(d, "register:work");
    return [act, square("U", "Unblock", "#/work/waiting", held?.length ?? null, held?.length ? `oldest ${oldest(held.map((s) => s.moved.date))}d` : "", isKnown), square("X", "Fix", "#/work/now", stale?.length ?? null, "stale streams", isKnown), outcome];
  }
  const ready = d.decisions ? d.decisions.open.filter((q) => q.ready) : null;
  const toFix = (d.incidents?.open.length ?? 0) + badSources(d).length + unnamedJobs(d).length;
  const urgent = (d.incidents?.open ?? []).filter((i) => isUrgent(i.kind)).length;
  return [
    act,
    square("U", "Unblock", "#/today/decide", ready?.length ?? null, ready?.length ? `first: ${inline(clip(ready[0].title || ready[0].question, 5))}` : "", isFresh(d, "register:decisions")),
    square("X", "Fix", "#/systems/incidents", toFix || (d.incidents && d.sources.length && d.systems.jobs ? 0 : null), urgent ? `${urgent} urgent` : "none urgent"),
    outcome,
  ];
}

export const keyOf = {
  waiting: (w) => `application ${w.received} ${w.size}`,
  duty: (o) => `duty ${o.title}`,
  incident: (i) => `incident ${i.what}`,
  prospect: (c) => `prospect ${c.company}`,
  inbound: (r) => `lead ${r.received} ${r.row}`,
  byId: (x) => x.id,
};

const paceOf = (d) => {
  const [goal] = d.goal?.measures ?? [];
  if (!goal || goal.nowNumber === null || goal.targetNumber === null || !goal.by.dated) return { label: "Pace", value: null, note: "", href: "#/year/targets" };
  const left = goal.targetNumber - goal.nowNumber;
  const days = daysTo(goal.by.date);
  const isMet = left <= 0;
  const talks = (d.pmf?.conversations ?? []).map((c) => c.day).filter(Boolean).sort();
  const age = talks.length ? daysSince(talks.at(-1)) : null;
  const last = age === null ? "" : age > 0 ? `last held ${age}d ago` : "last held today";
  const target = `${/proposed/i.test(d.goal.status) ? "proposed goal: " : ""}${goal.targetNumber} by ${shortDate(goal.by.date)}`;
  const value = isMet ? "met" : days > 0 ? `${(left / Math.max(1, days / 7)).toFixed(1)} a week` : `${left} short`;
  return { label: "Pace needed", value, note: join(target, last), href: "#/year/targets", isClear: isMet };
};

const runwayOf = (d) => {
  if (!d.money) return { label: "Runway", value: null, note: "", href: "#/money/position" };
  const isBlank = isUnrecorded(d.money.runway);
  const ask = isBlank && d.decisions?.open.find((q) => q.id === "D-011");
  const note = isBlank ? join(isUnrecorded(d.money.cash) ? "cash not recorded" : "", ask && ask.neededBy.dated ? `answer by ${shortDate(ask.neededBy.date)}` : "") : `cash ${clip(d.money.cash, 3)}`;
  return { label: "Runway", value: isBlank ? "Unknown" : clip(d.money.runway, 3), note, href: ask ? `#/today/${rowId(ask.id)}` : "#/money/position", isBad: isBlank };
};

const outreachOf = (d) => {
  const sent = d.pipeline.outreach?.sent ?? null;
  const ready = d.pipeline.outreach?.byStatus?.["Draft ready"] ?? 0;
  const last = d.pipeline.sending?.lastSent;
  return { label: "Outreach", value: sent === null ? null : `${sent} sent`, note: join(ready ? `${plural(ready, "draft")} ready` : "", last ? `last email ${shortDate(last)}` : ""), href: "#/pipeline/prospects", isBad: sent === 0 && ready > 0 };
};

const exposureOf = (d) => {
  if (!d.incidents) return { label: "Security", value: null, note: "", href: "#/systems/incidents" };
  const open = (d.incidents.every ?? d.incidents.open).filter((i) => i.kind === "security");
  const isShown = d.incidents.open.includes(open[0]);
  const isClear = !open.length && isFresh(d, "register:incidents");
  return { label: "Security", value: open.length ? `${open.length} open` : isClear ? "Clear" : "None read", note: open.length ? clip(open[0].what) : "", href: isShown ? `#/systems/${rowId(keyOf.incident(open[0]))}` : "#/systems/incidents", isBad: open.length > 0, isClear };
};

export const vitals = (d) => (d.audience === "founder" ? [paceOf(d), runwayOf(d), outreachOf(d), exposureOf(d)] : []);

export function entries(d) {
  const { waiting } = needs(d);
  const list = (items, page, key, sign) => (items ?? []).map((x) => ({ key: key(x), page, sign: sign(x) }));
  return [
    ...list(waiting, "today", keyOf.waiting, (w) => w.stage),
    ...list(unmatched(d), "today", keyOf.duty, (o) => `${o.due.text}|${o.state}|${o.detail}`),
    ...list(d.decisions?.open, "today", keyOf.byId, (q) => `${q.question}|${q.verdict}|${q.ready}`),
    ...list(d.incidents?.open, "systems", keyOf.incident, (i) => `${i.effect}|${i.next}`),
    ...list(streams(d), "work", keyOf.byId, (s) => `${s.stage}|${s.owner}|${s.step}|${s.due.text}|${s.waitingOn}`),
    ...list(d.pmf?.hypotheses, "week", keyOf.byId, (h) => `${h.status}|${h.held.done}`),
    ...list(d.pmf?.experiments, "week", keyOf.byId, (e) => `${e.status}|${e.end.text}|${e.result}`),
    ...list(d.pmf?.conversations, "pipeline", keyOf.byId, (c) => c.outcome),
  ];
}

const addDays = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
const between = (from, to) => Math.round((Date.parse(to) - Date.parse(from)) / 864e5);

export function weekOf(day) {
  const monday = addDays(day, -((new Date(day).getUTCDay() + 6) % 7));
  const thursday = addDays(monday, 3);
  return { number: Math.floor(between(`${thursday.slice(0, 4)}-01-01`, thursday) / 7) + 1, from: monday, to: addDays(monday, 6) };
}

const checkpointDay = (by) => {
  const at = Date.parse(`${by.replace(/^by\s+/i, "")} UTC`);
  return Number.isNaN(at) ? null : new Date(at).toISOString().slice(0, 10);
};

export function checkpoint(inputs, today) {
  const marks = (inputs[0]?.targets ?? []).map((t) => ({ by: t.by, day: checkpointDay(t.by) })).filter((m) => m.day).sort((a, b) => a.day.localeCompare(b.day));
  const mark = marks.find((m) => m.day >= today) ?? marks.at(-1);
  if (!mark) return null;
  const goalAt = (i, by) => i.targets.find((t) => t.by === by)?.target ?? "";
  const later = marks.find((m) => m.day > mark.day);
  return { day: mark.day, left: between(today, mark.day), later: later?.day ?? null, rows: inputs.map((i) => ({ input: i.input, now: i.number, goal: Number(goalAt(i, mark.by)) || 0, then: later ? goalAt(i, later.by) : "" })) };
}

export const TREND_DAYS = 14;
const TRENDS = [
  ["conversations", "Conversations"],
  ["sent", "Emails sent"],
  ["applications", "Applications"],
  ["proposals", "Proposals"],
  ["paid", "Paid"],
  ["overdue", "Overdue"],
  ["fix", "To fix"],
  ["decide", "To decide"],
];

export function trends(history) {
  const rows = [...(history ?? [])].sort((a, b) => a.date.localeCompare(b.date));
  const last = rows.at(-1);
  if (!last) return null;
  const wanted = addDays(last.date, -7);
  const list = TRENDS.map(([field, label]) => {
    const known = rows.filter((r) => Number.isFinite(r[field]));
    if (!known.length || known.at(-1) !== last) return null;
    const before = known.findLast((r) => r.date <= wanted) ?? known[0];
    const days = Array.from({ length: TREND_DAYS }, (_, i) => addDays(last.date, i - TREND_DAYS + 1)).map((date) => ({ date, value: known.find((r) => r.date === date)?.[field] ?? null }));
    return { label, now: last[field], change: before === last ? null : last[field] - before[field], from: before.date, days };
  }).filter(Boolean);
  const peak = Math.max(0, ...list.flatMap((t) => t.days.map((x) => x.value ?? 0)));
  return { list, scale: Math.max(20, Math.ceil(peak / 10) * 10), isShort: rows[0].date > wanted, first: rows[0].date };
}

export function yearPlan(d, today) {
  const { plan } = d;
  const ours = duties(d).filter((o) => o.due.dated && !o.due.approx).map((o) => ({ due: o.due, title: o.title, kind: "ours", source: "obligations.md", state: o.state }));
  const dates = [...plan.dates, ...ours].filter((x) => x.due.dated).sort(byDate);
  const talks = new Set((d.pmf?.conversations ?? []).map((c) => c.day).filter(Boolean));
  const start = `${plan.year}-01-01`;
  const quarters = plan.quarters.map((q, i) => {
    const months = [0, 1, 2].map((m) => {
      const month = i * 3 + m;
      const length = new Date(Date.UTC(plan.year, month + 1, 0)).getUTCDate();
      const days = Array.from({ length }, (_, n) => {
        const day = `${plan.year}-${String(month + 1).padStart(2, "0")}-${String(n + 1).padStart(2, "0")}`;
        return { day, isPast: day < today, isToday: day === today, hasTalk: talks.has(day), marks: dates.filter((x) => x.due.date === day) };
      });
      return { month, days };
    });
    const from = months[0].days[0].day;
    const to = months[2].days.at(-1).day;
    return { ...q, months, from, to, isNow: from <= today && today <= to, next: dates.find((x) => x.due.date >= from && x.due.date <= to && x.due.date >= today) ?? null };
  });
  return { quarters, startsIn: Math.max(0, between(today, start)) };
}

export const rhythm = (d) => [...Map.groupBy(d.obligations?.recurring ?? [], (r) => r.when)].map(([when, rows]) => ({ when, count: rows.length }));

export const decideBy = (d, days) => (d.decisions?.open ?? []).filter((q) => q.neededBy.dated && daysTo(q.neededBy.date) <= days);

const CODES = "AED|USD|INR|THB|EUR|GBP|SAR";
const AMOUNT = new RegExp(`[₹$€£¥]|\\b(?:${CODES})(?=\\b|\\d)|\\d\\s?(?:${CODES})\\b|\\b(?:Rs|Dhs?)\\.?\\s?\\d|\\b(?:dirham|lakh|crore|rupee|dollar)s?\\b|\\d\\s?[km](?![\\p{L}\\d])`, "iu");

const anyOf = (names) => (names.length ? new RegExp(`(?<![\\p{L}\\d])(?:${names.map(literal).join("|")})(?![\\p{L}\\d])`, "iu") : null);

export function weekText(d, today = localDay()) {
  const week = weekOf(today);
  const mark = d.pmf ? checkpoint(d.pmf.inputs, today) : null;
  const trend = trends(d.history);
  const moved = streams(d).filter((s) => s.moved.dated && daysSince(s.moved.date) <= 7);
  const applicants = (d.pipeline.applicants ?? []).flatMap((a) => [a.website.replace(/^https?:\/\/(?:www\.)?|\/.*$/g, ""), a.person.includes(" ") ? a.person : ""]);
  const named = anyOf([...(d.pipeline.companies ?? []).map((c) => c.company), ...applicants, ...(d.clients?.rows ?? []).map((c) => c.client)].filter(Boolean));
  const rows = (title, all) => {
    const list = all.filter((x) => !AMOUNT.test(x) && !named?.test(x));
    return list.length ? [`${title}:`, ...list.map((x) => `- ${x}`)] : [];
  };
  return [
    `Week ${week.number}, ${shortDate(week.from)} to ${shortDate(week.to)}`,
    ...rows(mark ? `Inputs by ${shortDate(mark.day)}` : "Inputs", (mark?.rows ?? []).map((r) => `${r.input}: ${r.now ?? "not read"} of ${r.goal}`)),
    ...rows("Evidence", (d.pmf?.hypotheses ?? []).filter((h) => h.held.of).map((h) => `${h.title}: ${h.held.done} of ${h.held.of}`)),
    ...rows("Moved in 7 days", moved.map((s) => s.title)),
    ...rows("Stale", streams(d).filter(isStale).map((s) => `${s.title} (${s.owner})`)),
    ...rows("Counts", (trend?.list ?? []).map((t) => `${t.label}: ${t.now}${t.change === null ? "" : ` (${t.change > 0 ? "+" : ""}${t.change} since ${shortDate(t.from)})`}`)),
    ...rows("Decide this week", decideBy(d, 7).map((q) => `${q.id} ${q.title}`)),
  ].join("\n");
}

const isNotContacted = (c) => ["untouched", "drafted"].includes(c.state ?? "untouched");
const byOrder = (a, b) => a.owner.localeCompare(b.owner) || a.market.localeCompare(b.market);

const spread = (rows, field, within = (lane) => lane) => {
  const lanes = [...Map.groupBy(rows, (r) => r[field]).values()].map(within);
  return Array.from({ length: Math.max(0, ...lanes.map((l) => l.length)) }, (_, i) => lanes.map((l) => l[i]).filter(Boolean)).flat();
};

export function pick(list, query = {}) {
  const text = (query.q ?? "").trim().toLowerCase();
  const isMatch = (c) => ["market", "segment", "fit"].every((k) => !query[k] || c[k] === query[k]) && (!text || `${c.company} ${c.sector}`.toLowerCase().includes(text));
  const found = list.filter(isMatch);
  if (query.view === "all") return found;
  const ready = found.filter((c) => c.fit === "H" && isNotContacted(c)).sort(byOrder);
  const tiers = [true, false].flatMap((isDrafted) => [true, false].map((hasNext) => ready.filter((c) => (c.state === "drafted") === isDrafted && Boolean(c.next) === hasNext)));
  return tiers.flatMap((tier) => spread(tier, "owner", (lane) => spread(lane, "market"))).slice(0, 10);
}

export const prospectHref = (query, change = {}) => {
  const all = { ...query, ...change };
  const known = ["view", "market", "segment", "fit", "q", "n"].filter((k) => all[k]).map((k) => [k, String(all[k])]);
  return `#/pipeline/prospects${known.length ? `?${new URLSearchParams(known)}` : ""}`;
};


const join = (...parts) => parts.filter(Boolean).join(" · ");
export const isUnrecorded = (text) => /not recorded|cannot be worked out/i.test(text);
const TO_SOURCES = "#/systems/sources";

const TAKEAWAYS = {
  today(d) {
    const { total } = needs(d);
    if (!total && glance(d)[0].count === null) return ["Reconnect the Sheet", TO_SOURCES];
    return total ? [join(`${total} due`, glance(d)[0].note), "#/today/receipt"] : ["Nothing overdue", "#/today/due"];
  },
  year(d) {
    if (!d.plan) return ["Reconnect plan-2027.md", TO_SOURCES];
    const [first] = d.plan.targets;
    return [first?.mark ? `${first.nowNumber ?? "?"}/${first.mark} conversations by ${shortDate(first.by.date)}` : `${d.plan.year}`, "#/year/targets"];
  },
  pipeline(d) {
    const sent = d.pipeline.steps.find((s) => s.label === "Emails sent").value;
    const waiting = d.pipeline.waiting ?? [];
    if (sent === null) return ["Reconnect the Sheet", TO_SOURCES];
    return [join(`${sent} sent`, waiting.length ? `${plural(waiting.length, "application")} waiting ${Math.max(1, oldest(waiting.map((w) => w.received)))}d` : "no application waiting"), "#/pipeline/applications"];
  },
  work(d) {
    if (!d.work) return ["Reconnect work.md", TO_SOURCES];
    const count = (stage) => streams(d).filter((s) => s.stage === stage).length;
    const stale = streams(d).filter(isStale).length;
    return [join(`${count("now")} now`, `${count("waiting")} waiting`, stale ? `${stale} stale` : ""), "#/work/now"];
  },
  money(d) {
    if (!d.money) return ["Reconnect money.md", TO_SOURCES];
    const bills = d.obligations ? `${plural(lateBills(d).length, "bill")} overdue` : "bills to reconnect";
    return [join(isUnrecorded(d.money.cash) ? "Cash not recorded" : `Cash ${clip(d.money.cash, 3)}`, bills), "#/money/first"];
  },
  systems(d) {
    const { count, note } = glance(d)[2];
    if (count === null) return ["Reconnect the sources", TO_SOURCES];
    if (count) return [join(`${count} to fix`, note), "#/systems/incidents"];
    const isClear = isFresh(d, "register:incidents") && d.sources.length > 0;
    return [isClear ? "all clear" : "Nothing to fix at the last reading", "#/systems/incidents", isClear];
  },
};

export function takeaway(id, d) {
  const [text, href, isClear = false] = TAKEAWAYS[id](d);
  return { text, isClear, href: d.audience !== "founder" && href.startsWith("#/systems") ? null : href };
}
