import Fuse from "./vendor/fuse.mjs";
import { ago, card, esc, hash, head, link, longToday, plural, quiet, rowId, stamp } from "./kit.js";
import { canOpen, forget, load, NeedsSignIn, NoAccess } from "./data.js";
import { session, signInWithToken, signOut } from "./auth.js";
import { entries, needs, onlyFor, parseRoute, prospectHref, weekText } from "./model.js";
import { lead, PAGES, staleLine } from "./pages/index.js";
import { opening, paletteIndex } from "./palette.js";

const $ = (id) => document.getElementById(id);
const state = { config: null, audience: null, data: null, screen: "loading", mine: "", before: null, jump: 0, isStill: false, other: null, found: [], at: 0 };

const pagesFor = () => PAGES.filter((p) => p.who.includes(state.audience));

const stored = (store, key) => {
  try {
    return JSON.parse(globalThis[store].getItem(key));
  } catch {
    return null;
  }
};
const keep = (store, key, value) => {
  try {
    globalThis[store].setItem(key, JSON.stringify(value));
  } catch {}
};

function route() {
  const { id, part, query } = parseRoute(location.hash);
  return { page: pagesFor().find((p) => p.id === id) ?? pagesFor()[0], part, query };
}

const signsOf = (data) => Object.fromEntries(entries(data).map((e) => [hash(e.key), hash(e.sign)]));

function rememberVisit() {
  const key = `auxo-command.seen.${state.audience}`;
  const now = signsOf(state.data);
  if (!state.before) {
    state.before = stored("sessionStorage", key) ?? stored("localStorage", key) ?? now;
    keep("sessionStorage", key, state.before);
  }
  keep("localStorage", key, now);
}

function view() {
  const d = onlyFor(state.data, state.mine);
  const changed = entries(d).filter((e) => state.before[hash(e.key)] !== hash(e.sign));
  const fresh = new Map(changed.map((e) => [e.key, hash(e.key) in state.before ? "changed" : "new"]));
  return { ...d, fresh, changed, query: route().query };
}

function setScreen(name) {
  state.screen = name;
  $("app").dataset.state = name;
  if (name === "ready") return;
  state.data = null;
  for (const id of ["tabs", "tabbar", "age", "mine"]) $(id).innerHTML = "";
  document.title = "AUXO command";
  $("help").hidden = true;
  for (const id of ["jump", "sheet"]) $(id).close();
}

function message(title, body) {
  setScreen("message");
  $("main").innerHTML = `<div class="grid">${card(`${head(title)}<p>${body}</p>`, { span: "3" })}</div>`;
}

const tab = (d, page) => (p) => {
  const n = p.count?.(d) ?? 0;
  return `<a href="#/${p.id}"${p === page ? ' aria-current="page"' : ""}>${esc(p.label)}${n ? `<span class="badge" aria-label="${n} to look at">${n}</span>` : ""}</a>`;
};

const HORIZONS = ["today", "week", "year"];
const ON_PHONE = [...HORIZONS, "pipeline"];

function drawNav(page, d) {
  const pages = pagesFor();
  $("lastkey").textContent = pages.length;
  const draw = (list) => list.map(tab(d, page)).join("");
  const isHorizon = (p) => HORIZONS.includes(p.id);
  $("tabs").innerHTML = `<div>${draw(pages.filter(isHorizon))}</div><div>${draw(pages.filter((p) => !isHorizon(p)))}</div>`;
  const rest = pages.filter((p) => !ON_PHONE.includes(p.id));
  const isRest = rest.includes(page);
  const count = rest.reduce((n, p) => n + (p.count?.(d) ?? 0), 0);
  $("tabbar").innerHTML = `${draw(pages.filter((p) => !rest.includes(p)))}<button type="button" data-open="sheet" aria-haspopup="dialog"${isRest ? ' data-current="true"' : ""}>More${count ? `<span class="badge" aria-label="${count} to look at">${count}</span>` : ""}</button>`;
  $("sheetlinks").innerHTML = draw(rest);
}

function drawCommands() {
  const isHosted = state.config.auth.mode === "github" && session();
  const button = (command, words) => `<button type="button" data-command="${command}">${words}</button>`;
  const list = [state.other ? button("switch", state.other === "partner" ? "Partner view" : "Founder view") : "", button("print", "Print"), button("keys", "Keys"), isHosted ? button("signout", "Sign out") : ""];
  $("menu").innerHTML = list.join("");
  $("sheetcommands").innerHTML = list.filter((html) => !html.includes('"keys"')).join("");
}

