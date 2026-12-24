import { ago, card, clip, daysSince, daysTo, detail, emptyLine, esc, expand, facts, head, ledger, missing, para, plural, shortDate, stamp, standingStamp, unreadText } from "../kit.js";
import { deadlines, isFresh, isUrgent, keyOf, namesIn, needs, standing, urgentFirst } from "../model.js";
import { isOld, origin, reconnect, stampFor, askClaude, folded } from "./shared.js";

function siteLedger(d) {
  const w = d.systems.web;
  const probe = (title, p, label) => ({ title, link: { kind: "act", href: p.url, label }, value: p.ok ? "up" : "check now", stamp: p.ok ? "" : stamp("down", "red"), detail: detail({ pairs: [["Answered in", p.ms === null ? "no answer" : `${p.ms} ms`], ["Status", p.status === null ? "" : String(p.status)]], link: { kind: "act", href: p.url, label } }) });
  const left = daysTo(w.certEnds);
  return ledger([
    probe("Live site", w.home, "Open the site"),
    ...(w.staging ? [probe("Staging", w.staging, "Open staging")] : []),
    { title: "Certificate", value: left === null ? missing() : esc(`${left}d left`), stamp: left !== null && left < 21 ? stamp("renew", "clay") : "" },
    { title: "Places left", value: w.spots ? esc(`${w.spots.left}/${w.spots.cap}`) : missing(), link: d.links.apply },
  ]);
}

const JOBS = { failing: ["", "fix"], silent: ["no output yet"], "no log": ["no log yet"], ok: ["running"] };

const needsPerson = (r) => !r.git || r.dirty !== 0 || r.ahead > 0;

function repoRow(r) {
  if (r.git === null) return { title: r.repo, value: missing() };
  if (!r.git) return { title: r.repo, value: "", stamp: stamp("add git", "clay"), detail: para("Add git for history and backup.") };
  const number = (n) => (n === null ? "reading due" : String(n));
  const last = r.commits === 0 ? "no commits yet" : r.lastCommit ? shortDate(r.lastCommit) : missing();
  const open = r.dirty === null ? missing() : r.dirty ? `${r.dirty} uncommitted` : r.ahead ? `${r.ahead} unpushed` : last;
  return { title: r.repo, value: open, detail: facts([["Last commit", r.lastCommit ? shortDate(r.lastCommit) : "none"], ["30 days", number(r.commits30)], ["7 days", number(r.commits7)], ["Uncommitted", number(r.dirty)], ["Unpushed", r.ahead ? String(r.ahead) : ""], ["Behind", r.behind ? String(r.behind) : ""]]) };
}

const rest = (id, label, list) => (list.length ? expand(id, label, ledger(list)) : "");
const some = (list) => (list.length ? ledger(list) : "");

function repoList(repos) {
  const open = repos.filter(needsPerson);
  const clean = repos.filter((r) => !needsPerson(r));
  const label = open.length ? `+${clean.length} clean` : `${plural(clean.length, "repository", "repositories")}, all clean`;
  return `${some(open.map(repoRow))}${rest("repos-more", label, clean.map(repoRow))}`;
}

function sourceList(sources, row) {
  if (!sources.length) return emptyLine("No sources read.");
  const bad = sources.filter((s) => s.status !== "ok");
  const read = sources.filter((s) => s.status === "ok");
  const label = bad.length ? `+${read.length} read` : `${plural(read.length, "source")}, all read`;
  return `${some(bad.map(row))}${rest("sources-more", label, read.map(row))}`;
}

function itemState(d, i) {
  const { late, soon, later } = deadlines(d);
  const { waiting } = needs(d);
  const isSame = (o) => Boolean(i.link?.href) && o.kind === i.kind && o.link?.href === i.link.href;
  const duty = [...late, ...soon, ...later].find(isSame);
  if (duty) return standing(duty);
  if (waiting.length && d.obligations?.dated.some((o) => o.inbound && isSame(o))) return standing({ received: waiting.map((w) => w.received).sort()[0] });
  return null;
}

function incidentRows(d, open) {
  const list = open.map((i) => {
    const state = itemState(d, i);
    const kind = i.kind === "security" ? stamp("security", "red") : i.kind === "billing" ? stamp("late", "red") : "";
    const age = !i.since.dated ? clip(i.since.text) : daysSince(i.since.date) > 0 ? `${daysSince(i.since.date)}d` : "new today";
    return {
      kind: i.kind,
      isLate: state?.word === "LATE",
      row: {
        key: keyOf.incident(i),
        title: i.what,
        value: state?.days == null ? esc(age) : "",
        names: namesIn(d, i.owner),
        stamp: (standingStamp(state) || kind) + stampFor(d, keyOf.incident(i)),
        link: i.link,
        detail: detail({ pairs: [["Next", i.next], ["Effect", i.effect], ["Since", i.since.text], ["Kind", i.kind]], link: i.link, copy: askClaude(i.what, i.next) }),
      },
    };
  });
  const sorted = urgentFirst(list.sort((a, b) => b.isLate - a.isLate));
  const pressing = sorted.filter((x) => x.isLate || isUrgent(x.kind)).length;
  return folded("incidents-more", sorted.map((x) => x.row), Math.max(6, pressing));
}

const section = (id, title, options, body) => `<div id="${id}" class="sect">${head(title, options)}${body}</div>`;

export function systemsPage(d) {
  const { web, jobs, repos } = d.systems;
  const open = d.incidents?.open;
  const incidents = !open ? unreadText("incidents.md") : open.length ? incidentRows(d, open) : emptyLine(!isFresh(d, "register:incidents") ? "Nothing open at the last reading." : d.person ? "Nothing here is yours to fix." : "No open incidents.");
  const jobRow = (j) => {
    const [words, word] = JOBS[j.state] ?? [];
    return { title: j.label.replace(/^com\.auxo\./, ""), value: words === undefined ? missing() : esc(words || (j.lastWrote ? shortDate(j.lastWrote) : "")), stamp: stamp(word ?? "", "clay"), detail: facts([["Last wrote", j.lastWrote ? shortDate(j.lastWrote) : ""], ["Last run", j.last]]) };
  };
  const jobList = !jobs ? reconnect("the job logs") : jobs.length ? ledger(jobs.map(jobRow)) : emptyLine("New scheduled jobs will show here.");
  const sourceRow = (s) => ({ title: s.name, link: s.link, value: esc(s.readAt ? ago(s.readAt) : "no reading yet"), stamp: s.status === "ok" ? "" : stamp(isOld(s) ? "stale" : "reconnect", "clay"), detail: detail({ pairs: [["Feeds", s.gives.join(", ").toLowerCase()], ["Note", s.note], ["Next", s.status === "ok" ? "" : s.fix]], link: s.link }) });
  return [
    card(`${head("Incidents", { count: open?.length ?? null, side: origin(d, "register:incidents") })}${incidents}`, { span: "3", id: "incidents" }),
    card(
      [
        section("jobs", "Jobs", { side: origin(d, "jobs") }, jobList),
        section("site", "Site", { side: origin(d, "web") }, web ? siteLedger(d) : reconnect("the site check")),
        section("sources", "Sources", { count: d.sources.length }, sourceList(d.sources, sourceRow)),
      ].join(""),
      { span: "half" },
    ),
    card(`${head("Repositories", { count: repos?.length ?? null, side: origin(d, "repos") })}${repos ? repoList(repos) : reconnect("the repositories")}`, { span: "half", id: "repositories" }),
  ].join("");
}
