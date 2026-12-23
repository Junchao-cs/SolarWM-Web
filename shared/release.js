// Keep a short scroll-back window, then let the browser release the media buffer
// and decoder. The HTTP cache and poster are independent of the player.
const SolarPlayback = (() => {
  const idleTimers = new WeakMap();
  const resume = new WeakMap();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const canWarm = () => !reduced.matches && !navigator.connection?.saveData;

  function cancelIdle(video) {
    clearTimeout(idleTimers.get(video));
    idleTimers.delete(video);
  }

  function prepare(video, warm = false) {
    cancelIdle(video);
    if (warm && canWarm() && video.preload === "none") video.preload = "metadata";
    if (video.hasAttribute("src") || !video.dataset.src) return;
    video.src = video.dataset.src;
    const saved = resume.get(video);
    // Setting currentTime before loadedmetadata sets the initial seek position.
    if (saved?.time) video.currentTime = saved.time;
    if (saved?.rate) video.playbackRate = saved.rate;
    resume.delete(video);
  }

  function release(video) {
    cancelIdle(video);
    if (!video.paused || !video.hasAttribute("src") || document.pictureInPictureElement === video ||
        video.webkitDisplayingFullscreen || document.fullscreenElement?.contains(video)) return;
    const restart = video.ended && video.closest(".film-panel");
    resume.set(video, { time:restart ? 0 : video.currentTime, rate:video.playbackRate });
    video.dataset.src = video.getAttribute("src");
    video.preload = "none";
    video.removeAttribute("src");
    video.load();
  }

  function idle(video, immediate = false) {
    if (!video.paused) video.pause();
    // Pausing alone can leave a pending request occupying a connection.
    if (immediate) return release(video);
    if (idleTimers.has(video) || !video.hasAttribute("src")) return;
    if (!video.readyState && video.preload === "none" && video.networkState !== video.NETWORK_LOADING) return;
    idleTimers.set(video, setTimeout(() => release(video), 6000));
  }

  // A new scene must never inherit the previous scene's delayed unload or seek.
  function select(video, src, keepPosition = false) {
    cancelIdle(video);
    if (!keepPosition) resume.delete(video);
    else if (!resume.has(video)) resume.set(video, { time:video.currentTime, rate:video.playbackRate });
    video.dataset.src = src;
    if (video.hasAttribute("src")) {
      video.removeAttribute("src");
      video.load();
    }
  }

  // A fast swipe can cross several sections without stopping. Only defer
  // automatic starts and speculative loads, never the native play controls.
  function afterScroll(state, action, delay) {
    const start = scrollY;
    state.timer = setTimeout(() => {
      if (Math.abs(scrollY - start) > innerHeight * .15) {
        afterScroll(state, action, delay);
      } else action();
    }, delay);
  }

  const watched = new Map();
  function setActive(state, active) {
    if (active === state.active) return;
    state.active = active;
    if (!active) state.video.pause();
    state.onChange(active);
  }
  function sync(state, approaching = false) {
    const { video, onScreen, enough } = state;
    clearTimeout(state.timer);
    const active = enough && !document.hidden;
    if (onScreen && !document.hidden) {
      const restoring = resume.has(video);
      prepare(video);
      // A metadata preload can already have a decoded first frame. Starting
      // it during a swipe would still request the rest of the file.
      if (active && !state.active && video.paused && !reduced.matches &&
          (!video.readyState || video.currentTime === 0)) {
        afterScroll(state, () => {
          if (restoring) prepare(video, true);
          setActive(state, true);
        }, 100);
        return;
      }
      if (!active && canWarm()) afterScroll(state, () => prepare(video, true), 150);
    } else if (approaching && !document.hidden && canWarm()) {
      afterScroll(state, () => {
        prepare(video, true);
        idle(video); // Don't retain a speculative buffer if scrolling stops here.
      }, 150);
    } else {
      idle(video);
    }
    setActive(state, active);
  }
  const nearby = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const state = watched.get(entry.target);
      if (!state.onScreen) sync(state, entry.isIntersecting);
    }
  }, {rootMargin:"200px 0px"});
  const viewport = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const state = watched.get(entry.target);
      const height = Math.min(entry.boundingClientRect.height, innerHeight);
      const show = entry.isIntersecting && height > 0 && entry.intersectionRect.height >= height * state.threshold;
      if (entry.isIntersecting === state.onScreen && show === state.enough) continue;
      state.onScreen = entry.isIntersecting;
      state.enough = show;
      sync(state);
    }
  }, {threshold:Array.from({length:21}, (_, i) => i / 20)});
  document.addEventListener("visibilitychange", () => {
    for (const state of watched.values()) sync(state);
  });
  function watch(video, onChange, threshold = .5) {
    watched.set(video, { video, onChange, threshold, onScreen:false, enough:false, active:false });
    nearby.observe(video);
    viewport.observe(video);
  }

  // An incoming section link can intersect the cover for one frame before
  // the browser scrolls to its target. Don't start a whole wall of videos.
  function initCover(start) {
    const target = document.getElementById(location.hash.slice(1));
    if (target?.closest("#site-shell") && document.readyState !== "complete") {
      window.addEventListener("pageshow", () => requestAnimationFrame(start), { once:true });
    } else start();
  }

  return { prepare, idle, select, watch, initCover };
})();

