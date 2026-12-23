(() => {
  const figure = document.querySelector(".method-figure");
  const map = figure.querySelector(".method-map");
  const stages = [...map.querySelectorAll(".training-rail li")];
  const lanes = [...map.querySelectorAll(".lane")];
  const videos = lanes.map(lane => lane.querySelector("video"));
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  const narrow = matchMedia("(max-width: 940px)");

  // Fig. 3: query rows and key columns. 0 = masked, 1 = visible, 2 = adapter.
  function mask(lane, keys, queries, rows) {
    const grid = lane.querySelector(".attention");
    grid.style.setProperty("--cols", keys.length + 1);
    function cell(tag, label, type) {
      const el = document.createElement(tag);
      el.textContent = label;
      el.className = type;
      grid.append(el);
    }
    for (const key of ["", ...keys]) cell("span", key, "");
    rows.forEach((row, i) => {
      if (queries[i] === "X₃") cell("div", "", "onset");
      cell("span", queries[i], "");
      for (const value of row) cell("i", "", ["", "read", "condition"][value]);
    });
  }
  const event = ["C", "E", "X₁", "X₂", "X₃", "X₄"];
  mask(lanes[0], event, event, ["100000", "220000", "101000", "101100", "121110", "121111"]);
  mask(lanes[1], ["C", "M", "H", "Xₖ"], ["C", "M", "Xₖ"], ["1000", "2220", "1211"]);

  // Anchor the two independent branches to Stage 1 even when the layout reflows.
  function layout() {
    const bounds = map.getBoundingClientRect();
    function box(el) {
      const b = el.getBoundingClientRect();
      const left = b.left - bounds.left, top = b.top - bounds.top;
      return {left, top, right:left + b.width, bottom:top + b.height,
        x:left + b.width / 2, y:top + b.height / 2};
    }
    const mobile = narrow.matches;
    const [backbone, camera, teacher, dmd, student] = stages.map(box);
    const y = teacher.bottom - (mobile ? 6 : 7);
    const x = teacher.x;
    const rail = mobile
      ? `M${camera.x} ${y}H${dmd.x}Q${bounds.width - 2} ${y} ${bounds.width - 2} ${y+22}V${student.y-16}q0 16 -16 16H${student.right}`
      : `M${backbone.x} ${y}H${student.x}`;
    for (const line of map.querySelectorAll(".rail, .rail-progress")) line.setAttribute("d", rail);
    lanes.forEach((lane, i) => {
      const strip = box(videos[i]);
      const plug = box(lane.querySelector(".plugin"));
      const branch = mobile
        ? `M${x} ${y}v5q0 14 -14 14H${20-i*5}q-12 0 -12 12V${strip.y-7}q0 7 7 7H${strip.left}`
        : `M${x} ${y}l${i ? -3 : 3} 14V${strip.y-16}q0 16 16 16H${strip.left}`;
      const join = mobile
        ? `M${strip.x} ${strip.bottom+30}V${plug.top}M${plug.right} ${plug.y}H${bounds.width-2}`
        : `M${strip.right} ${strip.y}H${plug.left}`;
      map.querySelectorAll(".fork")[i].setAttribute("d", branch);
      map.querySelectorAll(".join")[i].setAttribute("d", join);
    });
  }
  layout();
  new ResizeObserver(layout).observe(map);

  // Trace the shared training run, then follow both adapters around DMD.
  const animations = [];
  function animate(el, keys, delay, duration) {
    const animation = el.animate(keys, {duration, delay, fill:"both", easing:"ease-in-out"});
    animation.pause();
    animations.push(animation);
    return animation;
  }
  function draw(path, delay, duration) {
    return animate(path, {strokeDasharray:["1", "1"], strokeDashoffset:[1, 0]}, delay, duration);
  }
  draw(map.querySelector(".rail-progress"), 0, 2200);
  stages.slice(1).forEach((stage, i) => {
    animate(stage, {opacity:[.48, 1]}, [160, 670, 1250, 1750][i], 460);
  });
  lanes.forEach((lane, i) => {
    draw(map.querySelectorAll(".fork")[i], 1050, 1200);
    // Reveal the illustrated sequence in the same order as its attention mask.
    const video = videos[i];
    animate(video, {opacity:[.3, 1]}, 1650, 700);
    animate(lane.querySelector(".sequence-veil"), {
      clipPath:["inset(0 0 0 32%)", "inset(0 0 0 67%)", "inset(0 0 0 100%)"]
    }, 2900, 3450);
    const timings = i ? [2400, 2700, 3000, 5150] : [2300, 2300, 3250, 4700];
    lane.querySelectorAll(".condition").forEach((cell, n) => {
      animate(cell, {opacity:[.2, 1], transform:["scale(.76)", "scale(1)"]}, timings[n], 470);
    });
    draw(map.querySelectorAll(".join")[i], 6500, 700);
    animate(lane.querySelector(".plugin"), {opacity:[.45, 1], transform:["scale(.95)", "scale(1)"]}, 6900, 550);
  });

  const last = animations.at(-1);
  // Hold the complete diagram before replaying both branches together.
  last.effect.updateTiming({endDelay:2500});
  let visible = false, warmTimer, clipTimer;
  function reset() {
    for (const animation of animations) {
      animation.pause();
      animation.currentTime = 0;
    }
    for (const video of videos) {
      video.pause();
      video.currentTime = 0;
    }
  }
  function sync() {
    clearTimeout(warmTimer);
    clearTimeout(clipTimer);
    const running = visible && !document.hidden && !reduced.matches;
    for (const animation of animations) {
      if (animation.playState === "finished") continue;
      if (reduced.matches) animation.finish();
      else if (running) animation.play();
      else animation.pause();
    }
    if (running) {
      // Skip brief passes through the diagram without moving its 2.25s cue.
      const untilCue = Math.max(0, 2250 - last.currentTime);
      warmTimer = setTimeout(() => {
        for (const video of videos) {
          video.preload = "auto";
          SolarPlayback.prepare(video);
        }
      }, Math.min(250, untilCue));
      clipTimer = setTimeout(() => {
        for (const video of videos) {
          if (!video.ended) video.play().catch(() => { /* The poster illustrates all three views. */ });
        }
      }, untilCue);
    } else {
      videos.forEach(video => SolarPlayback.idle(video));
    }
  }
  last.onfinish = () => {
    if (reduced.matches || last.playState !== "finished") return;
    reset();
    sync();
  };
  new IntersectionObserver(([entry]) => {
    visible = entry.intersectionRatio >= .25;
    sync();
  }, {rootMargin:"-10% 0px", threshold:.25}).observe(map);
  document.addEventListener("visibilitychange", sync);
  reduced.addEventListener("change", () => {
    if (reduced.matches) {
      for (const video of videos) {
        video.preload = "none";
        video.load();
      }
    } else reset();
    sync();
  });
  sync();
})();
