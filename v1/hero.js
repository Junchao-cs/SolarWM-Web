// Original SolarWM opening: reveal the center four, expand the wall, then
// zoom out of the "r" to show the full wordmark as the reader scrolls.
(() => {
  if (!location.hash && performance.getEntriesByType("navigation")[0]?.type === "reload") {
    history.scrollRestoration = "manual";
    scrollTo({ top: 0, behavior: "instant" });
  }
  const track = document.getElementById("hero-scroll");
  const cover = document.getElementById("cover");
  const grid = document.getElementById("intro-video-grid");
  const mask = document.getElementById("logo-mask-text");
  const focus = document.getElementById("logo-mask-focus");
  const copy = document.getElementById("intro-content");
  const title = document.getElementById("logo-slot");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const enhanced = matchMedia("(min-height: 635px)");
  const order = [5, 6, 10, 9, 4, 0, 1, 2, 3, 7, 11, 15, 14, 13, 12, 8];
  const videos = order.map((_, index) => {
    const tile = document.createElement("div");
    const video = document.createElement("video");
    const rank = order.indexOf(index);
    tile.className = "intro-video-tile";
    tile.style.setProperty("--delay", (rank < 4 ? 120 : 2200 + (rank - 4) * 110) + "ms");
    const base = "assets/videos/intro/tile-" + String(index + 1).padStart(2, "0");
    video.poster = base + ".jpg";
    video.dataset.src = base + ".mp4";
    video.muted = video.defaultMuted = video.loop = video.playsInline = true;
    video.disablePictureInPicture = true;
    video.preload = "none";
    tile.append(video);
    grid.append(tile);
    return video;
  });

  const expandAt = performance.now() + 1550;
  let visibleRows = 0, filmNearby = false;
  let limit = 4, timer;
  function buffered(video) {
    const ranges = video.buffered;
    return ranges.length === 1 && ranges.start(0) < .1 && ranges.end(0) >= video.duration - .1;
  }

  function nextBatch(retries = 0) {
    // Wait for the previous pair's first frames on a slow link. A stalled
    // clip must not hold up the rest of the wall indefinitely.
    const waiting = videos.filter(v => v.hasAttribute("src") && !v.error && v.readyState < 2);
    if (waiting.length >= 2 && retries < 6) {
      timer = setTimeout(() => nextBatch(retries + 1), 180);
      return;
    }
    timer = null;
    limit += 2;
    syncPlayback();
  }

  function syncPlayback() {
    const active = visibleRows > 0 && !document.hidden && !reduced.matches;
    const yieldToFilm = filmNearby || visibleRows < 4;
    for (const [rank, index] of order.entries()) {
      const video = videos[index];
      // The last row can still be visible above the film on a tall phone.
      // Let it keep looping only if it needs no more network traffic.
      if (yieldToFilm) {
        const complete = buffered(video);
        if (!complete || index < videos.length - visibleRows * 4) {
          SolarPlayback.idle(video, !complete);
          continue;
        }
      }
      if (active && (rank < limit || video.hasAttribute("src"))) {
        SolarPlayback.prepare(video);
        if (video.paused) video.play().catch(() => {}); // Keep the poster if autoplay is blocked.
      } else SolarPlayback.idle(video);
    }
    if (!active || yieldToFilm) {
      clearTimeout(timer);
      timer = null;
      limit = 4;
    } else if (limit < order.length && !timer) {
      // Match the staggered CSS reveal instead of starting twelve requests at once.
      const first = limit === 4 && !cover.classList.contains("instant");
      timer = setTimeout(nextBatch, first ? Math.max(0, expandAt - performance.now()) : 180);
    }
  }
  SolarPlayback.initCover(() => {
    new IntersectionObserver(([entry]) => {
      visibleRows = Math.ceil(entry.intersectionRatio * 4);
      syncPlayback();
    }, { threshold:[0, .25, .5, .75, 1] }).observe(cover);
    new IntersectionObserver(([entry]) => {
      filmNearby = entry.isIntersecting;
      syncPlayback();
    }, { rootMargin:"0px 0px 80px" }).observe(document.querySelector("#film-player"));
  });
  document.addEventListener("visibilitychange", syncPlayback);

  const clamp = x => Math.max(0, Math.min(1, x));
  const ease = x => 1 - (1 - clamp(x)) ** 3;
  let travel, startX, lift, animated;
  let queued = false;
  function paint() {
    queued = false;
    const progress = travel > 0 ? clamp(-track.getBoundingClientRect().top / travel) : 1;
    const zoom = ease(progress / .25);
    const reveal = ease((progress - .29) / .19);
    const settled = reveal > .985;
    const style = cover.style;
    style.setProperty("--mask-scale", 100 - 99.75 * zoom);
    style.setProperty("--mask-x", startX * (1 - .25 * zoom) + "px");
    style.setProperty("--mask-y", -lift * reveal + "px");
    style.setProperty("--hint", 1 - clamp(progress / .08));
    style.setProperty("--reveal", reveal);
    cover.classList.toggle("is-settled", settled);
    copy.inert = !settled;
  }
  function layout() {
    animated = enhanced.matches && !reduced.matches && CSS.supports("mix-blend-mode", "multiply");
    cover.classList.toggle("instant", !animated || scrollY > 0 || !!location.hash);
    track.classList.toggle("still", !animated);
    travel = animated ? track.offsetHeight - cover.offsetHeight : 0;
    const origin = focus.offsetLeft + focus.offsetWidth * .18;
    startX = mask.offsetWidth / 2 - origin;
    mask.style.transformOrigin = origin + "px 50%";
    lift = (cover.clientHeight - title.offsetHeight) / 2 - copy.offsetTop - title.parentElement.offsetTop;
    paint();
    syncPlayback();
  }
  window.addEventListener("scroll", () => {
    if (!animated || queued) return;
    queued = true;
    requestAnimationFrame(paint);
  }, { passive:true });
  window.addEventListener("resize", layout);
  window.addEventListener("pageshow", paint);
  reduced.addEventListener("change", layout);
  layout();
})();
