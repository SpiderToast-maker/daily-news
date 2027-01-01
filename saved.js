"use strict";
// The Saved page. Everything is built with textContent, so titles and summaries are never read as HTML.
const selected = new Set(), open = new Set();
const h = (tag, props = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children.filter(c => c !== null && c !== ""));
  return e;
};
const a = (url, text) => h("a", { href: url, rel: "noopener noreferrer", textContent: text });
const button = (text, onclick, cls = "") => h("button", { type: "button", textContent: text, onclick, className: cls });
const shortDay = d => d ? new Date(d + "T12:00").toLocaleDateString("en-GB", { day: "numeric", month: "short" }) : "";
const edit = (url, values) => change(items => items.map(i => i.url === url ? { ...i, ...values } : i));

function card(i) {
  const repo = i.kind === "repo", [owner, name] = repo ? i.repo.split("/") : [];
  const pick = h("input", { type: "checkbox", checked: selected.has(i.url), onchange: () => { pick.checked ? selected.add(i.url) : selected.delete(i.url); bar(); } });
  pick.setAttribute("aria-label", "Select " + i.title);
  const actions = h("div", { className: "full" });
  if (i.detail.length) {
    const d = h("details", { open: open.has(i.url), ontoggle: () => d.open ? open.add(i.url) : open.delete(i.url) }, h("summary", { textContent: "Summary" }));
    for (const p of i.detail) d.append(h("h4", { textContent: p.heading }),
      p.parts.length === 1 ? h("p", { textContent: p.parts[0] }) : h("ul", {}, ...p.parts.map(t => h("li", { textContent: t }))));
    actions.append(d);
  }
  actions.append(
    button(i.read ? "Mark as unread" : "Mark as read", () => { if (edit(i.url, { read: !i.read })) renderSaved(); }),
    button("Remove", () => {
      const was = selected.has(i.url), now = loadSafe().find(x => x.url === i.url) || i;
      if (!remove(i.url)) return;
      selected.delete(i.url);
      renderSaved();
      // Back in its old place: the list is sorted by the time of saving.
      toast("Removed from Saved", "Undo", () => { if (add(now)) { if (was) selected.add(i.url); renderSaved(); } });
    }),
    a(i.url, repo ? "Full repo on GitHub" : "Full article"));
  if (i.discussion) actions.append(a(i.discussion, "Comments"));

  const from = h("span", { textContent: (i.read ? "Read · " : "") + shortDay(i.day) });
  const parts = repo
    ? [h("div", { className: "who" }, h("img", { src: `https://github.com/${owner}.png?size=80`, alt: "", width: 40, height: 40, loading: "lazy" }),
        h("div", {}, h("h3", {}, a(i.url, name)), h("p", { className: "owner", textContent: owner }))),
       h("p", { textContent: i.text }),
       h("p", { className: "meta" }, h("span", { textContent: "★ " + (i.stars || "?") }), i.language ? h("span", { textContent: i.language }) : null, from)]
    : [h("p", { className: "meta" }, h("span", { textContent: i.source }), from), h("h3", {}, a(i.url, i.title)),
       ["Comments", "No description in the source."].includes(i.text) ? null : h("p", { textContent: i.text })];
  if (repo) {
    const note = h("textarea", { rows: 1, maxLength: 1000, value: i.note, placeholder: "What I want with it (optional)", oninput: () => edit(i.url, { note: note.value }) });
    note.setAttribute("aria-label", "What I want with " + i.repo);
    parts.push(note);
  }
  return h("article", { className: "saved" + (i.read ? " read" : "") }, h("label", { className: "pick" }, pick), h("div", { className: "body" }, ...parts.filter(Boolean), actions));
}

const byKind = kind => loadSafe().filter(i => i.kind === kind).sort((x, y) => y.savedAt - x.savedAt);

function renderSaved() {
  for (const [id, kind, empty] of [["news", "news", "No saved news yet. Tap Save under an item on the daily page."], ["repos", "repo", "No saved repos yet. Tap Save under a repo on the daily page."]]) {
    const items = byKind(kind), section = document.getElementById(id);
    section.querySelector(".list").replaceChildren(...(items.length ? items.map(card) : [h("p", { className: "note", textContent: empty })]));
    for (const b of document.querySelectorAll(`.count-${id}`)) b.textContent = items.length;
    const all = section.querySelector(".all");
    all.hidden = !items.length;
    all.onclick = () => {
      const every = items.every(i => selected.has(i.url));
      for (const i of items) every ? selected.delete(i.url) : selected.add(i.url);
      renderSaved();
    };
  }
  showCount(loadSafe());
  bar();
}

