import { act, aged, card, clip, copyButton, daysTo, detail, dueText, emptyLine, esc, expand, facts, glyph, head, initials, ledger, link, more, para, plural, rowId, shortDate, shortToday, stamp, standingStamp, standingText, unread, unreadText, value } from "../kit.js";
import { deadlines, glance, isFresh, keyOf, namesIn, needs, needsDate, standing, vitals } from "../model.js";
import { origin, reconnect, stampFor, askClaude, full, replyTo, applicationDetail } from "./shared.js";

function four(d) {
  const square = (s) => `<a class="square" href="${s.href}"><i class="square__chip${s.isClear ? " square__chip--clear" : ""}" aria-hidden="true">${s.letter}</i><b>${value(s.count)}</b><span>${s.label}</span><small>${esc(aged(s.note))}</small></a>`;
  return `<div class="four">${glance(d).map(square).join("")}</div>`;
}

function vitalsStrip(d) {
  const cell = (v) => `<li><a href="${esc(v.href)}"><span class="vital__label">${esc(v.label)}</span><b${v.isBad ? ' class="vital--bad"' : v.isClear ? ' class="vital--clear"' : ""}>${value(v.value)}</b><small>${esc(aged(v.note))}</small></a></li>`;
  const list = vitals(d);
  return list.length ? `<nav id="vitals" class="vitals" aria-label="Are we going to make it"><ul>${list.map(cell).join("")}</ul></nav>` : "";
}

const dutyDetail = (o) => detail({ texts: [o.detail], pairs: [["Due", o.due.text], ["Kind", o.kind]], link: o.link, copy: askClaude(o.title, o.detail) });

function dutyRow(d, o) {
  const state = standing(o);
  return {
    key: keyOf.duty(o),
    chip: o.due.dated && !o.due.approx ? shortDate(o.due.date) : "",
    title: o.title,
    value: state ? "" : esc(needsDate(o) ? "date to add" : clip(dueText(o.due))),
    names: namesIn(d, o.owner),
    stamp: standingStamp(state) + stampFor(d, keyOf.duty(o)),
    detail: dutyDetail(o),
    link: o.link,
  };
}

function receipt(d) {
  const { waiting, late, total } = needs(d);
  const answers = d.obligations?.dated.find((o) => o.inbound)?.owner ?? "";
  const list = [
    ...waiting.map((w) => ({
      key: keyOf.waiting(w),
      title: "Reply to the application",
      age: standingText(standing(w)),
      names: namesIn(d, answers),
      link: replyTo(d, w),
      detail: applicationDetail(d, w),
    })),
    ...late.map((o) => ({ key: keyOf.duty(o), title: o.title, age: standingText(standing(o)), names: namesIn(d, o.owner), link: o.link, detail: dutyDetail(o) })),
  ];
  const known = d.obligations && d.pipeline.inbound;
  const isClear = known && !total && isFresh(d, "register:obligations") && isFresh(d, "sheet");
  const opener = (r, html, style) => `<button class="${style}" type="button" data-group="today" aria-expanded="false" aria-controls="s${rowId(r.key)}">${html}</button>`;
  const row = (r, i) => `<div id="${rowId(r.key)}" class="receipt__line">${opener(r, `<span>${esc(clip(r.title))}${d.fresh?.has(r.key) ? ` <b class="receipt__new">${esc(d.fresh.get(r.key).toUpperCase())}</b>` : ""}</span><span class="dots" aria-hidden="true"></span><span class="receipt__end">${esc(r.age)}${initials(r.names)}</span>`, "receipt__row")}${i ? act(r.link) : ""}</div>`;
  const rows = list.slice(0, 5).map(row).join("");
  const rest = list.length > 5 ? expand("receipt-more", `+${list.length - 5} more overdue`, list.slice(5).map((r, i) => row(r, i + 5)).join("")) : "";
  const nothing = total ? "" : `<p class="receipt__none">${isClear ? "ALL CLEAR" : known ? "Nothing overdue at the last reading" : ""}</p>`;
  const gaps = [d.obligations ? "" : unreadText("obligations.md"), d.pipeline.inbound ? "" : reconnect("the Sheet")].join("");
  const [first] = list;
  const stub = first ? `<div class="receipt__stub">${act(first.link, "receipt__tear") || opener(first, esc(clip(first.title)), "receipt__tear")}</div>` : "";
  const slips = list.map((r) => `<div id="s${rowId(r.key)}" class="panel slip" hidden><h2>${esc(r.title)}</h2>${r.detail}</div>`).join("");
  return `<section id="receipt" class="receipt" aria-label="First today"><div class="receipt__paper"><p class="receipt__brand"><img src="favicon.svg" alt="" width="26" height="26">AUXO · TODAY</p><p class="receipt__head"><span>${esc(shortToday().toUpperCase())}</span><span>${esc((d.person || "All").toUpperCase())}</span></p>${rows}${rest}${nothing}${gaps}<p class="receipt__total"><span>DUE</span><span>${total || known ? esc(total) : "?"}</span></p>${stub}</div><p class="receipt__origin">${origin(d, "register:obligations", "sheet")}</p>${slips}</section>`;
}

