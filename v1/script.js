const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

// Share viewport playback and native controls with the SolarWM Lite film.
const filmPlayer = document.querySelector("#film-player");
if (filmPlayer) {
  const panels = [...filmPlayer.querySelectorAll(".film-panel")];
  const choices = [...filmPlayer.querySelectorAll("[data-film-index]")];
  const strip = filmPlayer.querySelector(".film-selector");
  let selected = 0;
  let autoAdvance = !reduceMotion.matches;

  // A checkout without Git LFS contains tiny pointer files. Check headers
  // only when the film strip approaches, and never swap a running source.
  if (location.protocol !== "file:") {
    const checkFilms = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      checkFilms.disconnect();
      for (const video of filmPlayer.querySelectorAll("video[data-local]")) {
        const { local, bytes } = video.dataset;
        fetch(local, { method:"HEAD", priority:"low" }).then(response => {
          if (response.ok && response.headers.get("Content-Length") === bytes &&
              !video.hasAttribute("src")) video.dataset.src = local;
        }).catch(() => { /* Keep the GitHub stream if headers are unavailable. */ });
      }
    }, { rootMargin:"100px 0px" });
    checkFilms.observe(strip);
  }

  function selectFilm(index, manual = false) {
    if (manual) autoAdvance = false;
    selected = (index + panels.length) % panels.length;
    panels.forEach((panel, i) => {
      panel.hidden = i !== selected;
      choices[i].setAttribute("aria-selected", String(i === selected));
      choices[i].tabIndex = i === selected ? 0 : -1;
    });
    const video = panels[selected].querySelector("video");
    if (video.dataset.poster && !video.poster) video.poster = video.dataset.poster;
    video.loop = !autoAdvance;
    if (video.ended) video.currentTime = 0;
    const choice = choices[selected];
    if (choice.offsetLeft < strip.scrollLeft ||
        choice.offsetLeft + choice.offsetWidth > strip.scrollLeft + strip.clientWidth) {
      strip.scrollTo({left:choice.offsetLeft - (strip.clientWidth - choice.offsetWidth) / 2,
        behavior:reduceMotion.matches ? "auto" : "smooth"});
    }
  }

  choices.forEach((choice, index) => {
    panels[index].querySelector("video").addEventListener("ended", () => {
      if (index === selected && autoAdvance && !reduceMotion.matches) selectFilm(index + 1);
    });
    choice.addEventListener("click", () => selectFilm(index, true));
    choice.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      selectFilm(event.key === "Home" ? 0 : event.key === "End" ? choices.length - 1 :
        index + (event.key === "ArrowRight" ? 1 : -1), true);
      choices[selected].focus({preventScroll:true});
    });
  });
  selectFilm(0);
}