(() => {
  const videos = document.querySelectorAll("#film, .film-panel video, .examples video, .outro video, .memory-preview video");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  for (const video of videos) {
    let active = false, pausedByUser = false;
    function play() {
      if (active && !pausedByUser && !reduced.matches && !video.ended) {
        video.play().catch(() => { /* Native controls remain available. */ });
      }
    }
    video.addEventListener("pause", () => {
      if (video.controls && active && !video.hidden && !document.hidden && !video.ended && video.readyState) {
        pausedByUser = true;
      }
    });
    video.addEventListener("play", () => { pausedByUser = false; });
    SolarPlayback.watch(video, visible => {
      active = visible;
      if (active) play();
    });
    // A standalone film stays finished until explicitly replayed. The 1.0
    // carousel advances its own selection and starts each finished film anew.
    if (video.id === "film") video.addEventListener("ended", () => { pausedByUser = true; });
    reduced.addEventListener("change", () => {
      if (reduced.matches) video.pause();
      else if (!video.controls) play();
    });
  }

  // Both views share one timeline. Switch labels while the wall is out of shot.
  const gallery = document.querySelector(".memory-preview video");
  const visit = document.querySelector(".memory-visit");
  function labelVisit() {
    const t = gallery.currentTime;
    const label = t >= 4.7 && t < 10.5 ? "Revisit" : "First visit";
    if (visit.textContent !== label) visit.textContent = label;
  }
  gallery.addEventListener("playing", labelVisit);
  gallery.addEventListener("timeupdate", labelVisit);

  const outro = document.querySelector(".outro");

  const nav = document.querySelector(".links");
  const blog = document.querySelector("#blog");
  const links = [...nav.querySelectorAll(":scope > a")];
  const sections = links.map(link => document.querySelector(link.hash));
  let current;
  function highlightSection() {
    const pastArticle = blog.getBoundingClientRect().top < innerHeight * 0.5;
    const line = innerHeight * 0.35;
    const frame = outro.getBoundingClientRect();
    const onFilm = frame.top <= line && frame.bottom > line;
    const index = onFilm || pastArticle ? -1 :
      sections.findLastIndex(section => section.getBoundingClientRect().top <= line);
    nav.classList.toggle("past-article", pastArticle);
    if (index === current) return;
    links[current]?.removeAttribute("aria-current");
    links[index]?.setAttribute("aria-current", "location");
    current = index;
  }
  addEventListener("scroll", highlightSection, {passive:true});
  addEventListener("resize", highlightSection);
  highlightSection();

  const citation = document.querySelector("#citation");
  if (citation) {
    const code = citation.querySelector("code");
    const copy = citation.querySelector(".citation-copy");
    const status = citation.querySelector(".citation-status");
    let reset;
    copy.addEventListener("click", async () => {
      clearTimeout(reset);
      copy.textContent = "Copy";
      status.textContent = "";
      try {
        await navigator.clipboard.writeText(code.textContent);
      } catch {
        // The HTTP preview may not expose the Clipboard API.
        const selection = window.getSelection();
        selection.selectAllChildren(code);
        let copied = false;
        try { copied = document.execCommand("copy"); } catch { /* Keep the text selected. */ }
        if (!copied) {
          status.textContent = "BibTeX selected. Use your device’s Copy command to copy it.";
          return;
        }
        selection.removeAllRanges();
      }
      copy.textContent = "Copied";
      reset = setTimeout(() => { copy.textContent = "Copy"; }, 2000);
    });
  }
})();