function decideCard(d) {
  if (!d.decisions) return unread("Decide", "decisions.md", full("decide"));
  const { open } = d.decisions;
  const ready = open.filter((q) => q.ready).length;
  const ask = (q, i) => {
    const question = copyButton(`${q.id}: ${q.question}`, "Copy question", "plainbtn");
    const state = q.neededBy.dated ? standing({ due: q.neededBy }) : null;
    const when = state ? "" : q.neededBy.dated ? `by ${shortDate(q.neededBy.date)}` : clip(q.neededBy.text);
    const body = `${para(`${q.id}. ${q.detail || q.title}`, q.reason)}${facts([["Opens up", q.unblocks]])}<p class="detail__more">${question}${link(q.link)}</p>`;
    const answers = q.ready ? q.answers.map((a, n) => copyButton(`${q.id}: ${a}`, clip(a, 12), n ? "answer" : "answer answer--first")).join("") : "";
    const names = namesIn(d, q.who);
    return `<li class="ask" id="${rowId(q.id)}"><span class="ask__rank" aria-hidden="true">${i + 1}</span><div class="ask__body"><details name="entry"><summary><h3>${esc(clip(q.title))}</h3>${stampFor(d, q.id) || (q.ready ? "" : stamp("not ready"))}<span class="ask__when">${esc([names.join(", ") || q.who, when].filter(Boolean).join(" · "))}${standingStamp(state)}</span></summary><div class="detail">${body}</div></details>${q.verdict ? `<p class="ask__verdict"><span class="ask__lead">Recommended:</span> ${esc(clip(q.verdict, 12))}</p>` : ""}${answers ? `<div class="answers">${answers}</div>` : ""}</div></li>`;
  };
  const rows = open.map(ask);
  const list = (part) => `<ol class="asks">${part.join("")}</ol>`;
  const body = rows.length ? `${list(rows.slice(0, 3))}${rows.length > 3 ? expand("decide-more", `+${rows.length - 3} more, in order`, list(rows.slice(3))) : ""}<p class="card__foot">A tap copies the answer. Nothing is sent.</p>` : emptyLine(d.person || !isFresh(d, "register:decisions") ? "Nothing here waits for an answer." : "No decisions waiting.");
  return card(`${head("Decide", { count: rows.length ? `${ready} of ${rows.length} ready` : null, side: origin(d, "register:decisions") })}${body}`, full("decide"));
}

const SHAPES = [
  ["dia", "money", new Set(["billing", "funding", "payments", "tax", "legal"])],
  ["sq", "people", new Set(["lead", "client", "partner", "content"])],
  ["tri", "systems", new Set(["tooling", "hosting", "security"])],
];

const shapeOf = (kind) => SHAPES.find(([, , kinds]) => kinds.has(kind)) ?? ["ring", "other"];

