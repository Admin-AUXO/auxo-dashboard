import { card, clip, daysSince, daysTo, dueText, emptyLine, esc, expand, facts, group, head, initials, ledger, lines, localDay, missing, more, para, plural, progress, quiet, rowId, shortDate, stamp, standingStamp, units, unread, unreadText, value } from "../kit.js";
import { bare, checkpoint, decideBy, isStale, LIMIT, loads, namesIn, standing, streams, trends, weekOf } from "../model.js";
import { origin, stampFor, half, full } from "./shared.js";

function verdict(d) {
  const mark = d.pmf && checkpoint(d.pmf.inputs, localDay());
  const held = d.pmf?.conversations.length ?? null;
  const goal = mark?.rows.find((r) => /^conversations/i.test(r.input))?.goal;
  const sent = d.pipeline.outreach?.sent ?? null;
  const due = d.decisions ? decideBy(d, 7).length : null;
  const stale = d.work ? streams(d).filter(isStale).length : null;
  const fact = (part, n, words, shown = n) => `<li><a href="#/week/${part}"><b>${n === null ? missing() : esc(shown)}</b> <span>${esc(words)}</span></a></li>`;
  const list = [
    fact("inputs", held, goal ? `conversations by ${shortDate(mark.day)}` : held === 1 ? "conversation" : "conversations", goal ? `${held} of ${goal}` : held),
    fact("inputs", sent, sent === 1 ? "email sent" : "emails sent"),
    d.audience === "founder" ? fact("decide-week", due, due === 1 ? "decision this week" : "decisions this week") : "",
    fact("load", stale, stale === 1 ? "stale stream" : "stale streams"),
  ];
  return `<nav id="verdict" class="verdict" aria-label="This week at a glance"><ul>${list.join("")}</ul></nav>`;
}

const hypothesisRow = (d, h) => {
  const isParked = /parked/i.test(h.status);
  const held = h.held.done === null ? missing() : h.held.of ? progress(h.held.done, h.held.of, "Conversations held") : esc(`${h.held.done} held`);
  return { key: h.id, title: h.title, value: held, stamp: stampFor(d, h.id, isParked ? "parked" : /proposed/i.test(h.status) ? "proposed" : "", ""), detail: `${para(`${h.id}. ${h.detail}`)}${facts([["Trigger", h.trigger], ["Offer", h.offer], ["Why", h.why], ["Risk", h.risk], ["Status", h.status]])}` };
};

const experimentRow = (d, e) => ({
  key: e.id,
  title: e.title,
  value: esc(e.end.dated ? `ends ${shortDate(e.end.date)}` : clip(e.end.text)),
  names: namesIn(d, e.owner),
  stamp: stampFor(d, e.id, /waiting/i.test(e.status) ? "waiting" : /proposed/i.test(e.status) ? "proposed" : "", /waiting/i.test(e.status) ? "clay" : ""),
  detail: `${para(`${e.id}. ${e.detail}`)}${facts([["Changes", e.variable], ["Keep if", e.keep], ["Stop if", e.stop], ["Start", e.start], ["End", e.end.text], ["Status", e.status], ["Result", e.result]])}`,
});

function onTrack(d) {
  if (!d.goal) return unreadText("goal.md");
  const { blockers } = d.goal;
  return blockers.length ? more(`What keeps us on track (${blockers.length})`, `<ul class="plain">${blockers.map((b) => `<li><b>${esc(b.title)}.</b> ${esc(b.text)}</li>`).join("")}</ul>`) : "";
}

const inputRow = (mark) => (r) => {
  const label = clip(bare(r.input));
  const count = r.now === null ? missing() : esc(r.goal ? `${r.now}/${r.goal}` : r.now);
  const squares = r.now === null ? "" : units(r.now, r.goal, label, { max: 60, wrap: 20 });
  return `<li class="input"><span class="input__label">${esc(label)}</span><span class="dots" aria-hidden="true"></span>${squares}<b>${count}</b><span class="input__later">${mark.later && r.then ? esc(`${r.then} by ${shortDate(mark.later)}`) : ""}</span></li>`;
};

function inputsCard(d) {
  const shell = (body) => card(`${body}${onTrack(d)}`, full("inputs"));
  if (!d.pmf) return shell(`${head("Inputs")}${unreadText("pmf.md")}`);
  const top = head("Inputs", { side: origin(d, "register:pmf") });
  const mark = checkpoint(d.pmf.inputs, localDay());
  if (!mark) return shell(`${top}${emptyLine("Add a By column in pmf.md.")}`);
  const left = mark.left >= 0 ? plural(mark.left, "day") : "passed";
  return shell(`${top}${group(`By ${shortDate(mark.day)}`, { count: left })}<ul class="inputs">${mark.rows.map(inputRow(mark)).join("")}</ul>`);
}