const inDomainGalleryCases = [
  ["10s", "0038-000074_cool_autumn_woodland_reservoir_park_krea_image2_019-gen.mp4"],
  ["60s", "e730eed5dde558b57f44d432f554b11e89f528bb6349deedc86662d4e7d8ff22-gen.mp4"],
  ["10s", "0145-000035_alpine_weather_observatory_gpt_image_003-gen.mp4"],
  ["60s", "0189-000059_warm_subtropical_botanical_river_park_krea_image_007-gen.mp4"],
  ["10s", "27dfe771-3d05-5aa5-8624-8a1a20849157__160f-gen.mp4"],
  ["10s", "0122-000029_mountain_valley_gpt_image_004-gen.mp4"],
  ["60s", "6c7607b93213d683b32d368a38c1f83b755ec2190877bfd23ca4aa0fdf0cd24c-gen.mp4"],
  ["60s", "06abf5660e917df1350c1e98832395ff.mp4"],
  ["10s", "0042-000009_snow_village_krea_image_006-gen.mp4"],
  ["10s", "9583d98205c1_s3_0_10s-gen.mp4"],
  ["10s", "0155-000039_coastal_cliff_complex_gpt_image_004-gen.mp4"],
  ["10s", "0165-000042_mountain_railway_viaduct_gpt_image_003-gen.mp4"],
  ["10s", "0131-000031_tree_cliff_sanctuary_gpt_image_019-gen.mp4"],
  ["10s", "0548-000251_warm_moonlit_fantasy_limestone_bridge_cavern_krea_image2_019-gen.mp4"],
  ["10s", "0573-000265_cool_dawn_geothermal_greenhouse_complex_image2_006-gen.mp4"],
  ["10s", "0613-000287_warm_dusk_fantasy_glacier_observatory_courtyard_image_006-gen.mp4"],
  ["60s", "3e08eca5347e323cf8d073c430bc2bc6-gen.mp4"],
  ["10s", "0719-solar_00227_warm_evening_hillside_solar_research_center_large_brush_krea_image2_003-gen.mp4"],
  ["10s", "0643-000301_cool_overcast_arctic_icebreaker_dry_dock_image_020-gen.mp4"],
  ["60s", "00800200001_0027719_0029519-gen.mp4"],
  ["10s", "0649-000302_warm_morning_subtropical_citrus_packing_house_courtyard_image_020-gen.mp4"],
  ["60s", "14ea3a6bbb483c393c03ab35ac9fc02c.mp4"],
  ["10s", "0790f14b976d94c7-gen.mp4"],
  ["10s", "0851ec5d-313b-5d97-8335-e7d912b8895a__160f-gen.mp4"],
  ["60s", "1st_data_train_data-113_w02-gen.mp4"],
  ["10s", "008199dc-221a-5013-8774-8fa535c63c0a-gen.mp4"],
  ["60s", "00500100001_0051450_0053250-gen.mp4"],
  ["60s", "5542d1ac9edf8a875d6bbc7f0adf0b34.mp4"],
  ["10s", "155a0f729ec1_s6_0_10s-gen.mp4"],
  ["10s", "3a5867a7-2ba7-565a-969d-daa5352b9306-gen.mp4"],
  ["10s", "4d51fe06f931b1a571985a89feaeed50666501936c2cbdee7df0aa29bf5aa77e__160f_clip10-gen.mp4"],
  ["60s", "00500200001_0040650_0042450-gen.mp4"],
  ["10s", "997b7d4e-3876-53a4-b0bb-f5adba1c57d5-gen.mp4"],
  ["10s", "0115-000027_grand_library_gpt_image_005-gen.mp4"],
  ["10s", "0212-000096_cool_high_altitude_salt_lake_causeway_krea_image_004-gen.mp4"],
  ["10s", "0215-000198_cool_dawn_glacial_moraine_reservoir_boardwalk_krea_image_020-gen.mp4"],
  ["60s", "0196-000062_cool_foggy_fjord_road_krea_image_010-gen.mp4"],
  ["60s", "953425a8519179b00dade7f49dece446.mp4"],
  ["10s", "0278-000152_cool_twilight_stylized_mountain_lake_stone_pavilion_krea_image2_020-gen.mp4"],
  ["10s", "0288-000156_cool_night_desert_satellite_observatory_courtyard_krea_image2_004-gen.mp4"],
  ["10s", "0321-000166_warm_morning_tropical_limestone_waterfall_basin_krea_image2_006-gen.mp4"],
  ["60s", "0379-000188_cool_misty_alpine_granite_tarn_observation_shelter_krea_image_007-gen.mp4"],
  ["60s", "111-00500100001_0044250_0046050-gen.mp4"],
  ["10s", "0505-000232_cool_twilight_fantasy_basalt_fortress_chasm_courtyard_3d_krea_image2_006-gen.mp4"],
  ["60s", "0204-000086_cool_limestone_cloister_hall_krea_image_007-gen.mp4"],
  ["60s", "0205-000087_warm_fantasy_cliffside_citadel_courtyard_krea_image_010-gen.mp4"],
  ["60s", "0332-human_000269_warm_late_afternoon_jiangnan_lavender_hanfu_canal_corridor_image2_005-gen.mp4"],
  ["60s", "06b6f61f47c3f65e068cb91409ad6c08e5f33df3627dd7f6cc0a60fe4c8144d7-gen.mp4"],
  ["60s", "b780786d4f48e6e58afe1354e201dad6.mp4"],
  ["60s", "387174ad6e87daac4a5948dad2326673343d22e4dd29c8d63423047a47709b0b-gen.mp4"],
  ["60s", "0044-000009_snow_village_krea_image_010-gen.mp4"],
];

