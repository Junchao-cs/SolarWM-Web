// Grow each benchmark chart once, the first time it scrolls into view.
(() => {
  const charts = document.querySelectorAll("#results .bars");
  if (!charts.length || !("IntersectionObserver" in window)) return;
  const observer = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      entry.target.classList.add("is-visible");
      observer.unobserve(entry.target);
    }
  }, {threshold:.3});
  for (const chart of charts) {
    chart.querySelectorAll("li").forEach((item, i) => item.style.setProperty("--i", i));
    chart.classList.add("is-armed");
    observer.observe(chart);
  }
})();