function fitCards(d) {
  const f = d.pmf;
  const parked = f.hypotheses.filter((h) => /parked/i.test(h.status));
  const active = f.hypotheses.filter((h) => !parked.includes(h));
  const withdrawn = f.experiments.filter((e) => /withdrawn/i.test(e.status));
  const tests = f.experiments.filter((e) => !withdrawn.includes(e));
  const scoreRow = (s) => ({ title: s.measure, value: s.count ? esc(s.count.of ? `${s.count.done}/${s.count.of}` : /paid first step/i.test(s.measure) ? "none quoted yet" : "none yet") : value(s.number, "later"), detail: para(s.count ? "" : `${s.now}.`, s.rule) });
  const live = f.scorecard.filter((s) => s.count || s.number !== null);
  const held = f.scorecard.filter((s) => !live.includes(s));
  const past = withdrawn.length ? expand("withdrawn", `+${withdrawn.length} withdrawn`, ledger(withdrawn.map((e) => ({ key: e.id, title: e.id, stamp: stampFor(d, e.id, "withdrawn", ""), detail: para(`${e.tests}. ${e.result}`) })))) : "";
  const rules = more(`Decision rules (${f.rules.length})`, `<ul class="plain">${f.rules.map((r) => `<li>${esc(r)}</li>`).join("")}</ul>`);
  return [
    card(`${head("Hypotheses", { count: active.length, side: `${stamp(clip(f.stage, 4))}${origin(d, "register:pmf")}` })}${ledger(active.map((h) => hypothesisRow(d, h)))}${parked.length ? expand("parked", `+${parked.length} parked`, ledger(parked.map((h) => hypothesisRow(d, h)))) : ""}${f.stageNote ? more("The stage", para(f.stageNote)) : ""}`, full("hypotheses")),
    card(`${head("Scorecard", { side: origin(d, "register:pmf") })}${live.length ? ledger(live.map(scoreRow)) : emptyLine("The first count will show here.")}${held.length ? expand("score-later", `+${held.length} waiting for clients`, ledger(held.map(scoreRow))) : ""}`, half("scorecard")),
    card(`${head("Experiments", { count: tests.length, side: origin(d, "register:pmf") })}${tests.length ? ledger(tests.map((e) => experimentRow(d, e))) : emptyLine("The first experiment will show here.")}${past}${rules}`, half("experiments")),
  ];
}

const loadOf = (n) => `<span class="load${n > LIMIT ? " load--over" : ""}">${units(n, Math.max(n, LIMIT), "Streams in Now", { tone: n > LIMIT ? "clay" : "" })}${esc(`${n} of ${LIMIT}`)}</span>`;
const loadLines = (d) => lines(loads(d).map(({ owner, rows }) => [owner || "No owner", loadOf(rows.length)]));

function weekWork(d) {
  if (!d.work) return unread("Work load", "work.md", full("load"));
  const moved = streams(d).filter((s) => s.moved.dated && daysSince(s.moved.date) <= 7);
  const stale = streams(d).filter(isStale).sort((a, b) => a.moved.date.localeCompare(b.moved.date));
  const line = (s) => [clip(s.title), esc(`${daysSince(s.moved.date)}d`), "", { href: `#/work/${rowId(s.id)}` }, namesIn(d, s.owner)];
  const busy = `${loadLines(d)}${moved.length ? more(`Moved in 7 days (${moved.length})`, `<ul class="plain">${moved.map((s) => `<li>${esc(s.title)}</li>`).join("")}</ul>`) : ""}`;
  const quietOnes = `${group("Stale", { count: stale.length })}${stale.length ? lines(stale.slice(0, 4).map(line)) : emptyLine("Nothing is stale.")}${stale.length > 4 ? expand("stale-more", `+${stale.length - 4} more`, lines(stale.slice(4).map(line))) : ""}`;
  return card(`${head("Work load", { side: origin(d, "register:work") })}<div class="split"><div>${busy}</div><div>${quietOnes}</div></div>`, full("load"));
}