function draw() {
  if (!state.data) return;
  const { page } = route();
  const d = view();
  drawNav(page, d);
  drawCommands();
  drawMine();
  $("main").innerHTML = `${staleLine(d)}<div class="title title--${page.id}">${lead(page, d)}<p class="today">${esc(longToday())}</p></div><div class="grid grid--${page.id}">${page.draw(d)}</div>`;
  const { total } = needs(d);
  document.title = `${total ? `(${total}) ` : ""}${page.label} · AUXO command`;
  tick(d.changed);
}

function drawMine() {
  const { founders = [] } = state.data.people ?? {};
  const box = $("mine");
  box.hidden = state.audience !== "founder" || !founders.length;
  box.innerHTML = ["", ...founders].map((name) => `<button type="button" data-mine="${esc(name)}" aria-pressed="${name === state.mine}">${esc(name || "All")}</button>`).join("");
}

function setMine(name) {
  state.mine = name;
  keep("localStorage", "auxo-command.mine", name);
  draw();
}

function setPanel(panel, isOpen) {
  const openers = [...document.querySelectorAll(`[aria-controls="${panel.id}"]`)];
  const group = openers[0]?.dataset.group;
  if (isOpen && group) for (const b of document.querySelectorAll(`[data-group="${group}"][aria-expanded="true"]`)) if (b.getAttribute("aria-controls") !== panel.id) setPanel($(b.getAttribute("aria-controls")), false);
  panel.hidden = !isOpen;
  for (const b of openers) b.setAttribute("aria-expanded", String(isOpen));
}

function scrollToPart() {
  const { part } = route();
  const target = part ? $(part) : null;
  if (!target) return window.scrollTo(0, 0);
  const panel = target.closest(".panel");
  if (panel) setPanel(panel, true);
  const detail = target.matches(".entry, .ask") ? target.querySelector("details") : null;
  if (detail) detail.open = true;
  target.scrollIntoView();
}

function tick(changed = view().changed) {
  const text = `Data ${ago(state.data.builtAt)}`;
  const isOld = (Date.now() - Date.parse(state.data.builtAt)) / 60000 > 180;
  const target = changed[state.jump % (changed.length || 1)];
  const html = `${isOld ? `${stamp("stale", "clay")}${quiet(text)}` : quiet(text)}${target ? link({ href: `#/${target.page}/${rowId(target.key)}` }, plural(changed.length, "change")) : ""}`;
  $("age").innerHTML = html;
  $("sheetage").innerHTML = html;
}

async function refresh() {
  if (state.screen === "unreachable") return start();
  if (state.screen !== "ready") return;
  try {
    const next = await load(state.config, state.audience);
    if (state.screen !== "ready") return;
    if (next) {
      const isFirst = !state.data;
      state.data = next;
      rememberVisit();
      draw();
      if (isFirst && route().part) scrollToPart();
    } else if (state.data) tick();
  } catch (e) {
    if (e instanceof NeedsSignIn) return signIn("That sign-in has ended. Paste a token to open the dashboard.");
    if (e instanceof NoAccess && state.config.auth.mode === "github") {
      signOut();
      return signIn("This view is no longer shared with that token. Ask a founder for access, then sign in.");
    }
    if (!state.data) return unreachable();
    $("age").innerHTML = quiet("Could not refresh");
  }
}

function unreachable() {
  message(state.config.auth.mode === "github" ? "Could not reach GitHub" : "Could not reach the local server", "Your sign-in is kept. This page tries again by itself; reload to try now.");
  setScreen("unreachable");
}

function signIn(text = "") {
  const a = state.config.auth;
  setScreen("signin");
  $("main").innerHTML = `<div class="grid"><section class="card span-2 signin"><header class="card__head"><h2>Sign in</h2></header><p>This page holds no data. It reads the dashboard from a private GitHub repository with your token, which this tab forgets when it closes.</p><ol class="plain"><li>On GitHub open Settings, Developer settings, Fine-grained tokens, Generate new token.</li><li>Resource owner: <b>${esc(a.org)}</b>. Repository access: only the dashboard data repository you were given.</li><li>Permissions: Contents, read-only. Nothing else.</li><li>Paste the token below.</li></ol><form id="tokenform"><label for="token">Fine-grained token</label><input id="token" type="password" autocomplete="off" spellcheck="false" required><button class="primary" type="submit">Open the dashboard</button><p id="signinmsg" class="missing" role="alert">${esc(text)}</p></form></section></div>`;
  $("tokenform").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    try {
      await signInWithToken($("token").value);
      await start();
    } catch (e) {
      $("signinmsg").textContent = e.message;
    }
  });
}