// Keep original indices for matching posters. Omit the forest bridge from the gallery.
const forestBridge5B = 26;
const featured5B = new Map([
  [0, "Autumn reservoir"], [2, "Alpine observatory"],
  [12, "Cliffside sanctuary"], [13, "Moonlit cavern"],
  [3, "Botanical river park"], [15, "Glacier observatory"],
]);

const modelDemoManifest = window.SOLARWM_MODEL_DEMOS || {};
// Scene indices refer to the original file lists and their matching preview images.
const modelGalleryConfigs = {
  "wan-5b": {
    id: "wan-5b",
    folder: "Wan2.2-5B-AR",
    label: "SolarWM-Wan-5B",
    aspectRatio: "864 / 480",
    files: inDomainGalleryCases,
    scenes: [
      ...featured5B,
      ...inDomainGalleryCases.flatMap((_, index) =>
        featured5B.has(index) || index === forestBridge5B ? [] : [[index, `World ${String(index + 1).padStart(2, "0")}`]]
      ),
    ],
  },
  "wan-14b": {
    id: "wan-14b",
    folder: "Wan2.2-14B-bid",
    label: "SolarWM-Wan-14B",
    aspectRatio: "832 / 480",
    files: modelDemoManifest["wan-14b"] || [],
    scenes: [
      [6, "Hillside terraces"], [17, "Karst canyon boardwalk"],
      [9, "Desert aqueduct"], [12, "Stilt houses at sunset"],
      [13, "Island lighthouse"], [20, "Riverside mill"],
      [0, "Mountain pass"], [3, "Sunlit courtyard"],
    ],
  },
  "ltx-2.5": {
    id: "ltx-2.5",
    folder: "LTX-2.5-bid",
    label: "SolarWM-LTX-2.5",
    aspectRatio: "768 / 512",
    files: modelDemoManifest["ltx-2.5"] || [],
    scenes: [
      [29, "Sandstone arches"], [6, "Fjord road"],
      [21, "Opera house"], [9, "Snow village"],
      [14, "Corner café"], [32, "Twilight citadel"],
      [35, "Lakeside lookout"], [37, "Solar campus"],
    ],
  },
  "minimax-h3": {
    id: "minimax-h3",
    folder: "H3-bid",
    label: "SolarWM-Minimax-H3",
    aspectRatio: "1344 / 768",
    files: modelDemoManifest["minimax-h3"] || [],
    scenes: [
      [34, "Sunset railway"], [7, "Braided river valley"],
      [12, "Art gallery"], [45, "Sandstone oasis"],
      [21, "Canal bridge"], [30, "Coastal saltworks at sunset"],
      [36, "Glass domes at dusk"], [44, "Tidal power station"],
    ],
  },
};

function galleryItems(config) {
  return config.scenes.map(([index, title]) => {
    const file = config.files[index];
    const [group, filename] = Array.isArray(file) ? file : [null, file];
    const detail = group ? (group === "60s" ? "60-second rollout" : "10-second rollout") : "Bidirectional generation";
    return {
      title, detail,
      long: group === "60s",
      label: `${config.label}, ${title}, ${detail}`,
      poster: `assets/videos/demo-previews/${config.id}-${index}.jpg`,
      aspectRatio: config.aspectRatio,
      src: `assets/${config.folder}/${group ? group + "/" : ""}${encodeURIComponent(filename)}`,
    };
  });
}

