import { act, card, clip, daysSince, detail, emptyLine, esc, facts, group, head, ledger, lines, link, missing, more, para, plural, progress, rowId, shortDate, stamp, standingStamp, unread, value } from "../kit.js";
import { keyOf, namesIn, pick, prospectHref, standing } from "../model.js";
import { origin, reconnect, stampFor, askClaude, full, contactOf, isUnanswered, replyTo, applicationDetail } from "./shared.js";

const STATES = ["talking", "contacted", "drafted", "untouched", "held", "parked"];
const FITS = ["H", "M", "L"];
const UNRELIABLE_UNTIL = "D-014";

const rankOf = (list, x) => (list.includes(x) ? list.indexOf(x) : list.length);
const stateOf = (c) => (STATES.includes(c.state) ? c.state : "untouched");

function doubtStamp(d) {
  if (!d.flags?.ga4Unreliable) return "";
  const mark = stamp("unreliable", "clay");
  if (!d.decisions?.open.some((q) => q.id === UNRELIABLE_UNTIL)) return `<span class="doubt">${mark}</span>`;
  return `<a class="doubt" href="#/today/${rowId(UNRELIABLE_UNTIL)}" aria-label="Unreliable, see decision ${UNRELIABLE_UNTIL}">${mark}</a>`;
}

const swatch = (state) => `<i class="cell cell--${state}" aria-hidden="true"></i>`;

const legend = (counts) => {
  const present = STATES.filter((s) => counts[s] > 0);
  return present.length ? `<ul class="legend field__legend">${present.map((s) => `<li>${swatch(s)}${s[0].toUpperCase()}${s.slice(1)} <b>${esc(counts[s])}</b></li>`).join("")}</ul>` : "";
};

const squareLink = (c, size) => {
  const state = stateOf(c);
  const query = new URLSearchParams({ view: "all", q: c.company, n: size });
  return `<li><a class="cell cell--${state}" href="${esc(`#/pipeline/${rowId(keyOf.prospect(c))}?${query}`)}" aria-label="${esc(c.company)}" data-tip="${esc(`${c.company}: ${state}`)}"></a></li>`;
};

function fieldCard(d) {
  const p = d.pipeline;
  const isFounder = d.audience === "founder";
  const frame = (count, body) => card(`${head("Prospect field", { count, side: origin(d, "sheet") })}${body}`, { span: "3", id: "field" });
  if (isFounder) {
    const list = p.companies;
    if (!list) return frame(null, reconnect("the Sheet"));
    if (!list.length) return frame(null, emptyLine("No prospect to show."));
    const sorted = [...list].sort((a, b) => rankOf(STATES, stateOf(a)) - rankOf(STATES, stateOf(b)) || rankOf(FITS, a.fit) - rankOf(FITS, b.fit));
    const counts = Object.fromEntries(STATES.map((s) => [s, list.filter((c) => stateOf(c) === s).length]));
    return frame(list.length, `<ul class="field">${sorted.map((c) => squareLink(c, list.length)).join("")}</ul>${legend(counts)}`);
  }
  if (!p.prospects) return frame(null, reconnect("the Sheet"));
  const { total, byState } = p.prospects;
  if (!byState) return frame(total, "");
  const shown = STATES.filter((s) => byState[s] > 0);
  const label = shown.map((s) => `${byState[s]} ${s}`).join(", ");
  const squares = shown.flatMap((s) => Array.from({ length: byState[s] }, () => `<li>${swatch(s)}</li>`)).join("");
  return frame(total, shown.length ? `<div role="img" aria-label="${esc(`Prospects by state: ${label}`)}"><ul class="field">${squares}</ul></div>${legend(byState)}` : "");
}

function funnelCard(d) {
  const doubt = doubtStamp(d);
  const groups = ["Reach", "Site", "Conversion"].map((name) => {
    const step = (s) => {
      const mark = s.from === "ga4" ? doubt : "";
      const classes = [s.value === 0 ? "zero" : "", mark ? "doubted" : ""].filter(Boolean).join(" ");
      return `<li${classes ? ` class="${classes}"` : ""}><b>${value(s.value)}</b><span>${s.link ? link(s.link, s.label) : esc(s.label)}</span>${mark}</li>`;
    };
    return `<div>${group(name)}<ol>${d.pipeline.steps.filter((s) => s.group === name).map(step).join("")}</ol></div>`;
  });
  const notes = d.pipeline.steps.filter((s) => s.note).map((s) => [s.label, s.note]);
  return card(`${head("Funnel", { side: origin(d, "sheet", "ga4", "register:pmf") })}<div class="funnel">${groups.join("")}</div>${notes.length ? more("Notes", facts(notes)) : ""}`, { span: "3", id: "funnel" });
}

