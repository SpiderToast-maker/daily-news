"use strict";
// The saved list lives only in this browser (localStorage). It is never sent anywhere by this page.
const KEY = "daily-news.saved", VERSION = 1;
const isText = (x, max) => typeof x === "string" && x.length <= max;
const isLink = x => isText(x, 2000) && /^https?:\/\//.test(x);

// One saved item in the shape of VERSION 1, or null if it is not usable. Also used for imported files.
function cleanItem(x) {
  if (!x || typeof x !== "object" || !isLink(x.url) || !isText(x.title, 1000)) return null;
  const text = (v, max = 4000) => isText(v, max) ? v : "";
  const detail = Array.isArray(x.detail) ? x.detail.slice(0, 20).filter(p => p && isText(p.heading, 300) && Array.isArray(p.parts))
    .map(p => ({ heading: p.heading, parts: p.parts.slice(0, 40).filter(t => isText(t, 4000)) })) : [];
  return {
    kind: x.kind === "repo" && /^[\w.-]+\/[\w.-]+$/.test(x.repo) ? "repo" : "news",
    url: x.url, title: x.title, text: text(x.text), detail, source: text(x.source, 300),
    discussion: isLink(x.discussion) ? x.discussion : "", repo: text(x.repo, 300), stars: text(x.stars, 40), language: text(x.language, 80),
    day: /^\d{4}-\d\d-\d\d$/.test(x.day) ? x.day : "", savedAt: Number.isFinite(x.savedAt) && x.savedAt > 0 ? x.savedAt : Date.now(),
    read: x.read === true, note: text(x.note, 1000),
  };
}

// Read fresh every time: another tab may have changed the list.
function load() {
  const raw = localStorage.getItem(KEY);
  if (!raw) return [];
  let data;
  try { data = JSON.parse(raw); } catch { data = null; }
  if (data && data.version > VERSION) throw new Error("The saved list is from a newer version of this page. Reload the page.");
  if (!data || !Array.isArray(data.items)) {
    localStorage.setItem(KEY + ".damaged", raw); // kept, not thrown away
    return [];
  }
  return data.items.map(cleanItem).filter(Boolean);
}

// Changes the list and stores it. Says so if the browser refuses, so nothing looks saved that is not.
function change(edit) {
  try {
    const items = edit(load());
    localStorage.setItem(KEY, JSON.stringify({ version: VERSION, items }));
    showCount(items);
    return true;
  } catch (e) {
    toast(e.name === "QuotaExceededError" ? "Not saved: the storage of this browser is full." : "Not saved: " + e.message);
    return false;
  }
}
const loadSafe = () => { try { return load(); } catch (e) { toast(e.message); return []; } };
const add = item => change(items => [item, ...items.filter(i => i.url !== item.url)]);
const remove = url => change(items => items.filter(i => i.url !== url));

function showCount(items) {
  for (const b of document.querySelectorAll(".saved-count")) b.textContent = items.length;
}

// A short message at the bottom, with an optional button such as Undo.
let toastTimer;
function toast(text, label, action) {
  let box = document.getElementById("toast");
  if (!box) {
    box = document.createElement("div");
    box.id = "toast";
    box.setAttribute("role", "status");
    document.body.append(box);
  }
  const words = document.createElement("span");
  words.textContent = text;
  box.replaceChildren(words);
  if (label) {
    const b = document.createElement("button");
    b.type = "button";
    b.textContent = label;
    b.onclick = () => { box.classList.remove("on"); action(); };
    box.append(b);
  }
  box.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove("on"), label ? 7000 : 3500);
}

// Save buttons of the daily page.
function paintButtons() {
  const saved = new Set(loadSafe().map(i => i.url));
  for (const b of document.querySelectorAll("article[data-item] .save")) {
    const on = saved.has(b.closest("article").dataset.url);
    b.setAttribute("aria-pressed", on);
    b.textContent = on ? "Saved" : "Save";
  }
}
document.addEventListener("click", e => {
  const b = e.target.closest("article[data-item] .save");
  if (!b) return;
  const card = b.closest("article"), old = loadSafe().find(i => i.url === card.dataset.url);
  if (old) {
    if (remove(old.url)) toast("Removed from Saved", "Undo", () => { add(old); paintButtons(); });
  } else {
    const item = cleanItem({ ...JSON.parse(card.dataset.item), day: document.documentElement.dataset.day, savedAt: Date.now() });
    if (item && add(item)) navigator.storage?.persist?.().catch(() => {});
  }
  paintButtons();
});

// Another tab, or coming back with the back button: show the list as it is now.
const refresh = () => { paintButtons(); showCount(loadSafe()); if (window.renderSaved) renderSaved(); };
addEventListener("storage", e => { if (e.key === KEY || e.key === null) refresh(); });
addEventListener("pageshow", e => { if (e.persisted) refresh(); });

// The home screen app can stay open for days: get the new page when it comes back into view on a later day.
const loaded = Date.now();
document.addEventListener("visibilitychange", () => {
  const now = new Date(), today = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, "0"), String(now.getDate()).padStart(2, "0")].join("-");
  const root = document.documentElement;
  if (!document.hidden && "latest" in root.dataset && root.dataset.day !== today && Date.now() - loaded > 60000) location.reload();
});

// Mark the section on screen in the News / Repos switch.
const news = document.querySelector('.switch a[href="#news"]'), repos = document.querySelector('.switch a[href="#repos"]');
const mark = () => {
  const inRepos = scrollY > 0 && document.getElementById("repos").getBoundingClientRect().top < innerHeight / 3;
  repos.classList.toggle("on", inRepos);
  news.classList.toggle("on", !inRepos);
};
addEventListener("scroll", mark, { passive: true });
mark();
paintButtons();
showCount(loadSafe());