function bar() {
  const items = loadSafe();
  for (const url of selected) if (!items.some(i => i.url === url)) selected.delete(url);
  document.getElementById("bar").hidden = !selected.size;
  document.getElementById("picked").textContent = selected.size + " selected";
  for (const [id, kind] of [["news", "news"], ["repos", "repo"]]) {
    const mine = items.filter(i => i.kind === kind);
    document.querySelector(`#${id} .all`).textContent = mine.length && mine.every(i => selected.has(i.url)) ? "Select none" : "Select all";
  }
}

const oneLine = t => t.replace(/\s+/g, " ").trim();
function firstSentence(text) {
  const t = oneLine(text), end = t.slice(30).search(/[.!?](?= [A-Z0-9"'(]|$)/);
  const s = end < 0 ? t : t.slice(0, 30 + end + 1);
  return s.length > 220 ? s.slice(0, 217).trimEnd() + "..." : s;
}
function shareText() {
  const block = (kind, title) => {
    const items = byKind(kind).filter(i => selected.has(i.url));
    return items.length ? title + "\n\n" + items.map(i => [`${kind === "repo" ? i.repo : oneLine(i.title)}: ${i.url}`, firstSentence(i.text),
      kind === "repo" && i.note.trim() ? "What I want with it: " + oneLine(i.note) : ""].filter(Boolean).join("\n")).join("\n\n") : "";
  };
  return [block("repo", "Saved repos from my news app:"), block("news", "Saved news from my news app:")].filter(Boolean).join("\n\n");
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const box = h("textarea", { value: text, className: "offscreen" });
    document.body.append(box);
    box.select();
    const ok = document.execCommand("copy");
    box.remove();
    if (!ok) return toast("Copying is blocked in this browser.");
  }
  toast("Copied");
}
document.getElementById("copy").onclick = () => copy(shareText());
document.getElementById("clear").onclick = () => { selected.clear(); renderSaved(); };
document.getElementById("share").onclick = async () => {
  const text = shareText();
  if (!navigator.share) return copy(text);
  try { await navigator.share({ text }); } catch (e) { if (e.name !== "AbortError") copy(text); }
};

document.getElementById("export").onclick = async () => {
  const items = loadSafe();
  if (!items.length) return toast("Nothing saved yet.");
  const name = `saved-news-${new Date().toLocaleDateString("sv")}.json`;
  const file = new File([JSON.stringify({ app: "daily-news", version: VERSION, items }, null, 1)], name, { type: "application/json" });
  // On a phone the share sheet offers "Save to Files"; a download link is unreliable in a home screen app.
  if (matchMedia("(pointer:coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === "AbortError") return; }
  }
  const link = h("a", { href: URL.createObjectURL(file), download: name });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
};
const input = document.getElementById("file");
document.getElementById("import").onclick = () => input.click();
input.onchange = async () => {
  const file = input.files[0];
  input.value = "";
  if (!file) return;
  let data = null;
  try { if (file.size <= 10e6) data = JSON.parse(await file.text()); } catch { /* said below */ }
  if (!data || !Array.isArray(data.items)) return toast("This is not a saved list from this app.");
  if (data.version > VERSION) return toast("This file is from a newer version of the app.");
  const incoming = new Map(data.items.map(cleanItem).filter(Boolean).map(i => [i.url, i]));
  let added = 0;
  // Adds only: what is already here stays, and gets a note from the file only if it has none.
  const ok = change(items => {
    const here = new Set(items.map(i => i.url)), fresh = [...incoming.values()].filter(i => !here.has(i.url));
    added = fresh.length;
    return [...items.map(i => !i.note && incoming.get(i.url)?.note ? { ...i, note: incoming.get(i.url).note } : i), ...fresh];
  });
  if (!ok) return;
  renderSaved();
  toast(`${added} added, ${incoming.size - added} already here`);
};
renderSaved();