function weeklyChart(d) {
  const t = d.pipeline.traffic;
  if (!t) return card(`${head("Weekly sessions")}${reconnect("Google Analytics")}`, { span: "2", id: "sessions" });
  const max = Math.max(1, ...t.weekly.map((w) => w.sessions));
  const peak = t.weekly.reduce((a, b) => (b.sessions > a.sessions ? b : a), t.weekly[0]);
  const bars = t.weekly
    .map((w, i) => {
      const h = Math.round((w.sessions / max) * 100);
      const tip = `Week of ${shortDate(w.from)}: ${plural(w.sessions, "session")}, ${plural(w.users, "person", "people")}`;
      const top = w === peak && w.sessions > 0 ? `<span class="bar__top">${esc(w.sessions)}</span>` : "";
      const tick = i === 0 || i === t.weekly.length - 1 || i === Math.floor(t.weekly.length / 2) ? `<span class="bar__tick">${esc(shortDate(w.from))}</span>` : "";
      return `<div class="bar__col" role="img" tabindex="0" aria-label="${esc(tip)}" data-tip="${esc(tip)}"><div class="bar__plot">${top}<div class="bar__mark${w.sessions ? "" : " bar__mark--zero"}" style="block-size:${w.sessions ? Math.max(h, 4) : 0}%"></div></div>${tick}</div>`;
    })
    .join("");
  const table = more("Show as a table", `<table><thead><tr><th scope="col">Week of</th><th scope="col">Sessions</th><th scope="col">People</th></tr></thead><tbody>${t.weekly.map((w) => `<tr><td>${esc(shortDate(w.from))}</td><td>${esc(w.sessions)}</td><td>${esc(w.users)}</td></tr>`).join("")}</tbody></table><p>${esc(`${plural(t.sessions, "session")} from ${plural(t.users, "person", "people")}${t.since ? ` since ${shortDate(t.since)}` : ""}.`)}</p>`);
  const doubt = doubtStamp(d);
  return card(`${head("Weekly sessions", { side: doubt ? `<span class="doubt__side">${doubt}${origin(d, "ga4")}</span>` : origin(d, "ga4") })}<div class="bars${doubt ? " bars--doubted" : ""}" role="group" aria-label="Site sessions for each of the last twelve weeks">${bars}</div>${table}`, { span: "2", id: "sessions" });
}

const tally = (counts) => lines(Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, n]) => [clip(k), value(n)]));

const hostOf = (website) => {
  const address = /^https?:\/\//i.test(website) ? website : `https://${website}`;
  return URL.canParse(address) ? new URL(address).hostname.replace(/^www\./, "") : website;
};

function applicationRow(d, r) {
  const c = contactOf(d, r);
  const age = daysSince(r.received);
  const title = (c.website && hostOf(c.website)) || c.person;
  const waiting = isUnanswered(r) ? standingStamp(standing(r)) : "";
  return {
    key: keyOf.inbound(r),
    title: title || r.type || "Type to add",
    note: title ? r.type : "",
    value: waiting ? "" : esc(r.booked ? "booked" : age === null ? r.stage : `${age}d`),
    stamp: waiting,
    link: replyTo(d, r),
    detail: applicationDetail(d, r),
  };
}

function prospectRow(d, c) {
  const isDrafted = /^draft ready/i.test(c.outreach);
  const isPast = !/^0\b/.test(c.stage);
  const word = isPast ? c.stage.replace(/^\d+\s*/, "") : isDrafted ? "drafted" : "";
  return {
    key: keyOf.prospect(c),
    title: c.company,
    note: c.next || "no next action",
    value: esc([c.fit, c.market].filter(Boolean).join(" · ")),
    names: namesIn(d, c.owner),
    stamp: stamp(/^on hold/i.test(c.next) ? "on hold" : clip(word, 2), isDrafted && !isPast ? "lime" : ""),
    detail: detail({
      pairs: [["Next", c.next || "no next action"], ["Why now", c.why], ["Buyer", c.role], ["Offer", c.offer], ["Fit", [c.fit, c.fitReason].filter(Boolean).join(". ")], ["Sector", c.sector], ["Segment", c.segment], ["City", c.city], ["Headcount", c.headcount], ["Last round", c.round], ["Stage", c.stage], ["Last touch", c.touched || "none"], ["Email", c.outreach]],
      copy: askClaude(c.company, c.next),
    }),
  };
}

