(() => {
  const cover = document.getElementById("cover");
  const track = document.getElementById("hero-scroll");
  const switcher = document.querySelector("#site-shell .versions a");
  const archive = document.documentElement.dataset.releaseVersion === "1.0";
  // Map by topic, not by scroll percentage. The articles have different lengths.
  const pairs = archive ? [
    ["overview", "overview"], ["vision", "introduction"], ["demos", "capabilities"],
    ["technical", "realtime"], ["data-engine", "research"], ["model-family", "method"], ["build", "explore"],
    ["blog", "blog"]
  ] : [
    ["overview", "overview"], ["introduction", "vision"], ["capabilities", "demos"],
    ["realtime", "technical"], ["research", "data-engine"], ["method", "model-family"], ["explore", "build"],
    ["blog", "blog"]
  ];
  const topics = pairs.map(([from, to]) => [document.getElementById(from), to]);
  function updateDestination() {
    const line = Math.max(175, Math.min(innerHeight * .35, 260));
    const topic = topics.findLast(([section]) => section.getBoundingClientRect().top <= line);
    const hash = "#" + (topic || topics[0])[1];
    if (switcher.hash !== hash) switcher.hash = hash;
  }
  addEventListener("scroll", updateDestination, {passive:true});
  addEventListener("resize", updateDestination);
  addEventListener("pageshow", updateDestination);
  updateDestination();

  // Keep ordinary links, including browser back/forward and opening in a new tab.
  const key = "solarwm:release";
  document.addEventListener("click", event => {
    const link = event.target.closest("a[data-release]");
    if (!link || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const travel = track.offsetHeight - cover.offsetHeight;
    const onCover = cover.contains(link);
    const scene = Number(cover.dataset.scene || 0);
    const clip = cover.querySelectorAll("[data-hero-scene]")[scene]?.dataset.src;
    try {
      sessionStorage.setItem(key, JSON.stringify({
        url:link.href, time:Date.now(), scene, clip,
        playhead:onCover ? Number(cover.dataset.playhead) : 0,
        progress:onCover && travel > 0 ? Math.min(1, scrollY / travel) : 0
      }));
    } catch { /* Storage is optional, including for local HTML previews. */ }
    // On the cover, let the toggle finish sliding before the page changes.
    const toggle = link.closest(".hero-topbar .versions");
    if (!toggle || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    event.preventDefault();
    if (toggle.classList.contains("is-switching")) return;
    toggle.classList.add("is-switching");
    setTimeout(() => location.assign(link.href), 330);
  });
  // Coming back through history restores the page as it was, so put the thumb back without sliding.
  addEventListener("pageshow", () => {
    for (const toggle of document.querySelectorAll(".hero-topbar .versions.is-switching")) {
      toggle.classList.add("is-still");
      toggle.classList.remove("is-switching");
      requestAnimationFrame(() => requestAnimationFrame(() => toggle.classList.remove("is-still")));
    }
  });

  // Arrive at the destination itself, without scrolling past the other chapters.
  if (location.hash) {
    const root = document.documentElement;
    root.style.scrollBehavior = "auto";
    addEventListener("pageshow", () => {
      requestAnimationFrame(() => root.style.removeProperty("scroll-behavior"));
    }, {once:true});
  }

  let from;
  try {
    from = JSON.parse(sessionStorage.getItem(key));
    sessionStorage.removeItem(key);
  } catch { return; }
  if (!from || from.url !== location.href || Date.now() - from.time > 15000) return;
  const scenes = cover.querySelectorAll("[data-hero-scene]");
  if (Number.isInteger(from.scene) && from.scene >= 0 && scenes.length) {
    // Releases can have different galleries. Only seek when the footage matches.
    const index = from.scene % scenes.length;
    cover.dataset.resumeScene = index;
    if (from.clip === scenes[index].dataset.src && Number.isFinite(from.playhead)) {
      cover.dataset.playhead = from.playhead;
    }
  }
  if (from.progress > 0 && from.progress <= 1 && !location.hash) {
    scrollTo({top:from.progress * (track.offsetHeight - cover.offsetHeight), behavior:"instant"});
  }
})();
