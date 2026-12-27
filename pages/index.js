import { copyButton, esc, link, localDay, shortDate, stamp } from "../kit.js";
import { badSources, glance, needs, takeaway } from "../model.js";
import { SHORT, isOld } from "./shared.js";
import { today } from "./today.js";
import { weekPage, weekLead } from "./week.js";
import { yearPage } from "./year.js";
import { pipelinePage } from "./pipeline.js";
import { workPage } from "./work.js";
import { moneyPage } from "./money.js";
import { systemsPage } from "./systems.js";

export const PAGES = [
  { id: "today", label: "Today", who: ["founder", "partner"], draw: today, count: (d) => needs(d).total },
  { id: "week", label: "Week", who: ["founder", "partner"], draw: weekPage },
  { id: "year", label: "2027", who: ["founder", "partner"], draw: yearPage },
  { id: "pipeline", label: "Pipeline", who: ["founder", "partner"], draw: pipelinePage },
  { id: "work", label: "Work", who: ["founder", "partner"], draw: workPage },
  { id: "money", label: "Money", who: ["founder"], draw: moneyPage },
  { id: "systems", label: "Systems", who: ["founder"], draw: systemsPage, count: (d) => glance(d)[2].count ?? 0 },
];

export function lead(page, d) {
  if (page.id === "today" && d.brief) return `<div class="title__lead"><h1 class="lead-line">${esc(d.brief.sentence)}</h1><p class="written">${esc(`written ${d.brief.written.dated ? shortDate(d.brief.written.date) : d.brief.written.text}`)}</p></div>`;
  if (page.id === "week") return weekLead(d);
  if (page.id === "year" && d.plan?.line) return `<h1 class="lead-line">${esc(d.plan.line)}</h1>`;
  const line = takeaway(page.id, d);
  return `<h1>${esc(page.label)}</h1><p class="takeaway">${line.isClear ? stamp(line.text, "lime") : line.href ? link({ href: line.href }, line.text) : esc(line.text)}</p>`;
}

export function staleLine(d) {
  const [s] = badSources(d);
  const hours = (Date.now() - Date.parse(d.builtAt)) / 36e5;
  if (!s && hours < 24) return "";
  const text = s ? `${SHORT[s.id] ?? s.name}: ${isOld(s) ? "an older reading is shown" : "not read"}` : `Anything done since ${shortDate(localDay(new Date(d.builtAt)))} is not shown`;
  const fix = d.audience === "founder" ? copyButton("node Github/auxo-command/dashboard/build.mjs", "Copy the rebuild command", "plainbtn") : "";
  return `<p class="behind">${stamp(s && !isOld(s) ? "reconnect" : "stale", "clay")}<span>${esc(text)}</span>${fix}</p>`;
}
