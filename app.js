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
  const inRepos = document.getElementById("repos").getBoundingClientRect().top < innerHeight / 3;
  repos.classList.toggle("on", inRepos);
  news.classList.toggle("on", !inRepos);
};
addEventListener("scroll", mark, { passive: true });
mark();
