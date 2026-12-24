import { card, clip, detail, emptyLine, esc, facts, head, ledger, lines, missing, more, para, rowId, standingStamp, unread, unreadText } from "../kit.js";
import { bare, isUnrecorded, lateBills, namesIn, standing } from "../model.js";
import { origin, folded } from "./shared.js";

const short = (text) => clip(bare(text), 5);
const amount = (text) => (isUnrecorded(text) ? missing(short(text)) : esc(short(text)));

const FIGURE = /^(?:[₹$€£]|[A-Z]{3} )?\d[\d,]*(?:\.\d+)?(?: [A-Z]{3}\b)?/;
const cost = (c) => {
  const figure = c.amount.match(FIGURE)?.[0];
  if (!figure) return amount(c.amount);
  return esc([figure, isUnrecorded(c.period) ? "" : clip(c.period.split(",")[0], 3)].filter(Boolean).join(" "));
};

const renewal = (text) => {
  const first = text.split(/[.,]\s/)[0];
  return /^(n\/a|not recorded)/i.test(first) || first.split(/\s+/).length > 4 ? "" : esc(first);
};

const cashAsk = (d) => d.decisions?.open.find((q) => q.id === "D-011");

function position(d, label, text) {
  const ask = isUnrecorded(text) && cashAsk(d);
  if (!ask) return [label, amount(text)];
  return [label, `<a class="money__asks" href="#/today/${rowId(ask.id)}" aria-label="${esc(`${label} ${short(text)}: decide ${ask.id}`)}">${amount(text)}</a>`];
}

function positionBody(d) {
  const m = d.money;
  const figures = [["Cash", m.cash], ["Income", m.income], ["Monthly cost", m.monthly], ["Runway", m.runway]];
  if (!figures.every(([, text]) => isUnrecorded(text))) return lines(figures.map(([label, text]) => position(d, label, text)));
  const words = "Record cash, income, cost and runway";
  const ask = cashAsk(d);
  return ask ? `<p><a class="money__asks" href="#/today/${rowId(ask.id)}" aria-label="${esc(`${words}: decide ${ask.id}`)}">${words}</a></p>` : emptyLine(words);
}

const invoicedBody = (rows) => (rows.every((r) => isUnrecorded(r.invoiced) && isUnrecorded(r.paid)) ? emptyLine("Record what each client is invoiced") : ledger(rows.map((r) => ({ title: r.client, value: amount(r.invoiced), detail: facts([["Invoiced", r.invoiced], ["Paid", r.paid]]) }))));

export function moneyPage(d) {
  const m = d.money;
  const toolRow = (t) => ({ title: t.tool, value: renewal(t.renews), names: namesIn(d, t.owner), detail: facts([["Plan", t.plan], ["Renews", t.renews], ["Used for", t.usedFor], ["Checked", t.checked]]) });
  const tools = card(`${head("Tools", { count: d.tools?.rows.length ?? null, side: origin(d, "register:tools") })}${d.tools ? folded("tools-more", d.tools.rows.map(toolRow), 6) : unreadText("tools.md")}`, { span: "3", id: "tools" });
  if (!m) return `${unread("Money", "money.md", { span: "3", id: "position" })}${tools}`;
  const [bill] = lateBills(d);
  const [step] = m.first.split(/[:.]\s/);
  const first = { title: step, stamp: bill ? standingStamp(standing(bill)) : "", names: bill ? namesIn(d, bill.owner) : [], link: bill?.link, detail: detail({ texts: [m.first], link: bill?.link, copy: m.first }) };
  return [
    card(`${head("First step", { side: origin(d, "register:money") })}${ledger([first])}`, { span: "3", id: "first" }),
    card(`${head("Position", { side: origin(d, "register:money") })}${positionBody(d)}${more("Where this comes from", para("A founder writes these lines in money.md. Nothing here is estimated."))}`, { span: "half", id: "position" }),
    card(`${head("Running costs", { count: m.costs.length, side: origin(d, "register:money") })}${ledger(m.costs.map((c) => ({ title: c.item, value: cost(c), detail: facts([["Amount", c.amount], ["Period", c.period], ["Last charged", c.last]]) })))}`, { span: "half", id: "costs" }),
    card(`${head("Invoiced", { side: origin(d, "register:money") })}${invoicedBody(m.incomeRows)}`, { span: "3", id: "invoiced" }),
    tools,
  ].join("");
}