function deadlineLine(d) {
  const soon = deadlines(d).month;
  const { late, waiting, total } = needs(d);
  const pinAt = (key, kind, text, tone, style = "") => `<a class="pin${tone ? ` pin--${tone}` : ""}"${style} href="#/today/${rowId(key)}" data-tip="${esc(text)}" aria-label="${esc(text)}">${glyph(shapeOf(kind)[0])}</a>`;
  const pin = (o, tone, style) => pinAt(keyOf.duty(o), o.kind, `${o.title}, ${standing(o) ? standingText(standing(o)) : dueText(o.due)}`, tone, style);
  const past = [...waiting.map((w) => pinAt(keyOf.waiting(w), "lead", `Reply to the application, ${standingText(standing(w))}`, standing(w).tone)), ...late.map((o) => pin(o, "red"))];
  const lanes = [];
  const pins = soon.map((o) => {
    const day = daysTo(o.due.date);
    const free = lanes.findIndex((last) => day - last >= 4);
    const lane = free < 0 ? lanes.length : free;
    lanes[lane] = day;
    return pin(o, "", ` style="inset-inline-start:${((day / 30) * 100).toFixed(1)}%;inset-block-end:${lane * 1.5}rem"`);
  });
  const kinds = [...waiting.map(() => "lead"), ...late.map((o) => o.kind), ...soon.map((o) => o.kind)];
  const shapes = [...new Map(kinds.map(shapeOf).map((s) => [s[1], s])).values()];
  const before = total ? `<div class="line__late">${past.join("")}</div>` : "";
  return `<div class="line">${before}<div class="line__run"><div class="line__pins" style="block-size:${Math.max(1, lanes.length) * 1.5}rem">${pins.join("")}</div><div class="line__scale"><span>today</span><span>15d</span><span>30d</span></div></div></div><p class="legend">${shapes.map(([shape, name]) => `<span class="quiet">${glyph(shape)}${esc(name)}</span>`).join("")}</p>`;
}

function dueCard(d) {
  if (!d.obligations) return unread("Due", "obligations.md", full("due"));
  const { waiting, total } = needs(d);
  const { soon, later } = deadlines(d);
  const owner = d.obligations.dated.find((o) => o.inbound)?.owner ?? "";
  const calls = (d.pipeline.waiting ?? []).filter((w) => !waiting.includes(w)).map((w) => ({
    key: keyOf.waiting(w),
    chip: w.received ? shortDate(w.received) : "",
    title: "Reply to the application",
    names: namesIn(d, owner),
    stamp: standingStamp(standing(w)) + stampFor(d, keyOf.waiting(w)),
    link: replyTo(d, w),
    detail: applicationDetail(d, w),
  }));
  const rows = [...calls, ...soon.map((o) => dutyRow(d, o))];
  const behind = total ? `<p class="duelate"><a href="#/today/receipt">${total} overdue ${total === 1 ? "is" : "are"} on the receipt</a></p>` : "";
  const undated = later.filter(needsDate);
  const further = later.filter((o) => !needsDate(o));
  const kinds = [...new Set(undated.map((o) => o.kind))].join(", ");
  const clear = emptyLine(isFresh(d, "register:obligations") ? "The next 14 days are clear." : "Nothing due at the last reading.");
  const recurring = d.obligations.recurring?.length ? more("Recurring", `<ul class="plain">${d.obligations.recurring.map((r) => `<li>${esc(`${r.when} · ${r.owner}: ${r.what}`)}</li>`).join("")}</ul>`) : "";
  const blind = undated.length ? expand("due-undated", `${plural(undated.length, "date")} missing: ${kinds}`, ledger(undated.map((o) => dutyRow(d, o)))) : "";
  const rest = `${blind ? `<div>${blind}</div>` : ""}${further.length ? expand("due-more", `+${further.length} later`, ledger(further.map((o) => dutyRow(d, o)))) : ""}`;
  return card(`${head("Due", { count: rows.length, side: origin(d, "register:obligations") })}${behind}${deadlineLine(d)}${rows.length ? ledger(rows) : clear}${rest}${recurring}`, full("due"));
}

export const today = (d) => `<div class="top">${four(d)}${receipt(d)}</div>${vitalsStrip(d)}${d.audience === "founder" ? decideCard(d) : ""}${dueCard(d)}`;
