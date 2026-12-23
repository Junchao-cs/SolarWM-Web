(() => {
  // Keep the performance chart readable on phones without loading both videos.
  const live = document.querySelector("#realtime video");
  const narrow = matchMedia("(max-width:640px) and (orientation:portrait)");
  const landscape = { src:live.src, poster:live.poster };
  function fitRecording() {
    if (document.fullscreenElement || live.webkitDisplayingFullscreen) return;
    if (live.classList.contains("portrait") === narrow.matches) return;
    const attached = live.hasAttribute("src");
    const playing = !live.paused;
    live.classList.toggle("portrait", narrow.matches);
    live.poster = narrow.matches ? live.dataset.portraitPoster : landscape.poster;
    SolarPlayback.select(live, narrow.matches ? live.dataset.portraitSrc : landscape.src, true);
    if (attached) SolarPlayback.prepare(live);
    if (playing) live.play().catch(() => {});
  }
  fitRecording();
  narrow.addEventListener("change", fitRecording);
  document.addEventListener("fullscreenchange", fitRecording);
  live.addEventListener("webkitendfullscreen", fitRecording);

  // Each gallery swaps its player, caption and (for revisits) the comparison frames.
  document.querySelectorAll("[data-gallery]").forEach(gallery => {
    const base = gallery.dataset.gallery;
    const video = gallery.querySelector("video");
    const caption = gallery.querySelector(".caption[aria-live]");
    const stage = gallery.querySelector(".compare-stage");
    const updateComparison = stage && setupComparison(gallery, video, stage);
    const choices = gallery.querySelectorAll("[data-clip]");
    choices.forEach(button => button.addEventListener("click", () => {
      const clip = base + button.dataset.clip;
      const name = button.querySelector("img").alt;
      for (const choice of choices) choice.setAttribute("aria-pressed", String(button === choice));
      video.poster = clip + ".jpg";
      SolarPlayback.select(video, clip + ".mp4");
      if (!video.hidden) SolarPlayback.prepare(video);
      video.setAttribute("aria-label", name);
      caption.textContent = button.dataset.caption;
      if (updateComparison) updateComparison(clip);
      if (!video.hidden) video.play().catch(() => {});
    }));
  });

  function setupComparison(gallery, video, stage) {
    const [watch, compare] = gallery.querySelectorAll(".place-mode button");
    const range = stage.querySelector("input");
    const flicker = gallery.querySelector(".compare-flicker");
    let resume = false;
    function switchView(comparing) {
      if (video.hidden === comparing) return;
      if (comparing) {
        resume = !video.paused;
        video.pause();
      } else {
        stop();
      }
      video.hidden = comparing;
      stage.hidden = flicker.hidden = !comparing;
      watch.setAttribute("aria-pressed", String(!comparing));
      compare.setAttribute("aria-pressed", String(comparing));
      if (!comparing) {
        SolarPlayback.prepare(video);
        if (resume) video.play().catch(() => {});
      }
    }
    watch.addEventListener("click", () => switchView(false));
    compare.addEventListener("click", () => switchView(true));

    // Mouse hover, touch drag and keyboard all move the same divider.
    let timer = 0;
    const set = value => {
      const pos = Math.min(100, Math.max(0, value));
      stage.style.setProperty("--pos", pos + "%");
      range.value = String(Math.round(pos));
      stage.dataset.show = pos >= 100 ? "first" : pos <= 0 ? "revisit" : "both";
    };
    const stop = () => {
      if (!timer) return;
      clearInterval(timer);
      timer = 0;
      stage.classList.remove("is-flicker");
      flicker.setAttribute("aria-pressed", "false");
      set(50);
    };
    const fromPointer = event => {
      const rect = stage.getBoundingClientRect();
      set((event.clientX - rect.left) / rect.width * 100);
    };
    stage.addEventListener("pointerdown", event => {
      stop();
      stage.setPointerCapture(event.pointerId);
      fromPointer(event);
    });
    stage.addEventListener("pointermove", event => {
      if (event.pointerType === "mouse" ? !timer : stage.hasPointerCapture(event.pointerId)) fromPointer(event);
    });
    range.addEventListener("input", () => {
      const pos = Number(range.value);
      stop();
      set(pos);
    });
    flicker.addEventListener("click", () => {
      if (timer) return stop();
      flicker.setAttribute("aria-pressed", "true");
      stage.classList.add("is-flicker");
      let first = true;
      set(100);
      timer = setInterval(() => { first = !first; set(first ? 100 : 0); }, 650);
    });

    return clip => {
      stop();
      set(50);
      stage.querySelector(".compare-first").src = clip + "-first.jpg";
      stage.querySelector(".compare-revisit").src = clip + "-revisit.jpg";
      if (video.hidden) resume = true;
    };
  }
})();
