(() => {
  const tiers = document.querySelector(".quality-tiers");
  const inputs = [...tiers.querySelectorAll("input")];
  const sum = entries => entries.reduce((total, item) => total + Number(item.value), 0).toLocaleString("en-US");
  function updateCount() {
    document.querySelector("#clip-total").value = sum(inputs.filter(item => item.checked)) +
      " of " + sum(inputs) + " clips selected";
  }
  tiers.addEventListener("change", updateCount);
  updateCount();
})();

(() => {
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  function watch(element, update) {
    let visible = false;
    const sync = () => update(visible && !document.hidden && !reduced.matches);
    new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= .25;
      sync();
    }, { threshold:.25 }).observe(element);
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", sync);
    sync();
  }

  const strip = document.querySelector(".hour-frames");
  const frames = [...strip.querySelectorAll("button")];
  let current = 0, running = false, timer;

  function select(index) {
    current = index;
    frames.forEach((frame, i) => {
      frame.classList.toggle("current", i === index);
      frame.setAttribute("aria-current", String(i === index));
    });
    schedule();
  }

  // Give a manually selected frame a full turn, then continue from it.
  function schedule() {
    clearTimeout(timer);
    if (running) timer = setTimeout(() => select((current + 1) % frames.length), 3000);
  }
  frames.forEach((frame, i) => frame.addEventListener("click", () => select(i)));
  watch(strip, active => {
    running = active;
    schedule();
  });

  // One clock for all three illustrations, including a hold on the completed sequence.
  const stages = document.querySelector(".training-stages");
  const animations = [];
  function trace(element, from, to, start, end) {
    const effect = element.animate([
      { ...from, offset:0 },
      { ...from, offset:start / 10 },
      { ...to, offset:end / 10 },
      { ...to, offset:.91 },
      { ...from, offset:1 }
    ], { duration:10000, iterations:Infinity });
    effect.pause();
    animations.push(effect);
  }
  const route = stages.querySelector(".camera-trace");
  route.style.strokeDasharray = "1";
  trace(route, {strokeDashoffset:1}, {strokeDashoffset:0}, 0, 2.6);
  stages.querySelectorAll(".pose").forEach((pose, i) => {
    trace(pose, {opacity:.38}, {opacity:1}, .15 + i, .65 + i);
  });
  // Keep each sheet opaque as the stack unfolds so only the front view shows through.
  stages.querySelectorAll(".history").forEach((plane, i) => {
    trace(plane, {color:"#c5c1ba", transform:`translateX(${42 - i * 21}px)`},
      {color:getComputedStyle(plane).color, transform:"translateX(0)"}, 2.5, 3.2 + i * .5);
  });
  stages.querySelectorAll(".sample").forEach((plane, i) => {
    const grain = plane.querySelector(".noise");
    const end = 6.1 + i * .68;
    trace(plane, {translate:`${(1.5 - i) * 25}px ${(1.5 - i) * 11}px`, color:"#c5c1ba"},
      {translate:"0px 0px", color:getComputedStyle(plane).color}, 5.3, end);
    trace(grain, {opacity:.85}, {opacity:Number(grain.getAttribute("opacity") ?? 1)}, end - .85, end);
  });

  watch(stages, active => {
    for (const animation of animations) {
      if (reduced.matches) animation.cancel();
      else if (active) animation.play();
      else animation.pause();
    }
  });
})();