function prospectsCard(d) {
  const list = d.pipeline.companies;
  if (!list) return card(`${head("Prospects")}${reconnect("the Sheet")}`, { span: "3", id: "prospects" });
  const query = d.query ?? {};
  const found = pick(list, query);
  const size = Math.max(20, Number(query.n) || 20);
  const chip = (label, change, isOn, counted = change) => `<a class="chip" data-still href="${esc(prospectHref({ ...query, n: "" }, change))}"${isOn ? ' aria-current="true"' : ""}>${esc(label)} <span>${pick(list, { view: "all", ...counted }).length}</span></a>`;
  const options = (field) => [...new Set(list.map((c) => c[field]).filter(Boolean))].sort();
  const filters = ["market", "segment", "fit"].map((field) => `<span class="chips__group">${options(field).map((o) => chip(field === "fit" ? `Fit ${o}` : o, { [field]: query[field] === o ? "" : o }, query[field] === o, { [field]: o })).join("")}</span>`).join("");
  const isAll = query.view === "all";
  const views = `<span class="chips__group">${chip("Next ten", { view: "" }, !isAll)}${chip("All", { view: "all" }, isAll)}</span>`;
  const search = `<input id="prospect-search" class="search" type="search" data-search placeholder="Company or sector" aria-label="Search company or sector" value="${esc(query.q ?? "")}">`;
  const shown = found.slice(0, size);
  const next = found.length > size ? `<a class="open" data-still href="${esc(prospectHref(query, { n: size + 20 }))}">Show 20 more</a>` : "";
  const body = shown.length ? ledger(shown.map((c) => prospectRow(d, c))) : emptyLine("No company matches.");
  return card(`${head("Prospects", { count: list.length, side: origin(d, "sheet") })}<div class="chips">${views}${filters}${search}</div><p class="showing" role="status">Showing ${shown.length} of ${list.length}</p>${body}${next}`, { span: "3", id: "prospects" });
}

function conversationsCard(d) {
  if (!d.pmf) return unread("Conversations", "pmf.md", full("conversations"));
  const age = (day) => (day ? (daysSince(day) === 0 ? "today" : `${daysSince(day)}d ago`) : "");
  const talks = d.pmf.conversations.map((c) => ({ key: c.id, chip: c.date.replace(/ \d{4}$/, ""), title: c.role, note: c.channel, value: esc(age(c.day)), stamp: stampFor(d, c.id), detail: `${para(`${c.id}. ${c.segment}`)}${facts([["Asked", c.asked], ["Given", c.given], ["Outcome", c.outcome]])}` }));
  return card(`${head("Conversations", { count: talks.length, side: origin(d, "register:pmf") })}${talks.length ? ledger(talks) : emptyLine("The first conversation will show here.")}`, full("conversations"));
}

export function pipelinePage(d) {
  const p = d.pipeline;
  const isFounder = d.audience === "founder";
  const inbound = p.inbound ? (p.inbound.length ? ledger([...p.inbound].sort((a, b) => (b.received ?? "").localeCompare(a.received ?? "")).map((r) => applicationRow(d, r))) : emptyLine("New applications will show here.")) : reconnect("the Sheet");
  const s = p.sending;
  const sending = s ? lines([["Sent, 30 days", value(s.sent30)], ["Since launch", value(s.sentSinceLaunch)], ["Drafts", value(s.drafts)], ["Last sent", s.lastSent ? esc(shortDate(s.lastSent)) : missing("none found")]]) : reconnect("the mailbox");
  const outreach = p.outreach ? `${tally(p.outreach.byStatus)}${lines([["Replies", value(p.outreach.replies)]])}` : reconnect("the Sheet");
  const places = p.spots ? `${lines([["This week", progress(p.spots.cap - p.spots.left, p.spots.cap, "Places taken")]])}${act(d.links.apply)}` : reconnect("the site");
  const placesCard = card(`${head("Places taken", { side: origin(d, "web") })}${places}`, isFounder ? { span: "half" } : { fill: true });
  const markets = p.prospects ? [card(`${head("Markets")}${tally(p.prospects.byMarket)}`, { span: "half" }), card(`${head("Segments")}${tally(p.prospects.bySegment)}`, { span: "half" })].join("") : card(`${head("Markets")}${reconnect("the Sheet")}`, { span: "3" });
  return [
    funnelCard(d),
    fieldCard(d),
    card(`${head("Applications", { count: p.inbound?.length ?? null, side: origin(d, "sheet") })}${inbound}`, { span: "3", id: "applications" }),
    isFounder ? prospectsCard(d) : "",
    conversationsCard(d),
    weeklyChart(d),
    isFounder ? card(`${head("Sending", { side: origin(d, "mailbox") })}${sending}`, { fill: true, id: "sending" }) : placesCard,
    isFounder ? placesCard : markets,
    card(`${head("Outreach")}${outreach}`, { span: isFounder ? "half" : "3", id: "outreach" }),
  ].join("");
}