// One selected video is loaded; all other scenes are lightweight first-frame stills.
const demoBrowser = document.querySelector("#demo-browser");
if (demoBrowser) {
  const video = document.querySelector("#demo-active-video");
  const frame = document.querySelector("#demo-output-frame");
  const strip = document.querySelector("#demo-thumbnail-strip");
  const panel = document.querySelector("#demo-scene-panel");
  const controls = frame.querySelector(".demo-playback-controls");
  const playButton = document.querySelector("#demo-play-toggle");
  const seek = document.querySelector("#demo-seek");
  const time = document.querySelector("#demo-time");
  const status = document.querySelector("#demo-playback-status");
  const modelOptions = [...document.querySelectorAll("[data-demo-model]")];
  let items = [];
  let buttons = [];
  let selectedIndex = -1;
  let currentModel = "";
  let inView = false;
  let autoAdvance = !reduceMotion.matches;
  let wantsPlayback = !reduceMotion.matches;
  let selectionVersion = 0;

  const scrollHint = demoBrowser.querySelector(".scene-scroll");
  // Browser lazy loading can fetch every thumbnail in a nested scrolling list.
  // Observe the list in the page first, then load its visible rows plus one.
  let stripNearby = false;
  const rows = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      if (!stripNearby || !isIntersecting || !strip.contains(target)) continue;
      const image = target.querySelector("img");
      image.src = image.dataset.src;
      rows.unobserve(target);
    }
  }, { root:strip, rootMargin:"80px 0px" });
  function observeRows() {
    rows.disconnect();
    if (!stripNearby) return;
    video.poster = items[selectedIndex].poster;
    for (const button of buttons) {
      if (!button.querySelector("img").hasAttribute("src")) rows.observe(button);
    }
  }
  new IntersectionObserver(([entry]) => {
    stripNearby = entry.isIntersecting;
    observeRows();
  }, { rootMargin:"220px 0px" }).observe(strip);

  function updateScrollHint() {
    scrollHint.disabled = strip.scrollTop + strip.clientHeight >= strip.scrollHeight - 1;
  }
  scrollHint.addEventListener("click", () => {
    const row = buttons[2].offsetTop - buttons[0].offsetTop;
    const page = Math.max(1, Math.floor(strip.clientHeight / row)) * row;
    strip.scrollBy({ top:page, behavior:reduceMotion.matches ? "instant" : "smooth" });
  });
  strip.addEventListener("scroll", updateScrollHint, { passive:true });
  new ResizeObserver(updateScrollHint).observe(strip);

  const formatTime = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
  function setStatus(message = "") {
    status.textContent = message;
    status.hidden = !message;
  }
  function updatePlaybackControls() {
    frame.classList.toggle("is-paused", video.paused);
    playButton.textContent = video.paused ? "▶" : "Ⅱ";
    playButton.setAttribute("aria-label", video.paused ? "Play video" : "Pause video");
  }
  function updateSequence() {
    video.loop = !autoAdvance;
  }
  function playIfVisible() {
    if (!inView || document.hidden || !wantsPlayback) return;
    SolarPlayback.prepare(video);
    if (video.error) video.load();
    const version = selectionVersion;
    video.play().catch((error) => {
      if (version !== selectionVersion || error.name === "AbortError") return;
      updatePlaybackControls();
      if (error.name === "NotAllowedError") setStatus("Press play to start this scene.");
    });
  }
  function selectScene(index, { manual = false, focus = false } = {}) {
    if (!items.length) return;
    if (manual) {
      autoAdvance = false;
      wantsPlayback = !reduceMotion.matches;
      updateSequence();
    }
    const nextIndex = (index + items.length) % items.length;
    if (nextIndex !== selectedIndex) {
      selectionVersion += 1;
      video.pause();
      selectedIndex = nextIndex;
      const item = items[selectedIndex];
      if (stripNearby || inView) video.poster = item.poster;
      SolarPlayback.select(video, item.src);
      video.setAttribute("aria-label", item.label);
      demoBrowser.style.setProperty("--demo-aspect", item.aspectRatio || "16 / 9");
      seek.value = "0";
      seek.disabled = true;
      time.textContent = "0:00";
      setStatus();
    }
    buttons.forEach((button, i) => {
      const selected = i === selectedIndex;
      button.setAttribute("aria-selected", String(selected));
      button.tabIndex = selected ? 0 : -1;
    });
    // Follow playback and keyboard selection without scrolling the whole page.
    if (strip.scrollHeight > strip.clientHeight) {
      const choice = buttons[selectedIndex].getBoundingClientRect();
      const rail = strip.getBoundingClientRect();
      if (choice.top < rail.top) strip.scrollTop += Math.floor(choice.top - rail.top);
      else if (choice.bottom > rail.bottom) strip.scrollTop += Math.ceil(choice.bottom - rail.bottom);
    }
    panel.setAttribute("aria-labelledby", buttons[selectedIndex].id);
    if (focus) buttons[selectedIndex].focus({ preventScroll: true });
    updatePlaybackControls();
    playIfVisible();
  }
  function selectModel(model) {
    if (model === currentModel) return;
    currentModel = model;
    modelOptions.forEach((option) => {
      const active = option.dataset.demoModel === model;
      option.classList.toggle("is-active", active);
      option.setAttribute("aria-pressed", String(active));
    });
    const config = modelGalleryConfigs[model];
    items = galleryItems(config);
    selectedIndex = -1;
    autoAdvance = !reduceMotion.matches;
    wantsPlayback = !reduceMotion.matches;
    updateSequence();
    const fragment = document.createDocumentFragment();
    buttons = items.map((item, index) => {
      const button = document.createElement("button");
      const image = document.createElement("img");
      button.className = "demo-choice";
      if (item.long) button.dataset.duration = "1:00";
      button.type = "button";
      button.id = `demo-thumb-${model}-${index}`;
      button.setAttribute("role", "tab");
      button.setAttribute("aria-controls", "demo-scene-panel");
      button.setAttribute("aria-label", `${item.title}, ${item.detail}, scene ${index + 1} of ${items.length}`);
      button.title = item.title;
      image.dataset.src = item.poster;
      image.alt = "";
      image.width = 128;
      image.height = 72;
      image.decoding = "async";
      image.fetchPriority = "low";
      image.draggable = false;
      button.append(image);
      button.addEventListener("click", () => selectScene(index, { manual: true }));
      button.addEventListener("keydown", (event) => {
        const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -2, ArrowDown: 2 };
        if (!(event.key in step) && event.key !== "Home" && event.key !== "End") return;
        event.preventDefault();
        const next = event.key === "Home" ? 0 : event.key === "End" ? items.length - 1 : index + step[event.key];
        selectScene(next, { manual: true, focus: true });
      });
      fragment.append(button);
      return button;
    });
    strip.classList.toggle("is-scrollable", items.length > 8);
    strip.replaceChildren(fragment);
    strip.scrollTop = 0;
    scrollHint.hidden = !strip.classList.contains("is-scrollable");
    updateScrollHint();
    selectScene(0);
    observeRows();
  }

  modelOptions.forEach((option) => option.addEventListener("click", () => selectModel(option.dataset.demoModel)));
  playButton.addEventListener("click", () => {
    if (video.paused) {
      wantsPlayback = true;
      setStatus();
      playIfVisible();
    } else {
      wantsPlayback = false;
      video.pause();
    }
  });
  video.addEventListener("click", () => playButton.click());
  frame.addEventListener("keydown", (event) => {
    if (event.code === "Space" && event.target === frame) {
      event.preventDefault();
      playButton.click();
    }
  });
  seek.addEventListener("input", () => {
    if (Number.isFinite(video.duration) && video.duration > 0) {
      video.currentTime = Number(seek.value) / 1000 * video.duration;
    }
  });
  video.addEventListener("timeupdate", () => {
    if (!Number.isFinite(video.duration) || video.duration <= 0) return;
    seek.value = String(Math.round(video.currentTime / video.duration * 1000));
    time.textContent = `${formatTime(video.currentTime)} / ${formatTime(video.duration)}`;
    seek.setAttribute("aria-valuetext", `${formatTime(video.currentTime)} of ${formatTime(video.duration)}`);
  });
  video.addEventListener("loadedmetadata", () => { seek.disabled = !Number.isFinite(video.duration); });
  video.addEventListener("play", updatePlaybackControls);
  video.addEventListener("pause", updatePlaybackControls);
  video.addEventListener("playing", () => setStatus());
  video.addEventListener("error", () => setStatus("This clip could not load. Choose another scene or press play to retry."));
  video.addEventListener("ended", () => {
    if (autoAdvance && inView && wantsPlayback && !document.hidden) selectScene(selectedIndex + 1);
  });
  document.querySelector("#demo-fullscreen").addEventListener("click", async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (frame.requestFullscreen) await frame.requestFullscreen();
      else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
    } catch { setStatus("Full-screen viewing is unavailable in this browser."); }
  });
  SolarPlayback.watch(video, visible => {
    inView = visible;
    if (inView) playIfVisible();
  }, 0);
  reduceMotion.addEventListener?.("change", (event) => {
    if (event.matches) {
      wantsPlayback = false;
      autoAdvance = false;
      video.pause();
      updateSequence();
    }
  });
  video.controls = false;
  video.muted = true;
  video.defaultMuted = true;
  controls.hidden = false;
  frame.tabIndex = 0;
  selectModel("wan-5b");
}
