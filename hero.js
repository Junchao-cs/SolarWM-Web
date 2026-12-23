/* SolarWM Lite launch hero: a glass sun on the horizon.

   The Solar mark is a sun resting on a horizon above water. Here the sun is a
   glass sphere that holds a generated world, and the dark water below reflects it.

   - Load: the horizon line draws out, the glass sun rises from the water and the
     launch title fades in.
   - Pointer: the glint follows the pointer and the water ripples. The footage
     stays anchored in the lens so pointer motion never fights the camera.
   - Click the sun or press ← / →: the next world rises inside
     the sphere like a sunrise. Worlds also change on their own.
   - Scroll: the water sinks away and the sphere opens into the full world.

   WebGL2 only. On file:// the clips come from a bundled script as Blob URLs,
   because browsers block WebGL from reading local video files. Without WebGL
   (or with reduced motion) a plain video plays instead. */
(() => {
  const track = document.getElementById("hero-scroll");
  const stage = document.getElementById("cover");
  const canvas = document.getElementById("hero-canvas");
  if (!track || !stage || !canvas) return;

  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const finePointer = window.matchMedia("(pointer: fine)");
  const sceneData = [...stage.querySelectorAll("[data-hero-scene]")];
  const cursorTag = stage.querySelector(".hero-cursor");
  const launch = stage.querySelector(".hero-launch");
  const reveal = stage.querySelector(".hero-reveal");
  const SCENES = sceneData.map((el) => ({ src: el.dataset.src, poster: el.dataset.poster, title: el.dataset.title }));
  if (!SCENES.length) return;

  const POSTER_HOLD_MS = 7000;
  const RISE_MS = 1600;
  const clamp01 = (n) => (n < 0 ? 0 : n > 1 ? 1 : n);
  const lerp = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - ((-2 * t + 2) ** 3) / 2);
  const easeOut = (t) => 1 - (1 - t) ** 3;
  const span = (t, a, b) => clamp01((t - a) / (b - a));

  // A version change continues the selected world without a second sunrise.
  const resume = stage.hasAttribute("data-resume-scene");
  let current = resume ? Number(stage.dataset.resumeScene) : 0;
  // The current world's name is shown in the pointer tag over the sun.
  function setCaption(i) {
    stage.dataset.scene = i;
    const name = stage.querySelector(".hero-cursor-name");
    if (name) name.textContent = SCENES[i].title;
  }
  function heroProgress() {
    const travel = track.offsetHeight - stage.offsetHeight;
    return travel <= 0 ? 1 : clamp01(-track.getBoundingClientRect().top / travel);
  }
  function paintCopy(p, intro) {
    const st = stage.style;
    st.setProperty("--intro", intro.toFixed(3));
    st.setProperty("--lift", (1 - smooth(0.0, 0.34, p)).toFixed(3));
    // Let the world fill the screen before the title settles, then hold it.
    st.setProperty("--reveal", smooth(0.62, 0.80, p).toFixed(3));
    launch.toggleAttribute("inert", p >= 0.34);
    reveal.toggleAttribute("inert", p < 0.72);
  }

  function goStatic() {
    if (root.classList.contains("hero-static")) return;
    root.classList.add("hero-static");
    root.classList.remove("hero-live");
    const video = document.getElementById("hero-fallback");
    paintCopy(0, 1);
    stage.classList.add("is-ready");
    let active = false;
    const show = (i) => {
      current = i; setCaption(i);
      if (!video) return;
      video.poster = SCENES[i].poster;
      SolarPlayback.select(video, SCENES[i].src);
      if (active) {
        SolarPlayback.prepare(video);
        video.play().catch(() => {});
      }
    };
    video?.addEventListener("ended", () => show((current + 1) % SCENES.length));
    show(current);
    if (video && !reduceMotion.matches) SolarPlayback.initCover(() => {
      SolarPlayback.watch(video, visible => {
        active = visible;
        if (active) video.play().catch(() => {});
      }, 0);
    });
  }

  setCaption(current);
  if (reduceMotion.matches) { goStatic(); return; }
  const gl = canvas.getContext("webgl2", { alpha: false, antialias: false, depth: false, premultipliedAlpha: false });
  if (!gl) { goStatic(); return; }

  /* ---------- Shaders ---------- */
  const VERT = `#version 300 es
  in vec2 aPos;
  void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

  const FRAG = `#version 300 es
  precision highp float;
  uniform vec2 uRes;          // canvas px
  uniform float uTime;
  uniform float uDpr;
  uniform sampler2D uA;
  uniform sampler2D uB;
  uniform vec2 uAsp;          // media aspect A, B
  uniform float uMix;         // sunrise transition A -> B
  uniform vec3 uOrb;          // centre xy (px, y down), radius px
  uniform float uOpen;        // 0 = sphere, 1 = full world
  uniform float uHorizon;     // horizon y px (y down)
  uniform float uFrame;       // world frame height / viewport height inside the sphere
  uniform vec2 uLight;        // light direction in sphere space (-1..1)
  uniform vec4 uRipples[6];   // xy px, birth time, strength
  uniform float uIntro;       // horizon / water fade-in
  out vec4 outColor;

  const float PI = 3.14159265;

  vec2 mirrorUv(vec2 uv) { vec2 t = mod(uv, 2.0); return mix(t, 2.0 - t, step(1.0, t)); }
  vec3 tex(int i, vec2 uv) {
    uv = clamp(mirrorUv(uv), 0.001, 0.999);
    return i == 0 ? textureLod(uA, uv, 0.0).rgb : textureLod(uB, uv, 0.0).rgb;
  }
  // v: world coords, 0..1 over a frame of height uFrame*H centred in the frame box
  vec3 worldTex(int i, vec2 v) {
    float ar = i == 0 ? uAsp.x : uAsp.y;
    float frameAr = uRes.x / uRes.y;           // the frame box matches the viewport aspect
    vec2 s = frameAr > ar ? vec2(1.0, ar / frameAr) : vec2(frameAr / ar, 1.0);
    return tex(i, (v - 0.5) * s + 0.5);
  }
  // Sunrise transition: the next world rises from the bottom of the frame.
  vec3 world(vec2 v, out float band) {
    band = 0.0;
    if (uMix <= 0.0005) return worldTex(0, v);
    float wave = 0.018 * sin(v.x * 9.0 + uTime * 2.2) + 0.008 * sin(v.x * 23.0 - uTime * 3.1);
    float edge = mix(1.12, -0.12, uMix) + wave;
    float d = v.y - edge;
    float w = smoothstep(-0.02, 0.02, d);
    float act = sin(clamp(uMix, 0.0, 1.0) * PI);
    band = exp(-d * d * 900.0) * act;
    vec2 lift = vec2(0.0, -band * 0.02);
    vec3 a = w < 0.999 ? worldTex(0, v - lift) : vec3(0.0);
    vec3 b = w > 0.001 ? worldTex(1, v + lift) : vec3(0.0);
    return mix(a, b, w);
  }
  vec3 worldPlain(vec2 v) { float b; return world(v, b); }

  // Maps a point inside the sphere frame (px, relative to centre) to world uv.
  vec2 frameUv(vec2 rel) {
    return 0.5 + rel / (uFrame * uRes);
  }

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
  }

  // The glass sphere: refraction, dispersion, absorption, fresnel and highlights.
  vec3 glassSun(vec2 p, out float mask) {
    vec2 c = uOrb.xy; float R = uOrb.z;
    vec2 rel = p - c;
    float dist = length(rel);
    float aa = 1.2 * uDpr;
    mask = 1.0 - smoothstep(R - aa, R + aa, dist);
    if (mask <= 0.0) return vec3(0.0);
    float lens = 1.0 - uOpen;                 // optical strength fades as it opens
    vec2 q = rel / R;
    float r = min(length(q), 0.9999);
    float zz = sqrt(1.0 - r * r);
    vec2 nrm = r > 0.0001 ? q / r : vec2(0.0);

    // Ball-lens style mapping: magnified centre, compressed and inverted toward the rim.
    float k = mix(1.0, 0.62 + 0.38 * zz, lens);
    float rim = smoothstep(0.80, 1.0, r) * lens;
    vec2 bend = rel * k - nrm * R * rim * 0.42;
    float chroma = (0.010 + 0.05 * rim) * lens;
    float bandG;
    vec2 uvG = frameUv(bend);
    vec3 col;
    col.g = world(uvG, bandG).g;
    col.r = worldPlain(frameUv(bend * (1.0 + chroma))).r;
    col.b = worldPlain(frameUv(bend * (1.0 - chroma))).b;

    // Rising edge of the next world glows like first light.
    col += bandG * vec3(1.0, 0.80, 0.52) * 0.55;

    // Absorption: thicker glass at the centre is a touch warmer, the edge cooler.
    col *= mix(vec3(1.0), vec3(1.02, 0.99, 0.95), zz * lens);
    col *= mix(1.0, 0.70 + 0.30 * zz, lens);

    // Fresnel reflection of the dark sky and warm horizon.
    float fres = pow(1.0 - zz, 4.0) * lens;
    vec3 env = mix(vec3(0.10, 0.11, 0.14), vec3(1.0, 0.86, 0.66), smoothstep(0.1, 0.95, q.y));
    col = mix(col, env, fres * 0.55);

    // Thin bright rim, brighter toward the light.
    vec3 L = normalize(vec3(uLight, 0.75));
    vec3 N = vec3(q, zz);
    float rimLine = exp(-pow((r - 0.988) / 0.012, 2.0));
    col += rimLine * (0.20 + 0.65 * max(0.0, dot(nrm, uLight))) * lens * vec3(1.0, 0.95, 0.88);
    // Inner caustic arc on the side away from the light.
    float caustic = exp(-pow((r - 0.90) / 0.05, 2.0)) * max(0.0, dot(nrm, -uLight));
    col += caustic * 0.20 * lens * vec3(1.0, 0.82, 0.55);

    // Soft key highlight and a sharp window highlight.
    float highlight = 0.70 * lens;
    vec3 H = normalize(L + vec3(0.0, 0.0, 1.0));
    float spec = pow(max(dot(N, H), 0.0), 60.0);
    col += spec * 0.55 * highlight;
    vec2 hp = q - uLight * 0.52;
    float window = smoothstep(0.24, 0.0, length(hp * vec2(1.0, 2.2) - vec2(0.0, 0.0)));
    col += window * 0.14 * highlight;

    // The Solar glint: a small four-point star where light enters the glass.
    vec2 gp = (q - uLight * 0.62) * R;
    float gr = length(gp) / (uDpr * 1.0);
    float star = exp(-gr * 0.10) * 0.9;
    vec2 ga = abs(gp) / uDpr;
    float rays = exp(-ga.y * 0.9) * exp(-ga.x * 0.018) + exp(-ga.x * 0.9) * exp(-ga.y * 0.018);
    vec2 gd = abs(vec2(gp.x + gp.y, gp.x - gp.y) * 0.7071) / uDpr;
    rays += 0.45 * (exp(-gd.y * 1.2) * exp(-gd.x * 0.035) + exp(-gd.x * 1.2) * exp(-gd.y * 0.035));
    col += (star + rays * 0.65) * highlight * vec3(1.0, 0.94, 0.80) * (0.85 + 0.15 * sin(uTime * 1.7));
    return col;
  }

  // ---------- Sky: dark dawn, warm only near the horizon and around the sun ----------
  vec3 skyColor(vec2 p) {
    float hy = uHorizon;
    float up = clamp((hy - p.y) / uRes.y, 0.0, 1.0);          // 0 at horizon, ~1 at top
    vec3 col = mix(vec3(0.085, 0.066, 0.058), vec3(0.016, 0.018, 0.026), smoothstep(0.0, 0.55, up));
    float dx = (p.x - uOrb.x) / (uOrb.z * 4.0);
    col += vec3(1.0, 0.62, 0.32) * exp(-dx * dx) * exp(-up * 7.0) * 0.20 * uIntro * (1.0 - uOpen);
    float od = length(p - uOrb.xy);
    col += vec3(1.0, 0.80, 0.56) * exp(-max(od - uOrb.z, 0.0) / (uOrb.z * 0.30)) * 0.09 * (1.0 - uOpen);
    return col;
  }
  // Everything above the water line (sky + sun), as seen at point p.
  vec3 sceneAbove(vec2 p) {
    float mask;
    vec3 sun = glassSun(p, mask);
    // the part of the sphere below the waterline is hidden
    mask *= 1.0 - smoothstep(uHorizon - 0.5 * uDpr, uHorizon + 0.5 * uDpr, p.y);
    return mix(skyColor(p), sun, mask);
  }

  // ---------- Water: a perspective plane with filtered waves ----------
  // Camera: pinhole at height EYE above a flat sea, looking at the horizon.
  // A pixel y px below the horizon sees the water at distance d = EYE * f / y.
  // Reflection: a facet tilted by slope s (dh/dx, dh/dz) turns the reflected ray by
  //   ~2 s.z in elevation  -> 2 f s.z px vertically on screen,
  //   ~2 s.x tan(beta)     -> 2 y s.x px horizontally.
  // Waves smaller than a pixel's footprint cannot be resolved; their slope variance is
  // carried statistically, which blurs the reflection (mostly vertically, because the
  // footprint is far longer in depth than across) and spreads the light into a glitter path.
  const float EYE = 1.0;
  const int NW = 11;
  const vec4 WAVES[NW] = vec4[NW](
    // direction xz, wavenumber k (rad / unit), amplitude (units); slope A*k ~ 0.04 each
    vec4( 0.96,  0.28,  1.3, 0.032),
    vec4(-0.55,  0.83,  2.1, 0.020),
    vec4( 0.18,  0.98,  3.2, 0.0125),
    vec4( 0.81, -0.59,  4.9, 0.0080),
    vec4(-0.26, -0.97,  7.4, 0.0053),
    vec4( 0.60,  0.80, 11.0, 0.0035),
    vec4(-0.91,  0.41, 16.0, 0.0024),
    vec4( 0.34, -0.94, 24.0, 0.0016),
    vec4(-0.72, -0.69, 35.0, 0.0011),
    vec4( 0.99, -0.12, 52.0, 0.00074),
    vec4(-0.08,  1.00, 77.0, 0.00050)
  );
  const float MICRO = 0.03;   // always-unresolved capillary slope (std)

  struct Sea { vec2 slope; vec2 var; };

  void addWave(inout Sea sea, vec2 d, float k, float slopeAmp, float phase, vec2 foot) {
    // footprint of one pixel along this wave's direction, in world units
    float fp = length(d * foot);
    float keep = exp(-0.5 * pow(k * fp, 2.0));
    sea.slope += d * slopeAmp * cos(phase) * keep;
    sea.var += d * d * slopeAmp * slopeAmp * 0.5 * (1.0 - keep * keep);
  }

  Sea seaAt(vec2 w, vec2 foot, float t) {
    Sea sea;
    sea.slope = vec2(0.0);
    sea.var = vec2(MICRO * MICRO);
    for (int i = 0; i < NW; i++) {
      vec2 d = normalize(WAVES[i].xy);
      float k = WAVES[i].z;
      float omega = sqrt(9.8 * k * (1.0 + pow(k / 370.0, 2.0)));   // gravity-capillary dispersion
      float ph = dot(d, w) * k - omega * t * 0.55 + float(i) * 2.17;
      addWave(sea, d, k, WAVES[i].w * k, ph, foot);
    }
    // pointer ripples: ring wave trains spreading over the plane at a fixed speed
    for (int i = 0; i < 6; i++) {
      vec4 rp = uRipples[i];
      if (rp.w <= 0.0) continue;
      float age = t - rp.z;
      if (age < 0.0 || age > 4.0) continue;
      float ry = rp.y - uHorizon;
      if (ry <= 0.5) continue;
      float rd = EYE * (uRes.y * 0.85) / ry;
      vec2 rw = vec2((rp.x - uRes.x * 0.5) * rd / (uRes.y * 0.85), rd);
      vec2 dv = w - rw;
      float dist = length(dv);
      vec2 dir = dist > 1e-4 ? dv / dist : vec2(0.0);
      float k = 26.0;                                // ~24 cm ripple wavelength
      float front = 0.12 + age * 0.34;               // group speed, units / s
      float env = exp(-pow((dist - front) / 0.22, 2.0));
      float amp = 0.006 * rp.w * exp(-age * 0.55) / sqrt(0.3 + front);   // spreads and decays
      addWave(sea, dir, k, amp * k * env, (dist - front) * k, foot);
    }
    return sea;
  }

  vec3 waterColor(vec2 p) {
    float hy = uHorizon;
    float f = uRes.y * 0.85;
    float y = p.y - hy;
    float d = EYE * f / y;
    vec2 w = vec2((p.x - uRes.x * 0.5) * d / f, d);
    // pixel footprint: across = d/f, along the view = d^2 / (f * EYE) (foreshortening)
    vec2 foot = vec2(d / f, d * d / (f * EYE)) * 1.5;
    Sea sea = seaAt(w, foot, uTime);

    // mirror reflection, displaced by the resolved slope
    float grazing = y / f;
    vec2 mp = vec2(p.x + 2.0 * y * sea.slope.x, hy - y - 2.0 * f * sea.slope.y);
    // reflected rays cannot point below the horizon
    mp.y = min(mp.y, hy - 0.5 * uDpr);
    // unresolved slopes blur the reflection: Gaussian taps, mostly vertical
    vec2 sd = vec2(2.0 * y * sqrt(sea.var.x), 2.0 * f * sqrt(sea.var.y));
    sd = min(sd, vec2(uRes.x * 0.05, uRes.y * 0.25));
    vec3 refl = vec3(0.0);
    float wsum = 0.0;
    for (int i = -3; i <= 3; i++) {
      float o = float(i) * 0.75;
      float wt = exp(-0.5 * o * o);
      vec2 q = mp + vec2(sd.x * o * 0.35, sd.y * o);
      q.y = min(q.y, hy - 0.5 * uDpr);
      refl += sceneAbove(q) * wt;
      wsum += wt;
    }
    refl /= wsum;

    // Fresnel (Schlick, n = 1.33): mirror-like at grazing angles, dark at your feet
    float cosI = clamp(grazing / sqrt(1.0 + grazing * grazing), 0.0, 1.0);
    float F = 0.02 + 0.98 * pow(1.0 - cosI, 5.0);
    vec3 deep = vec3(0.005, 0.008, 0.013);
    vec3 col = mix(deep, refl, F);

    // Glitter path: specular reflection of the light inside the sun (the four-point glint).
    // A facet sends it to the eye when its slope equals 'need'. Averaged over a pixel this is
    //   radiance * P(slope within the light's angular size)
    // = radiance * tol.x * tol.y / (2 sqrt(Vx Vy)) * exp(-m^2 / 2V),  V = unresolved var + tol^2.
    // Near the viewer the waves are resolved, so it breaks into moving sparkles; far away they
    // are not, and it melts into a smooth column. Its width grows with distance below the
    // horizon (need.x = dx / 2y), giving the classic wedge, and it sits under the light.
    vec2 L = uOrb.xy + uLight * uOrb.z * 0.62;
    float lightAbove = hy - L.y;
    if (lightAbove > 1.0 && uIntro > 0.0) {
      float rho = max(uOrb.z * 0.045, 2.0 * uDpr);                 // light disc radius, px
      vec2 need = vec2((L.x - p.x) / (2.0 * y), (lightAbove - y) / (2.0 * f));
      vec2 tol = vec2(rho / (2.0 * y), rho / (2.0 * f));
      vec2 v = sea.var + tol * tol;
      vec2 m = need - sea.slope;
      float g = 0.5 * tol.x * tol.y / sqrt(v.x * v.y) * exp(-0.5 * (m.x * m.x / v.x + m.y * m.y / v.y));
      const float RADIANCE = 90.0;                                  // the glint is far brighter than the sky
      col += vec3(1.0, 0.84, 0.58) * RADIANCE * g * F * (1.0 - uOpen) * uIntro;
    }
    return col;
  }

  vec3 shoulder(vec3 c) {
    // soft roll-off above 0.8 so highlights glow instead of clipping
    vec3 over = max(c - 0.8, 0.0);
    return min(c, vec3(0.8)) + 0.2 * (1.0 - exp(-over / 0.2));
  }

  void main() {
    vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
    float hy = uHorizon;
    vec3 col;
    if (p.y <= hy) {
      col = sceneAbove(p);
    } else {
      col = mix(vec3(0.006, 0.009, 0.014), waterColor(p), uIntro);
      // waterline: a faint bright edge where the reflection meets the sky
      float hl = exp(-pow((p.y - hy) / (1.0 * uDpr), 2.0));
      float spanX = smoothstep(0.0, 1.0, uIntro) * uRes.x * 0.5;
      float hx = 1.0 - smoothstep(spanX * 0.85, spanX, abs(p.x - uRes.x * 0.5));
      col += hl * hx * vec3(0.95, 0.80, 0.60) * 0.06 * (1.0 - uOpen);
    }
    // once the sphere opens past the waterline, it covers the water too
    if (uOpen > 0.0) {
      float mask;
      vec3 sun = glassSun(p, mask);
      mask *= smoothstep(0.0, 0.25, uOpen) * step(hy, p.y);
      col = mix(col, sun, mask);
    }
    col = shoulder(col);
    float n = hash(gl_FragCoord.xy + fract(uTime * 7.0) * 113.0);
    col += (n - 0.5) * 0.016;
    outColor = vec4(col, 1.0);
  }`;

  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  let program;
  try {
    program = gl.createProgram();
    gl.attachShader(program, compile(gl.VERTEX_SHADER, VERT));
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  } catch (error) {
    console.warn("SolarWM Lite hero: shader failed, showing video.", error);
    goStatic();
    return;
  }
  gl.useProgram(program);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);
  const U = {};
  ["uRes", "uTime", "uDpr", "uA", "uB", "uAsp", "uMix", "uOrb", "uOpen", "uHorizon", "uFrame", "uLight", "uRipples", "uIntro"]
    .forEach((n) => { U[n] = gl.getUniformLocation(program, n); });
  gl.uniform1i(U.uA, 0);
  gl.uniform1i(U.uB, 1);
  root.classList.add("hero-live");

  /* ---------- Media ---------- */
  const isFile = location.protocol === "file:";
  let localMedia = null;
  function blobUrl(path) {
    const entry = localMedia && localMedia[path];
    if (!entry) return null;
    if (!entry.url) {
      const bin = atob(entry.data);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      entry.url = URL.createObjectURL(new Blob([bytes], { type: entry.type }));
      entry.data = null;
    }
    return entry.url;
  }
  const media = SCENES.map((scene) => {
    const texture = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([6, 6, 8, 255]));
    // The lens only samples level zero. Avoid rebuilding mipmaps for each video frame.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const video = document.createElement("video");
    Object.assign(video, { muted: true, defaultMuted: true, playsInline: true, preload: "auto" });
    video.setAttribute("playsinline", "");
    const item = { scene, texture, video, poster: null, aspect: 16 / 9, ready: false, posterReady: false, posterUploaded: false, fresh: false };
    video.addEventListener("emptied", () => { item.ready = false; });
    video.addEventListener("loadeddata", () => { item.aspect = video.videoWidth / video.videoHeight || item.aspect; item.ready = true; item.fresh = true; });
    if ("requestVideoFrameCallback" in video) {
      const onFrame = () => { item.fresh = true; video.requestVideoFrameCallback(onFrame); };
      video.requestVideoFrameCallback(onFrame);
    }
    return item;
  });
  function loadPoster(item) {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => { item.poster = img; item.posterReady = true; if (!item.ready) item.aspect = img.naturalWidth / img.naturalHeight; };
    img.src = (isFile && blobUrl(item.scene.poster)) || item.scene.poster;
  }
  function load(i) {
    const m = media[i];
    // Keep both sides of the crossfade ready while the cover is visible.
    m.video.dataset.src ||= (isFile && blobUrl(m.scene.src)) || m.scene.src;
    m.video.preload = "auto";
    SolarPlayback.prepare(m.video);
    return m;
  }
  function play(i, restart) {
    const m = load(i);
    if (restart) { try { m.video.currentTime = 0; } catch (e) { /* not seekable yet */ } }
    m.video.play().catch(() => {});
  }
  function upload(m) {
    let src = null;
    if (m.ready && m.video.readyState >= 2) {
      if (!m.fresh && "requestVideoFrameCallback" in m.video) return;
      src = m.video;
    } else if (m.posterReady && !m.posterUploaded) {
      src = m.poster;
    }
    if (!src) return;
    gl.bindTexture(gl.TEXTURE_2D, m.texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    if (src === m.video) m.fresh = false; else m.posterUploaded = true;
  }

  /* ---------- State ---------- */
  let W = 1; let H = 1; let dpr = 1;
  let next = -1; let mixStart = 0; let lastSwitch = 0; let queued = null;
  let startAt = 0; let shown = heroProgress(); let running = false; let visible = false; let raf = 0; let failed = false;
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, has: false, lastRipple: 0, px: 0, py: 0 };
  let lastFrameAt = 0;
  const light = { x: 0.45, y: -0.55 };
  const ripples = Array.from({ length: 6 }, () => [0, 0, -99, 0]);
  let rippleIndex = 0;
  let geo = { cx: 0, cy: 0, R: 1, hy: 0, open: 0 };

  let launchBottom = 0;
  function measureLaunch() {
    launchBottom = launch ? launch.offsetTop + launch.offsetHeight : H * 0.4;
  }
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    W = Math.max(1, stage.clientWidth);
    H = Math.max(1, stage.clientHeight);
    measureLaunch();
    const w = Math.round(W * dpr); const h = Math.round(H * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    gl.viewport(0, 0, w, h);
  }
  function travel(i) {
    if (next !== -1) { queued = i; return; }
    i = (i + SCENES.length) % SCENES.length;
    if (i === current) return;
    const m = load(i);
    if (!m.ready && !m.posterReady) return;
    next = i; play(i, true); mixStart = performance.now(); setCaption(i);
  }
  const travelNext = () => { lastSwitch = performance.now(); if (next !== -1) queued = "next"; else travel(current + 1); };

  const overSun = (x, y) => Math.hypot(x - geo.cx, y - geo.cy) <= geo.R && y < geo.hy && geo.open < 0.3;
  function addRipple(x, y, strength) {
    ripples[rippleIndex] = [x * dpr, y * dpr, performance.now() / 1000, strength];
    rippleIndex = (rippleIndex + 1) % ripples.length;
  }
  stage.addEventListener("pointermove", (e) => {
    const r = stage.getBoundingClientRect();
    pointer.tx = e.clientX - r.left; pointer.ty = e.clientY - r.top;
    if (!pointer.has) { pointer.x = pointer.tx; pointer.y = pointer.ty; }
    pointer.has = e.pointerType !== "touch";
    const now = performance.now();
    if (pointer.ty > geo.hy + 4 && now - pointer.lastRipple > 140 && Math.hypot(pointer.tx - pointer.px, pointer.ty - pointer.py) > 18) {
      addRipple(pointer.tx, pointer.ty, 0.7);
      pointer.lastRipple = now; pointer.px = pointer.tx; pointer.py = pointer.ty;
    }
  });
  stage.addEventListener("pointerleave", () => { pointer.has = false; });
  stage.addEventListener("click", (e) => {
    if (e.target.closest("a[data-release]")) {
      stage.dataset.playhead = media[next === -1 ? current : next].video.currentTime;
    }
    if (e.target.closest("a, button")) return;
    const r = stage.getBoundingClientRect();
    const x = e.clientX - r.left; const y = e.clientY - r.top;
    if (overSun(x, y)) travelNext();
    else if (y > geo.hy) addRipple(x, y, 1.2);
  });
  window.addEventListener("keydown", (e) => {
    if (!visible || e.altKey || e.ctrlKey || e.metaKey || heroProgress() > 0.98) return;
    if (e.target.closest?.("input, textarea, select, [contenteditable]")) return;
    if (e.key === "ArrowRight") travelNext();
    if (e.key === "ArrowLeft" && next === -1) { lastSwitch = performance.now(); travel(current - 1); }
  });

  function frame(now) {
    raf = 0;
    if (!running) return;
    const t = now / 1000;
    if (!startAt && (media[current].posterReady || media[current].ready)) {
      startAt = now; lastSwitch = now + 2400; stage.classList.add("is-ready");
    }
    const it = (startAt ? now - startAt : 0) + (resume ? 2400 : 0);
    const lineIn = easeOut(span(it, 0, 1100));
    const rise = easeOut(span(it, 300, 2100));

    const p = heroProgress();
    shown += (p - shown) * 0.12;
    if (Math.abs(p - shown) < 0.0004) shown = p;
    paintCopy(shown, easeOut(span(it, 1300, 2300)));

    // Overlap the end of each clip with the next sunrise, even after a slow load.
    const active = media[current].video;
    const remaining = (active.duration - active.currentTime) * 1000;
    const posterOnly = !media[current].ready || active.paused;
    if (next === -1 && it > 2400 &&
        (remaining <= RISE_MS || (posterOnly && now - lastSwitch > POSTER_HOLD_MS))) {
      travel(current + 1);
    }
    let mix = 0;
    if (next !== -1) {
      mix = easeInOut(clamp01((now - mixStart) / RISE_MS));
      if (mix >= 1) {
        media[current].video.pause(); current = next; next = -1; mix = 0; lastSwitch = now;
        load((current + 1) % SCENES.length);
        if (queued !== null) { const q = queued === "next" ? current + 1 : queued; queued = null; travel(q); }
      }
    }
    upload(media[current]);
    if (next !== -1) upload(media[next]);

    // geometry: sphere sits on the horizon below the title, then opens into the world
    const mobile = W < 700;
    const hy0 = H * (mobile ? 0.74 : 0.77);
    // the visible sun (radius + 0.78 radius above the horizon) fits below the buttons
    const room = (hy0 - launchBottom - (mobile ? 28 : 40)) / 1.78;
    const r0 = Math.max(56, Math.min(H * 0.2, W * (mobile ? 0.3 : 0.17), room));
    const lift = easeInOut(smooth(0.0, 0.34, shown));
    const open = easeInOut(smooth(0.22, 0.86, shown));
    const hy = lerp(hy0, H * 1.6, Math.pow(smooth(0.12, 0.8, shown), 1.6));
    const rest = hy0 - r0 * 0.78;
    const risen = lerp(hy0 + r0 * 1.1, rest, rise);
    const cyClosed = lerp(risen, H * 0.5, lift);
    const cy = lerp(cyClosed, H * 0.5, open);
    const rFull = Math.hypot(W, H) / 2 + 4;
    const R = lerp(r0 * lerp(1, 1.18, lift), rFull, open * open * (3 - 2 * open));
    const cx = W / 2;
    geo = { cx, cy, R, hy, open };
    const frameH = lerp((2.5 * r0) / H, 1.0, open);

    // Time-based easing keeps the same response on 60 Hz and high-refresh displays.
    const elapsed = lastFrameAt ? Math.min(now - lastFrameAt, 50) : 1000 / 60;
    lastFrameAt = now;
    if (pointer.has) {
      const follow = 1 - Math.exp(-elapsed / 75);
      pointer.x = lerp(pointer.x, pointer.tx, follow);
      pointer.y = lerp(pointer.y, pointer.ty, follow);
    }
    const nx = pointer.has ? (pointer.x - cx) / Math.max(R, W * 0.25) : 0;
    const ny = pointer.has ? (pointer.y - cy) / Math.max(R, H * 0.25) : 0;
    const lx = pointer.has ? Math.max(-0.9, Math.min(0.9, nx)) : 0.45 + 0.05 * Math.sin(t * 0.4);
    const ly = pointer.has ? Math.max(-0.9, Math.min(0.9, ny)) : -0.55 + 0.04 * Math.cos(t * 0.5);
    const glide = 1 - Math.exp(-elapsed / 230);
    light.x = lerp(light.x, lx, glide);
    light.y = lerp(light.y, ly, glide);
    const ll = Math.hypot(light.x, light.y) || 1;
    const lnx = light.x / Math.max(ll, 0.35); const lny = light.y / Math.max(ll, 0.35);

    // cursor tag
    if (cursorTag) {
      const show = pointer.has && finePointer.matches && overSun(pointer.x, pointer.y) && it > 2000;
      cursorTag.style.transform = `translate3d(${pointer.x.toFixed(1)}px,${pointer.y.toFixed(1)}px,0)`;
      cursorTag.classList.toggle("is-visible", show);
      stage.classList.toggle("is-over-sun", show);
    }

    gl.uniform2f(U.uRes, W * dpr, H * dpr);
    gl.uniform1f(U.uTime, t);
    gl.uniform1f(U.uDpr, dpr);
    gl.uniform2f(U.uAsp, media[current].aspect, media[next === -1 ? current : next].aspect);
    gl.uniform1f(U.uMix, mix);
    gl.uniform3f(U.uOrb, cx * dpr, cy * dpr, R * dpr);
    gl.uniform1f(U.uOpen, open);
    gl.uniform1f(U.uHorizon, hy * dpr);
    gl.uniform1f(U.uFrame, frameH);
    gl.uniform2f(U.uLight, Math.max(-0.95, Math.min(0.95, lnx * Math.min(ll, 0.9))), Math.max(-0.95, Math.min(0.95, lny * Math.min(ll, 0.9))));
    gl.uniform4fv(U.uRipples, ripples.flat());
    gl.uniform1f(U.uIntro, lineIn);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, media[current].texture);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, media[next === -1 ? current : next].texture);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    stage.dataset.frames = String((Number(stage.dataset.frames) || 0) + 1);
    raf = requestAnimationFrame(safeFrame);
  }

  function safeFrame(now) {
    try { frame(now); } catch (error) {
      if (failed) return;
      failed = true;
      console.warn("SolarWM Lite hero: rendering failed, showing video.", error);
      setRunning(false);
      goStatic();
    }
  }
  const request = () => { if (!raf) raf = requestAnimationFrame(safeFrame); };
  function setRunning(on) {
    on = on && visible && !document.hidden && !failed;
    if (on === running) return;
    running = on;
    lastFrameAt = 0;
    if (running) {
      if (startAt) lastSwitch = performance.now();
      play(current, false); if (next !== -1) play(next, false);
      load((current + 1) % SCENES.length);
      request();
    } else {
      media.forEach((m) => SolarPlayback.idle(m.video));
      if (raf) cancelAnimationFrame(raf); raf = 0;
    }
  }

  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); failed = true; setRunning(false); goStatic(); });

  function start() {
    media.forEach(loadPoster);
    resize();
    window.addEventListener("resize", resize);
    window.visualViewport?.addEventListener("resize", resize);
    document.fonts?.ready?.then(measureLaunch);
    paintCopy(shown, resume ? 1 : 0);
    if (resume && stage.dataset.playhead) load(current).video.currentTime = Number(stage.dataset.playhead);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; setRunning(visible); }, { rootMargin: "-1px 0px" }).observe(track);
    document.addEventListener("visibilitychange", () => setRunning(!document.hidden));
  }

  SolarPlayback.initCover(() => {
    if (!isFile) return start();
    // Local preview: load the bundled clips so WebGL may read them.
    const s = document.createElement("script");
    s.src = "lite/assets/hero/local-media.js";
    s.onload = () => { localMedia = window.SOLARWM_LOCAL_MEDIA || null; start(); };
    s.onerror = () => { start(); };
    document.head.append(s);
  });
})();