function sinceCard(d) {
  const t = trends(d.history);
  if (!t) return card(`${head("Since last week")}${emptyLine("The first daily count will show here.")}`, full("since"));
  const height = (n) => (n === null ? 0 : Math.round((n / t.scale) * 100));
  const start = t.list.flatMap((x) => x.days.filter((y) => y.value !== null).map((y) => y.date)).sort()[0];
  if (t.isShort) {
    const starts = `Comparison starts ${shortDate(new Date(Date.parse(t.first) + 7 * 864e5).toISOString().slice(0, 10))}`;
    const wait = (x) => `<li class="wait"><span class="trend__label">${esc(x.label)}</span><span class="dots" aria-hidden="true"></span><b>${esc(x.now)}</b></li>`;
    return card(`${head("Since last week", { side: quiet(starts) })}<ul class="trends">${t.list.map(wait).join("")}</ul>`, full("since"));
  }
  const row = (x) => {
    const change = x.change === null ? "first reading" : x.change === 0 ? "no change" : `${x.change > 0 ? "+" : "−"}${Math.abs(x.change)}`;
    const said = `${x.label}: ${x.now} now, ${change}`;
    return `<li class="trend"><span class="trend__label">${esc(x.label)}</span><b>${esc(x.now)}</b><span class="trend__change">${esc(change)}</span><span class="trend__bars" role="img" aria-label="${esc(said)}">${x.days.slice(x.days.findIndex((y) => y.value !== null)).map((y) => `<i${y.value === null ? ' class="none"' : y.value === 0 ? ' class="zero"' : ""} style="block-size:${height(y.value)}%"></i>`).join("")}</span></li>`;
  };
  return card(`${head("Since last week", { side: quiet("against 7 days earlier") })}<ul class="trends">${t.list.map(row).join("")}</ul><p class="card__foot">${esc(`One bar a day from ${shortDate(start)}. Lime is the latest, scale 0 to ${t.scale}.`)}</p>`, full("since"));
}

const splitDecision = (text) => {
  const m = text.match(/^(.*?)[.?](?:\s+(?=[\p{Lu}\d"“])(.*))?$/su);
  return m ? { title: m[1], rest: m[2] ?? "" } : { title: text, rest: "" };
};

const decidedRow = (d) => (x) => {
  const { title, rest } = x.title ? { title: x.title, rest: x.detail ?? "" } : splitDecision(x.decision);
  const short = clip(title, 12);
  return `<li class="entry"><details name="entry"><summary class="entry__line"><span class="entry__main"><span class="entry__title">${esc(short)}</span></span><span class="dots" aria-hidden="true"></span><span class="entry__end">${initials(namesIn(d, x.who))}</span></summary><div class="detail">${para(short === title ? "" : title, rest || (short === title ? x.decision : ""))}${facts([["Id", x.id], ["Decided", x.date]])}</div></details></li>`;
};

function weekDecisions(d) {
  if (d.audience !== "founder") return ["", ""];
  if (!d.decisions) return [unread("Decide this week", "decisions.md", full("decide-week")), ""];
  const due = decideBy(d, 7);
  const decided = [...(d.decisions.decided ?? [])].reverse();
  const earlier = decided.slice(5);
  const rows = (list) => `<ul class="ledger">${list.map(decidedRow(d)).join("")}</ul>`;
  const answers = decided.length ? `${rows(decided.slice(0, 5))}${earlier.length ? expand("decided-earlier", `+${earlier.length} earlier`, rows(earlier)) : ""}` : emptyLine("The first answer will show here.");
  const line = (q) => [clip(q.title), standingStamp(standing({ due: q.neededBy })) || esc(dueText(q.neededBy)), "", { href: `#/today/${rowId(q.id)}` }, namesIn(d, q.who)];
  return [
    card(`${head("Decide this week", { count: due.length, side: origin(d, "register:decisions") })}${due.length ? lines(due.map(line)) : emptyLine("Nothing needs an answer in 7 days.")}`, full("decide-week")),
    card(`${head("Decided", { count: decided.length, side: origin(d, "register:decisions") })}${answers}`, full("decided")),
  ];
}

export function weekPage(d) {
  const fit = d.pmf ? fitCards(d) : [unread("Fit", "pmf.md", full("hypotheses"))];
  const [decide, decided] = weekDecisions(d);
  return [verdict(d), inputsCard(d), decide, ...fit, weekWork(d), sinceCard(d), decided].join("");
}

export function weekLead(d) {
  const week = weekOf(localDay());
  const end = d.goal?.measures[0]?.by;
  const left = end?.dated ? daysTo(end.date) : null;
  const text = [`${shortDate(week.from)} to ${shortDate(week.to)}`, left === null ? "" : left >= 0 ? `${plural(left, "day")} to the sprint end` : "the sprint has ended"].filter(Boolean).join(" · ");
  return `<h1>Week ${week.number}</h1><p class="takeaway">${esc(text)}</p><button class="tear" type="button" data-copy-week>Copy the week</button>`;
}
