import { deadlines, keyOf, namesIn, needs, streams } from "./model.js";
import { clip, daysSince, dueText, rowId } from "./kit.js";

const SECTIONS = {
  today: [["vitals", "Vitals"], ["due", "Due"], ["decide", "Decide"]],
  week: [["inputs", "Inputs"], ["decide-week", "Decide this week"], ["hypotheses", "Hypotheses"], ["scorecard", "Scorecard"], ["experiments", "Experiments"], ["load", "Work load"], ["since", "Since last week"], ["decided", "Decided"]],
  year: [["targets", "Year targets"], ["bands", "The four quarters"], ["rhythm", "Rhythm"]],
  pipeline: [["funnel", "Funnel"], ["applications", "Applications"], ["prospects", "Prospects"], ["conversations", "Conversations"], ["sessions", "Weekly sessions"], ["sending", "Sending"], ["outreach", "Outreach"]],
  work: [["clients", "Clients"], ["now", "Now"], ["next", "Next"], ["waiting", "Waiting"], ["later", "Later"], ["done", "Done"]],
  money: [["first", "First step"], ["position", "Position"], ["costs", "Running costs"], ["invoiced", "Invoiced"], ["tools", "Tools"]],
  systems: [["incidents", "Incidents"], ["jobs", "Jobs"], ["site", "Site"], ["sources", "Sources"], ["repositories", "Repositories"]],
};
const FOUNDERS_ONLY = new Set(["vitals", "decide", "decide-week", "decided", "prospects", "sending", "clients", "rhythm"]);

const OPTIONAL = new Set(["next", "waiting", "later", "done"]);
const ownedBy = (d, owner) => namesIn(d, owner ?? "").join(", ");

export const opening = (index, rows = 8) => [...index.filter((x) => x.isAct).slice(0, rows - 1), ...index.filter((x) => x.kind === "page")];

function actLinks(d) {
  const found = new Map();
  const walk = (v, title, owner) => {
    if (!v || typeof v !== "object") return;
    const name = v.title ?? v.what ?? v.name ?? title;
    const who = v.owner ?? v.who ?? owner;
    if (v.link?.kind === "act" && !found.has(v.link.href)) found.set(v.link.href, { kind: "action", label: v.link.label, hint: clip(name ?? ""), owner: ownedBy(d, who), link: v.link });
    for (const x of Object.values(v)) walk(x, name, who);
  };
  for (const part of [d.obligations, d.decisions, d.incidents, d.work, d.sources]) walk(part);
  if (d.links?.apply) found.set(d.links.apply.href, { kind: "action", label: d.links.apply.label, hint: "Application page", link: d.links.apply });
  return [...found.values()];
}

export function paletteIndex(d, pages) {
  const isFounder = d.audience === "founder";
  const { waiting, late } = needs(d);
  const { soon, later } = deadlines(d);
  const to = (page, key) => `#/${page}/${rowId(key)}`;
  const inboundOwner = d.obligations?.dated.find((o) => o.inbound)?.owner;
  const rows = (list, kind, page, key, label, hint, owner = (x) => x.owner) => (list ?? []).map((x) => ({ kind, label: label(x), hint: hint(x), owner: ownedBy(d, owner(x)), href: to(page, key(x)) }));
  const isDrawn = (page, id) => page !== "work" || !OPTIONAL.has(id) || streams(d).some((s) => s.stage === id);
  const act = (list) => list.map((x) => ({ ...x, isAct: true }));
  const due = (list) => rows(list, "deadline", "today", keyOf.duty, (o) => o.title, (o) => clip(dueText(o.due)));
  const applicant = (r) => d.pipeline.applicants?.[r.row]?.person;
  return [
    ...pages.map((p) => ({ kind: "page", label: p.label, hint: "", href: `#/${p.id}` })),
    ...pages.flatMap((p) => SECTIONS[p.id].filter(([id]) => (isFounder || !FOUNDERS_ONLY.has(id)) && isDrawn(p.id, id)).map(([id, label]) => ({ kind: "section", label, hint: p.label, href: `#/${p.id}/${id}` }))),
    ...act(rows(waiting, "deadline", "today", keyOf.waiting, () => "Reply to the application", (w) => (w.received ? `${daysSince(w.received)}d waiting` : "waiting"), () => inboundOwner)),
    ...act(due(late)),
    ...due([...soon, ...later]),
    ...rows(d.decisions?.open, "decision", "today", keyOf.byId, (q) => q.title, (q) => q.id, (q) => q.who),
    ...rows(d.incidents?.open, "incident", "systems", keyOf.incident, (i) => i.what, (i) => i.kind),
    ...rows(streams(d), "stream", "work", keyOf.byId, (s) => s.title, (s) => s.stage),
    ...rows(d.pmf?.experiments, "experiment", "week", keyOf.byId, (e) => e.title, (e) => e.id),
    ...rows(d.pipeline.inbound, "application", "pipeline", keyOf.inbound, (r) => applicant(r) || r.type || "Application", (r) => r.stage, () => inboundOwner),
    ...(d.pipeline.companies ?? []).map((c) => ({ kind: "prospect", label: c.company, hint: c.market, owner: ownedBy(d, c.owner), href: `#/pipeline/${rowId(keyOf.prospect(c))}?${new URLSearchParams({ view: "all", q: c.company })}` })),
    ...actLinks(d),
    ...(isFounder ? [{ kind: "command", label: "Mine: everyone", hint: "m", command: "mine:" }, ...d.people.founders.map((n) => ({ kind: "command", label: `Mine: ${n}`, hint: "m", command: `mine:${n}` }))] : []),
    ...(d.canSwitch ? [{ kind: "command", label: isFounder ? "Partner view" : "Founder view", hint: "", command: "switch" }] : []),
    { kind: "command", label: "Print", hint: "", command: "print" },
  ];
}
