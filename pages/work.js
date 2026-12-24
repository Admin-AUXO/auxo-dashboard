import { card, clip, daysSince, detail, dueText, emptyLine, esc, expand, facts, group, head, ledger, more, para, shortDate, standingStamp, standingText, units, unread } from "../kit.js";
import { bare, isMoving, isStale, LIMIT, namesIn, standing, streams } from "../model.js";
import { origin, stampFor, askClaude } from "./shared.js";

function clientsCard(d) {
  if (!d.clients) return unread("Clients", "clients.md", { span: "3", id: "clients" });
  const list = d.clients.rows.map((c) => ({
    title: c.client,
    note: state(c.state),
    value: c.named ? "may be named" : "ask to name",
    detail: facts([["Waiting on", c.waitingOn], ["Last contact", c.lastContact], ["State", c.state], ["Work", c.work], ["Relationship", c.relationship], ["Naming", c.mayName]]),
  }));
  const proof = para("Both clients came through the founders’ network, so the scorecard counts new wins only.", "Keep both names inside AUXO until “may be named” shows here.");
  return card(`${head("Clients", { count: list.length, side: origin(d, "register:clients") })}${ledger(list)}${more("Naming and proof", proof)}`, { span: "3", id: "clients" });
}

const state = (text) => clip(bare(text).split(":")[0]);

function streamRow(d, s) {
  const age = daysSince(s.moved.date);
  const isWaiting = s.stage === "waiting";
  const state = isMoving(s) ? standing(s) : null;
  const dated = s.due.dated ? dueText(s.due) : s.stage === "done" && s.moved.dated ? shortDate(s.moved.date) : "";
  const waited = standingText({ word: "WAITING", days: age }).replace("WAITING", "waiting");
  const main = !isWaiting ? dated : !isStale(s) ? waited : s.due.dated ? dueText(s.due) : "";
  const due = state ? standingStamp(state) : esc(main);
  const stale = isStale(s) ? standingStamp({ word: "STALE", days: age, tone: "clay" }) : "";
  return {
    key: s.id,
    title: s.title,
    note: isWaiting ? s.waitingOn : isMoving(s) ? s.step : "",
    value: [due, stale].filter(Boolean).join(" "),
    names: namesIn(d, s.owner),
    stamp: stampFor(d, s.id),
    link: s.link,
    detail: detail({
      texts: [s.detail],
      pairs: [["Next step", askClaude(s.step, s.stepDetail)], ["With", s.helpers], ["Waiting on", s.waitingOn], ["Due", s.due.text], ["Last moved", s.moved.text], ["Id", s.id]],
      link: s.link,
      copy: askClaude(`${s.id} ${s.title}`, `Next: ${s.step}`, s.stepDetail),
    }),
  };
}

export function workPage(d) {
  const isFounder = d.audience === "founder";
  const clients = isFounder ? clientsCard(d) : "";
  if (!d.work) return `${clients}${unread("Streams", "work.md", { span: "3", id: "streams" })}`;
  const all = streams(d);
  const inStage = (stage) => all.filter((s) => s.stage === stage);
  const rows = (list) => ledger(list.map((s) => streamRow(d, s)));
  const now = inStage("now");
  const owners = [...new Set(now.map((s) => s.owner))].sort();
  const load = (n) => (n > LIMIT ? `<span class="over">${units(n, n, "Streams in Now", { tone: "clay" })}${n} of ${LIMIT}</span>` : units(n, LIMIT, "Streams in Now"));
  const people = owners.map((owner) => {
    const mine = now.filter((s) => s.owner === owner);
    return `<div>${group(owner || "No owner", { side: load(mine.length) })}${rows(mine)}</div>`;
  });
  const section = (title, stage) => {
    const list = inStage(stage);
    return list.length ? card(`${head(title, { count: list.length })}${rows(list)}`, { span: "3", id: stage }) : "";
  };
  const quietLine = (title, stage) => {
    const list = inStage(stage);
    return list.length ? `<div id="${stage}">${expand(`${stage}-list`, `${title} ${list.length}`, rows(list))}</div>` : "";
  };
  const folded = `${quietLine("Later", "later")}${quietLine("Done", "done")}`;
  const known = new Set(["now", "next", "waiting", "later", "done"]);
  const unsorted = all.filter((s) => !known.has(s.stage));
  return [
    clients,
    card(`${head("Now", { count: now.length, side: origin(d, "register:work") })}${now.length ? `<div class="people">${people.join("")}</div>` : emptyLine("Nothing is in Now.")}`, { span: "3", id: "now" }),
    section("Next", "next"),
    section("Waiting", "waiting"),
    folded ? `<div class="quiets">${folded}</div>` : "",
    unsorted.length ? card(`${head("Stage to check", { count: unsorted.length })}${rows(unsorted)}`, { span: "3" }) : "",
  ].join("");
}