async function start() {
  const { config } = state;
  const views = [];
  try {
    for (const a of ["founder", "partner"]) if (await canOpen(config, a)) views.push(a);
  } catch (e) {
    if (e instanceof NeedsSignIn) return signIn();
    return unreachable();
  }
  if (!views.length) {
    if (config.auth.mode === "github") {
      signOut();
      return signIn("That token cannot read a dashboard data repository. Check the repository and the Contents permission.");
    }
    return message("No data yet", BUILD_FIRST);
  }
  const asked = new URLSearchParams(location.search).get("view");
  state.audience = views.includes(asked) ? asked : views[0];
  state.before = null;
  state.mine = state.audience === "founder" ? (stored("localStorage", "auxo-command.mine") ?? "") : "";
  setScreen("ready");
  $("app").dataset.audience = state.audience;
  state.other = views.find((v) => v !== state.audience) ?? null;
  await refresh();
}

function tips() {
  const tip = $("tip");
  const show = (el) => {
    tip.textContent = el.dataset.tip;
    tip.hidden = false;
    const r = el.getBoundingClientRect();
    const w = tip.offsetWidth;
    tip.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
    tip.style.top = `${Math.max(8, r.top - tip.offsetHeight - 8) + window.scrollY}px`;
  };
  const hide = () => (tip.hidden = true);
  const target = (e) => (e.target instanceof Element ? e.target.closest("[data-tip]") : null);
  document.addEventListener("pointerover", (e) => (target(e) ? show(target(e)) : hide()));
  document.addEventListener("focusin", (e) => (target(e) ? show(target(e)) : hide()));
  document.addEventListener("focusout", hide);
  document.addEventListener("keydown", (e) => e.key === "Escape" && hide());
  window.addEventListener("scroll", hide, { passive: true });
}

document.querySelector(".skip").addEventListener("click", (e) => {
  e.preventDefault();
  $("main").focus();
});

document.addEventListener("click", async (e) => {
  const near = (selector) => (e.target instanceof Element ? e.target.closest(selector) : null);
  const mine = near("[data-mine]");
  if (mine) return setMine(mine.dataset.mine);
  const dialog = near("[data-open]");
  if (dialog) return openDialog(dialog.dataset.open);
  const command = near("[data-command]");
  if (command) return run(command.dataset.command);
  if (near("[data-close]")) return near("dialog").close();
  if (e.target instanceof Element && e.target.matches("dialog")) return e.target.close();
  const opener = near("button[aria-controls]");
  if (opener) {
    const panel = $(opener.getAttribute("aria-controls"));
    const isOpening = opener.getAttribute("aria-expanded") !== "true";
    setPanel(panel, isOpening);
    if (isOpening && opener.dataset.group) panel.scrollIntoView({ block: "nearest" });
    return;
  }
  if (near("[data-still]")) state.isStill = true;
  const jump = near('a[href^="#/"]');
  if (jump) {
    if (jump.getAttribute("href") === location.hash) scrollToPart();
    if (near("#age, #sheetage")) state.jump += 1;
    for (const id of ["jump", "sheet"]) $(id).close();
    return;
  }
  const b = near("[data-copy], [data-copy-week]");
  if (!b) return;
  const text = b.dataset.copy ?? weekText(view());
  const words = (b.dataset.words ??= b.textContent);
  try {
    await navigator.clipboard.writeText(text);
    b.textContent = "Copied";
    b.dataset.done = "";
  } catch {
    b.textContent = "Copy failed";
  }
  setTimeout(() => {
    b.textContent = words;
    delete b.dataset.done;
  }, 2000);
});

window.addEventListener("hashchange", () => {
  if (!state.data) return;
  draw();
  if (state.isStill) {
    state.isStill = false;
    return;
  }
  $("main").focus({ preventScroll: true });
  scrollToPart();
});

document.addEventListener("input", (e) => {
  if (e.target === $("jumpbox")) return find(e.target.value);
  const box = e.target instanceof Element ? e.target.closest("[data-search]") : null;
  if (!box) return;
  const at = box.selectionStart;
  history.replaceState(null, "", prospectHref({ ...route().query, n: "" }, { q: box.value }));
  draw();
  const next = $(box.id);
  next.focus();
  next.setSelectionRange(at, at);
});

function openDialog(id) {
  if (!state.data) return;
  $("menu").hidePopover?.();
  $(id).showModal();
  if (id !== "jump") return;
  const box = $("jumpbox");
  box.value = "";
  const d = { ...view(), canSwitch: Boolean(state.other) };
  state.index = paletteIndex(d, pagesFor());
  state.fuse = new Fuse(state.index, { keys: [{ name: "label", weight: 3 }, { name: "hint", weight: 1 }, { name: "kind", weight: 1 }, { name: "owner", weight: 1 }], threshold: 0.25, ignoreLocation: true });
  find("");
  box.focus();
}

function find(text) {
  const query = text.trim();
  state.found = query ? state.fuse.search(query, { limit: 8 }).map((r) => r.item) : opening(state.index);
  state.at = 0;
  const isTile = (x) => !query && x.kind === "page";
  const option = (x, i) => {
    const small = isTile(x) ? "" : `<small>${esc([x.kind, x.hint, x.owner].filter(Boolean).join(" · "))}</small>`;
    const inside = `<span>${esc(x.label)}</span>${small}`;
    const attrs = `id="jump-${i}" tabindex="-1" role="option" aria-selected="${i === 0}"`;
    if (x.command) return `<button type="button" data-command="${esc(x.command)}" ${attrs}>${inside}</button>`;
    return `<a href="${esc(x.link ? x.link.href : x.href)}"${x.link ? ' target="_blank" rel="noopener noreferrer"' : ""} ${attrs}>${inside}</a>`;
  };
  const drawn = state.found.map((x, i) => ({ isTile: isTile(x), html: option(x, i) }));
  const join = (tiles) => drawn.filter((x) => x.isTile === tiles).map((x) => x.html).join("");
  const tiles = join(true);
  $("jumplist").innerHTML = `${join(false)}${tiles ? `<div class="jump__pages" role="presentation">${tiles}</div>` : ""}`;
  $("jumpnone").hidden = state.found.length > 0;
  $("jumpbox").setAttribute("aria-activedescendant", state.found.length ? "jump-0" : "");
}

function choose(step) {
  if (!state.found.length) return;
  $(`jump-${state.at}`).setAttribute("aria-selected", "false");
  state.at = (state.at + step + state.found.length) % state.found.length;
  const next = $(`jump-${state.at}`);
  next.setAttribute("aria-selected", "true");
  next.scrollIntoView({ block: "nearest" });
  $("jumpbox").setAttribute("aria-activedescendant", next.id);
}

function run(command) {
  for (const id of ["jump", "sheet"]) $(id).close();
  $("menu").hidePopover?.();
  if (command.startsWith("mine:")) return setMine(command.slice(5));
  if (command === "print") return window.print();
  if (command === "keys") return ($("help").hidden = !$("help").hidden);
  if (command === "signout") signOut();
  if (command === "signout") return location.reload();
  forget(state.other);
  location.search = `?view=${state.other}`;
}

document.addEventListener("keydown", (e) => {
  if (!state.data) return;
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
    e.preventDefault();
    return $("jump").open ? $("jump").close() : openDialog("jump");
  }
  if ($("jump").open) {
    const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
    if (step) choose(step);
    else if (e.key === "Enter" && state.found.length) $(`jump-${state.at}`).click();
    else return;
    return e.preventDefault();
  }
  if (e.ctrlKey || e.metaKey || e.altKey || $("sheet").open) return;
  if (e.target instanceof Element && e.target.closest("input, textarea, select, [contenteditable]")) return;
  const page = /^[1-9]$/.test(e.key) ? pagesFor()[Number(e.key) - 1] : null;
  if (page) location.hash = `#/${page.id}`;
  else if (e.key === "/") {
    e.preventDefault();
    openDialog("jump");
  } else if (e.key === "m" && !$("mine").hidden) {
    const names = ["", ...state.data.people.founders];
    setMine(names[(names.indexOf(state.mine) + 1) % names.length]);
  } else if (e.key === "?") $("help").hidden = !$("help").hidden;
  else if (e.key === "Escape") $("help").hidden = true;
});

const BUILD_FIRST = "Run <code>node Github/auxo-command/dashboard/build.mjs</code> from the workspace root, then reload.";

tips();
state.config = await fetch("config.json", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
if (state.config) {
  await start();
  setInterval(refresh, Math.max(30, state.config.refreshSeconds ?? 60) * 1000);
} else message("The dashboard has no settings yet", BUILD_FIRST);
