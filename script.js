// Scale the 1440 × 1024 design canvas to fit the window while keeping its exact proportions.
// The aura background scales to cover the whole window instead, so there are
// never blank bands beside or above the design, whatever the window's shape.
const DESIGN_WIDTH = 1440;
const DESIGN_HEIGHT = 1024;
const stage = document.getElementById("stage");

function fitStage() {
  const w = window.innerWidth / DESIGN_WIDTH, h = window.innerHeight / DESIGN_HEIGHT;
  stage.style.setProperty("--scale", Math.min(w, h));
  document.body.style.setProperty("--bg-scale", Math.max(w, h));
}

window.addEventListener("resize", fitStage);
fitStage();

// Once screen 1's intro has finished and the turntable is static,
// switch straight to the 3D view (screen 2). Raise this to add a pause.
const PAUSE_BEFORE_3D_MS = 0;
const turntable = document.getElementById("turntable");

function goTo3D() {
  stage.classList.add("is-3d");
}

// ---- Mouse-follow tilt (starts once the 3D turn has finished) ----
// The turntable tilts toward the pointer: left/right turns it around its
// vertical axis, up/down tips it forward/back. Moves are smoothed each frame.
const MAX_TILT_Y_DEG = 30; // max left/right turn
const MAX_TILT_X_DEG = 20; // max forward/back tip
const REACH_PX = 520;      // pointer this far (design px) from the turntable's center = max tilt
const SMOOTHING = 0.2;     // 0–1, lower = floatier, higher = follows the mouse more tightly

const mouseTilt = document.getElementById("mouseTilt");
const prism = document.querySelector(".p3-prism");
let target = { x: 0, y: 0 };
let current = { x: 0, y: 0 };
let tiltRunning = false;

// The tilt is aimed from the turntable's own center (where it sits on screen),
// so it turns toward wherever the pointer is relative to the record player.
const pivot = document.querySelector(".p3-wrap");

function onPointerMove(e) {
  wakeTilt();
  if (stage.classList.contains("is-open")) return; // static while the case is open
  const box = pivot.getBoundingClientRect();
  const scale = stage.getBoundingClientRect().width / DESIGN_WIDTH;
  const reach = REACH_PX * scale;
  const clamp = (v) => Math.max(-1, Math.min(1, v));
  const nx = clamp((e.clientX - (box.left + box.width / 2)) / reach);  // -1 (left) … 1 (right)
  const ny = clamp((e.clientY - (box.top + box.height / 2)) / reach);  // -1 (above) … 1 (below)
  target.y = nx * MAX_TILT_Y_DEG;
  target.x = -ny * MAX_TILT_X_DEG;
}

function resetTilt() {
  target = { x: 0, y: 0 };
  wakeTilt();
}

// The tilt only runs while it is catching up with the mouse; once it has
// settled it sleeps instead of re-rendering the whole 3D scene every frame.
let tiltAwake = false;
function wakeTilt() {
  if (!tiltRunning || tiltAwake) return;
  tiltAwake = true;
  requestAnimationFrame(tiltFrame);
}

function tiltFrame() {
  current.x += (target.x - current.x) * SMOOTHING;
  current.y += (target.y - current.y) * SMOOTHING;
  const settled = Math.abs(target.x - current.x) < 0.001 && Math.abs(target.y - current.y) < 0.001;
  if (settled) { current.x = target.x; current.y = target.y; }
  mouseTilt.style.transform = `rotateX(${current.x.toFixed(3)}deg) rotateY(${current.y.toFixed(3)}deg)`;
  if (settled) tiltAwake = false;
  else requestAnimationFrame(tiltFrame);
}

function startMouseTilt() {
  if (tiltRunning || reduceMotionQuery.matches) return;
  tiltRunning = true;
  window.addEventListener("pointermove", onPointerMove);
  document.documentElement.addEventListener("pointerleave", resetTilt);
  window.addEventListener("blur", resetTilt);
  wakeTilt();
}

const reduceMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const reduceMotion = reduceMotionQuery.matches;

// ---- Click to open / close the dust cover (once the 3D view is ready) ----
// Open pose = Figma "Desktop - 7"; closed pose = "Desktop - 3".
// Once the case is open, only a click directly on the record player (deck,
// platter, tonearm, lid…) closes it; clicks on empty space do nothing.
const dustCover = document.getElementById("dustCover");
// Once the lid is fully up, its blur is switched off (see .is-cover-up in styles-3d.css).
dustCover.addEventListener("transitionend", (e) => {
  if (e.target === dustCover && e.propertyName === "transform")
    stage.classList.toggle("is-cover-up", stage.classList.contains("is-open"));
});
function isOnPlayer(target) {
  return !!target.closest(".p3-prism") && target !== prism && target !== dustCover;
}

function toggleCover(e) {
  if (stage.classList.contains("is-open") && e && !isOnPlayer(e.target)) return;
  // Closing the case from the album screen goes all the way back to the 3D
  // record player: albums roll out, the player slides back and the lid shuts.
  if (stage.classList.contains("is-gallery")) {
    toggleGallery();
    stage.classList.remove("is-open", "is-cover-up");
    return;
  }
  const open = stage.classList.toggle("is-open");
  if (!open) stage.classList.remove("is-cover-up"); // the lid's frost is back as it closes
  // While open the turntable stays static in the Figma pose: ease any mouse tilt back to 0.
  if (open) resetTilt();
}

// Records button (bottom right, from Figma "Desktop - 7"). It only shows while
// the case is open; clicking it must not also open/close the case.
const recordsButton = document.getElementById("recordsButton");
recordsButton.addEventListener("click", (e) => {
  e.stopPropagation();
  toggleGallery();
});

// ---- Album gallery (Figma "Desktop - 4") ----
// The covers sit on a ring whose centre is just off the left edge of the
// screen. Opening: the ring slides in from off the left edge (no fade),
// landing with the covers evenly spaced on the ring fitted to the Figma
// layout. Closing plays it backwards. The record player slides right/left
// at the same time (CSS, .is-gallery).
const gallery = document.getElementById("gallery");
const albums = [...gallery.querySelectorAll(".album")];
const RING = { cx: 0, cy: 516, rx: 350, ry: 282 }; // ring fitted to the Desktop - 4 cover centres
// Desktop - 5 (18:449): selecting "the feeling" (hover or press) glides the
// wheel round until it sits in the front spot, then the disc pops out with the
// title + artist below. Covers keep their normal size (no zoom); the disc is
// scaled with the cover (index.html / styles-3d.css).
const FEATURE = {                       // album-03: the feeling — steve lacy
  index: 2,
  x: 274.394 + 150.606 / 2, y: 445.479 + 150.606 / 2, // front spot: its Desktop - 4 centre
};
const GALLERY_MS = 1200;      // slide-in length
const GALLERY_DELAY_MS = 150; // lets the player start moving first
const ROLL_IN_PX = 820;       // how far left of its rest spot the ring slides in from (fully off screen)
const SPIN_DEG = 0;           // no spin on the way in: it just slides

// Covers are spaced evenly along the ring — equal distance between neighbours
// around the oval, not just equal angles — so the gaps stay even as it turns.
// A lookup table maps "fraction of the way round" (0–1) to a point on the ring.
const RING_STEPS = 720;
const ringTable = (() => {
  const pts = [], len = [0];
  for (let k = 0; k <= RING_STEPS; k++) {
    const t = (k / RING_STEPS) * Math.PI * 2;
    pts.push([Math.cos(t), Math.sin(t)]); // unit circle; stretched by the ring's rx / ry
    if (k) len.push(len[k - 1] + Math.hypot((pts[k][0] - pts[k - 1][0]) * RING.rx, (pts[k][1] - pts[k - 1][1]) * RING.ry));
  }
  const total = len[RING_STEPS];
  return { pts, len: len.map((l) => l / total) };
})();

function ringPoint(u, ring = RING) {
  u = ((u % 1) + 1) % 1;
  const { pts, len } = ringTable;
  let lo = 0, hi = RING_STEPS;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (len[mid] <= u) lo = mid; else hi = mid; }
  const f = (u - len[lo]) / (len[hi] - len[lo] || 1);
  return [ring.cx + (pts[lo][0] + (pts[hi][0] - pts[lo][0]) * f) * ring.rx,
          ring.cy + (pts[lo][1] + (pts[hi][1] - pts[lo][1]) * f) * ring.ry];
}

function ringFraction(x, y, ring = RING) { // fraction round the ring for a point
  let t = Math.atan2((y - ring.cy) / ring.ry, (x - ring.cx) / ring.rx);
  if (t < 0) t += Math.PI * 2;
  const k = (t / (Math.PI * 2)) * RING_STEPS, k0 = Math.floor(k);
  const { len } = ringTable;
  return len[k0] + (len[Math.min(RING_STEPS, k0 + 1)] - len[k0]) * (k - k0);
}

const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
const wrapAngle = (a) => ((a % TAU) + TAU) % TAU;

// Each cover's Figma centre (its CSS left/top), and its even slot on the ring.
// The first cover keeps its Figma spot on the ring; the rest follow at equal steps.
const albumRest = albums.map((el) => {
  const w = parseFloat(el.style.width), h = parseFloat(el.style.height);
  return { x: parseFloat(el.style.left) + w / 2, y: parseFloat(el.style.top) + h / 2 };
});
const RING_START = ringFraction(albumRest[0].x, albumRest[0].y);
const albumSlot = albums.map((_, i) => RING_START + i / albums.length);
const albumWidth = albums.map((el) => parseFloat(el.style.width));
// Every album gets its own disc + title + artist layer (Desktop - 5's "the
// feeling" layer, copied), filled from the cover's data-title / data-artist /
// data-disc. Each layer follows its cover round the ring.
const featureTemplate = document.getElementById("feature");
const featureLayers = albums.map((el, i) => {
  if (i === FEATURE.index) return featureTemplate;
  const layer = featureTemplate.cloneNode(true);
  layer.removeAttribute("id");
  // Each album's own disc from Figma (a 160 × 160 group), filling the same
  // disc box as "the feeling"'s (186.071, scaled with the cover).
  const disc = layer.querySelector(".feature-disc img");
  disc.src = el.dataset.disc;
  disc.width = disc.height = 160;
  disc.classList.add("feature-disc__own");
  layer.querySelector(".feature-title").textContent = el.dataset.title;
  layer.querySelector(".feature-artist").textContent = el.dataset.artist;
  featureTemplate.after(layer);
  return layer;
});
// Centre every other album's text on the same line as "the feeling"'s.
function centreFeatureText() {
  ["feature-title", "feature-artist"].forEach((cls) => {
    const ref = featureTemplate.querySelector("." + cls);
    const mid = parseFloat(ref.style.left) + ref.offsetWidth / 2;
    featureLayers.forEach((layer) => {
      if (layer === featureTemplate) return;
      const p = layer.querySelector("." + cls);
      p.style.left = `${(mid - p.offsetWidth / 2).toFixed(3)}px`;
    });
  });
}
centreFeatureText();
document.fonts.ready.then(centreFeatureText);

// The front spot ("the feeling"'s Desktop - 4 place) as a fraction round the
// ring, and how far the ring has to be turned for album i to sit there.
const FRONT_U = ringFraction(FEATURE.x, FEATURE.y);
const turnFor = (i) => wrapAngle((FRONT_U - albumSlot[i]) * TAU);
const signedAngle = (a) => { a = wrapAngle(a); return a > Math.PI ? a - TAU : a; }; // −π … π

// Once in, the ring keeps turning slowly clockwise on its own. Scrolling
// throws it faster (down = clockwise, up = anticlockwise); the extra speed
// coasts off and it eases back to the constant drift.
const AUTO_SPIN_DEG_PER_S = 15;  // constant rotation speed (one lap = 24 s)
const SCROLL_SPIN = 0.012;       // spin speed added per pixel scrolled (rad/s)
const SCROLL_FRICTION = 2.5;     // how fast scroll speed coasts back to the drift (per second)
const MAX_SPIN_RAD_PER_S = 9;    // speed cap so a hard scroll doesn't blur the covers
const MAX_LEAN_DEG = 10;         // covers lean into fast spins, then settle flat

// Selecting "the feeling" (hover or press): the wheel keeps its current spin
// and glides on round, slowing gently until "the feeling" settles in the front
// spot — no jumps in speed — and the disc pops out as it arrives. It stays
// selected until you scroll, press it again, press another album or click
// empty space; then the disc tucks away and the wheel eases back up to speed.
const SELECT_MIN_MS = 600;       // glide time for a tiny turn…
const SELECT_HALF_LAP_MS = 900;  // …plus this much for every half lap it has to travel
const SELECT_MAX_MS = 1300;      // never longer than this, however far round it is
const SELECT_BACK_DEG = 35;      // only turn backwards if it's just passed the front spot
const DISC_POP_AT = 0.8;         // disc starts popping this far through the glide
const SELECT_GAP = 0.025;        // extra room either side of the selected cover (fraction of a lap)
const SPREAD_RATE = 5;           // how quickly the covers ease apart / back together (per second)

// Dragging the covers: the wheel follows the pointer round the ring. Let go
// and it carries on with the speed of your throw, then flows into a stop with
// whichever album ends up nearest the front spot, and that album's disc pops.
// Left alone, the wheel keeps turning constantly.
const DRAG_START_PX = 6;         // movement before a press turns into a drag
const THROW_LOOKAHEAD_S = 0.35;  // how far a throw carries before the snap is chosen
const SNAP_MIN_MS = 500;         // snap glide time for a tiny settle…

const AUTO_SPIN = reduceMotion ? 0 : AUTO_SPIN_DEG_PER_S * Math.PI / 180;
// Slide-in: comes in from off screen and glides softly into place.
const easeSlide = (t) => 1 - Math.pow(1 - t, 3);
let galleryProgress = 0; // 0 = hidden (off to the left), 1 = fully rolled in
let galleryTarget = 0;
let galleryFrom = 0, galleryStart = 0, galleryDuration = 0;
let ringAngle = 0;       // extra turn of the whole ring (rad), from drift + scrolling
let spinVelocity = AUTO_SPIN;
let galleryLoop = null, lastFrame = 0;
let selectedIndex = null; // album sitting (or gliding to) the front spot
let selectTurn = null;   // { from, delta, v0, target, start, dur } while gliding it to the front
let drag = null;         // { id, x, y, lastU, samples, moved } while a cover is held
let selectProgress = 0;  // 0–1 through the glide
// 0–1 per album: how much room the other covers are making around it. These
// ease up and down on their own, so the gap can slide from one hovered album
// straight to the next without closing first.
const roomWeight = albums.map(() => 0);
const albumPos = albums.map(() => [0, 0]); // each cover's current centre (stage px)
const albumHeight = albums.map((el) => parseFloat(el.style.height));

function drawGallery(p) {
  const e = easeSlide(p);
  const spin = (SPIN_DEG * Math.PI / 180) * (1 - e);
  const shiftX = -ROLL_IN_PX * (1 - e);
  const cruise = selectedIndex !== null ? spinVelocity : AUTO_SPIN; // no lean while gliding to a stop
  const lean = Math.max(-MAX_LEAN_DEG, Math.min(MAX_LEAN_DEG, (spinVelocity - cruise) * 2.5))
             - (spin * 180 / Math.PI) * 0.35; // covers lean with the spin, settle flat
  const turn = (ringAngle - spin) / TAU; // rolling right / positive = clockwise on screen
  albums.forEach((el, i) => {
    // Around a hovered / selected album the other covers ease apart a little
    // (most for its neighbours) to make room for the disc and text.
    let u = albumSlot[i] + turn;
    let shift = 0;
    roomWeight.forEach((w, k) => {
      if (w < 0.001 || k === i) return;
      const d = (((albumSlot[i] - albumSlot[k]) % 1) + 1.5) % 1 - 0.5; // −0.5 … 0.5 from album k
      shift += w * SELECT_GAP * Math.sign(d) * (1 - 2 * Math.abs(d));
    });
    u += shift;
    const [x, y] = ringPoint(u);
    albumPos[i] = [x + shiftX, y]; // for hover hit testing
    const dx = x + shiftX - albumRest[i].x, dy = y - albumRest[i].y;
    el.style.transform = `translate(${dx.toFixed(2)}px, ${dy.toFixed(2)}px) rotate(${lean.toFixed(2)}deg)`;
    featureLayers[i].style.transform = `translate(${(x + shiftX).toFixed(2)}px, ${y.toFixed(2)}px)`;
  });
  gallery.style.opacity = p > 0 ? "1" : "0"; // no fade: it slides in from off screen
}


// Glide album i into the front spot, turning `delta` radians and starting at
// speed v0 (same direction as delta, or 0).
function glideTo(i, delta, v0, minMs = SELECT_MIN_MS) {
  selectedIndex = i;
  let dur = Math.min(SELECT_MAX_MS, minMs + (Math.abs(delta) / Math.PI) * SELECT_HALF_LAP_MS);
  // Keep the glide from overshooting: a start speed v0 needs dur ≤ 3·delta / v0.
  if (v0 && Math.abs(delta) > 1e-6) dur = Math.min(dur, (3 * delta / v0) * 1000);
  selectTurn = { from: ringAngle, delta, v0, target: turnFor(i), start: performance.now(),
                 dur: reduceMotion ? 0 : Math.max(250, dur) };
  selectProgress = 0;
}

// Hover / press: carry on in the direction it's already spinning; only go
// back if the album has only just passed the front spot.
function selectAlbum(i) {
  if (galleryTarget !== 1 || (drag && drag.moved) || selectedIndex === i) return;
  let delta = wrapAngle(turnFor(i) - ringAngle);
  if (delta > TAU - SELECT_BACK_DEG * Math.PI / 180) delta -= TAU;
  glideTo(i, delta, delta > 0 ? Math.max(0, spinVelocity) : 0);
}

function deselectAlbum() {
  if (selectedIndex === null) return;
  selectedIndex = null;
  selectTurn = null;
  spinVelocity = 0; // eases back up to the constant drift
}

function updateSpin(dt, now) {
  if (drag && drag.moved) return; // the pointer is turning the wheel
  if (selectTurn) {
    // Cubic glide (Hermite curve): starts at the wheel's current speed, ends
    // at rest exactly on the front spot.
    const T = selectTurn.dur / 1000;
    const s = T ? Math.min(1, (now - selectTurn.start) / selectTurn.dur) : 1;
    const h10 = s * s * s - 2 * s * s + s, h01 = -2 * s * s * s + 3 * s * s;
    ringAngle = wrapAngle(selectTurn.from + h10 * T * selectTurn.v0 + h01 * selectTurn.delta);
    spinVelocity = T ? ((3 * s * s - 4 * s + 1) * T * selectTurn.v0 + (-6 * s * s + 6 * s) * selectTurn.delta) / T : 0;
    selectProgress = s;
    if (s === 1) { ringAngle = selectTurn.target; spinVelocity = 0; selectTurn = null; }
    return;
  }
  if (selectedIndex !== null) return; // parked in the front spot
  spinVelocity += (AUTO_SPIN - spinVelocity) * (1 - Math.exp(-SCROLL_FRICTION * dt));
  ringAngle = wrapAngle(ringAngle + spinVelocity * dt);
}

// Hovering over an album pops its disc + title out as a preview while the
// wheel keeps turning. Pressing it (or dragging and letting go) selects it:
// it flows to the front and the wheel stops there. Pressing it again or
// empty space lets the wheel spin on. Pressing an album never touches the case.
let hoveredIndex = null;
let mouse = null;          // last mouse position (stage px), null when it's gone
let hoverLeftAt = 0;       // when the mouse last went off the hovered album
const HOVER_GRACE_MS = 120; // brief slack so skimming a cover's edge doesn't flicker
// The stage box only changes on resize, so measure it then rather than per move.
let stageBox = null;
window.addEventListener("resize", () => { stageBox = null; });
window.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse") { mouse = null; return; }
  if (!stageBox) stageBox = stage.getBoundingClientRect();
  const k = stageBox.width / DESIGN_WIDTH;
  mouse = [(e.clientX - stageBox.left) / k, (e.clientY - stageBox.top) / k];
});
document.addEventListener("pointerleave", () => { mouse = null; });
window.addEventListener("blur", () => { mouse = null; });

// Hit testing from the positions the wheel already knows: asking the browser
// what's under the mouse every frame makes it re-test the whole 3D player,
// which is what made hovering stutter.
const DISC_HIT = { x: 75.5, y: 0.4, r: 64 };                 // popped disc (Desktop - 5 spot × 0.6877)
const TEXT_HIT = { left: -60, right: 80, top: 94, bottom: 130 }; // title + artist
function albumAt(mx, my) {
  for (let i = albums.length - 1; i >= 0; i--) { // later covers sit on top
    const [cx, cy] = albumPos[i];
    if (Math.abs(mx - cx) <= albumWidth[i] / 2 && Math.abs(my - cy) <= albumHeight[i] / 2) return i;
  }
  // The open disc and text of the hovered / selected album keep it hovered.
  for (const i of [hoveredIndex, selectedIndex]) {
    if (i === null || !featureLayers[i].classList.contains("is-featured")) continue;
    const lx = mx - albumPos[i][0], ly = my - albumPos[i][1];
    if (Math.hypot(lx - DISC_HIT.x, ly - DISC_HIT.y) <= DISC_HIT.r) return i;
    if (lx >= TEXT_HIT.left && lx <= TEXT_HIT.right && ly >= TEXT_HIT.top && ly <= TEXT_HIT.bottom) return i;
  }
  return null;
}

function updateHover() {
  let over = null;
  if (mouse && stage.classList.contains("is-gallery") && galleryProgress === 1 && !(drag && drag.moved)) {
    over = albumAt(mouse[0], mouse[1]);
  }
  const now = performance.now();
  if (over !== null) { hoveredIndex = over; hoverLeftAt = 0; return; }
  if (hoveredIndex === null) return;
  if (!hoverLeftAt) hoverLeftAt = now;
  if (now - hoverLeftAt > HOVER_GRACE_MS) { hoveredIndex = null; hoverLeftAt = 0; }
}

albums.forEach((el, i) => {
  el.addEventListener("click", (e) => {
    e.stopPropagation();
    if (selectedIndex === i && !selectTurn) deselectAlbum(); else selectAlbum(i);
  });
});
gallery.addEventListener("click", (e) => {
  e.stopPropagation();
  if (!e.target.closest(".album, .feature")) deselectAlbum();
});
stage.addEventListener("click", (e) => {
  if (stage.classList.contains("is-gallery") && !isOnPlayer(e.target)) deselectAlbum();
});

// ---- Dragging the covers ----
function stagePoint(e) {
  const box = stage.getBoundingClientRect(), k = box.width / DESIGN_WIDTH;
  return [(e.clientX - box.left) / k, (e.clientY - box.top) / k];
}

albums.forEach((el) => el.addEventListener("pointerdown", (e) => {
  if (galleryTarget !== 1 || e.button !== 0) return;
  const [x, y] = stagePoint(e);
  drag = { id: e.pointerId, x, y, lastU: ringFraction(x, y), samples: [], moved: false };
  el.setPointerCapture(e.pointerId);
}));

window.addEventListener("pointermove", (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const [x, y] = stagePoint(e);
  if (!drag.moved) {
    if (Math.hypot(x - drag.x, y - drag.y) < DRAG_START_PX) return;
    drag.moved = true;
    deselectAlbum();
    spinVelocity = 0;
    gallery.classList.add("is-dragging");
  }
  const u = ringFraction(x, y);
  const du = ((u - drag.lastU + 1.5) % 1) - 0.5; // shortest way round
  drag.lastU = u;
  const step = du * TAU;
  ringAngle = wrapAngle(ringAngle + step);
  const now = performance.now();
  drag.samples.push([now, step]);
  while (drag.samples.length && now - drag.samples[0][0] > 120) drag.samples.shift();
});

function endDrag(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const wasDrag = drag.moved, samples = drag.samples;
  drag = null;
  gallery.classList.remove("is-dragging");
  if (!wasDrag) return; // a plain press — the click handlers take it
  suppressClick = true;
  setTimeout(() => { suppressClick = false; }, 0);

  // Throw speed from the last ~120 ms of movement.
  const now = performance.now();
  const span = samples.length ? Math.max(16, now - samples[0][0]) / 1000 : 1;
  let v = samples.reduce((sum, s) => sum + s[1], 0) / span;
  if (!samples.length || now - samples[samples.length - 1][0] > 100) v = 0; // held still before letting go
  v = Math.max(-MAX_SPIN_RAD_PER_S, Math.min(MAX_SPIN_RAD_PER_S, v));

  // Where the throw would carry it. If "the feeling" would be the album
  // nearest the front spot there, flow on into it (selected, disc pops).
  // Otherwise just let go: the throw coasts off back into the constant spin.
  const predicted = ringAngle + v * THROW_LOOKAHEAD_S;
  let best = 0, bestD = Infinity;
  albums.forEach((_, i) => {
    const d = signedAngle(turnFor(i) - predicted);
    if (Math.abs(d) < Math.abs(bestD)) { best = i; bestD = d; }
  });
  const delta = predicted + bestD - ringAngle;
  glideTo(best, delta, Math.sign(v) === Math.sign(delta) ? v : 0, SNAP_MIN_MS);
}
window.addEventListener("pointerup", endDrag);
window.addEventListener("pointercancel", endDrag);

// A drag ends with a click on the cover under the pointer — swallow it.
let suppressClick = false;
gallery.addEventListener("click", (e) => {
  if (suppressClick) { e.stopImmediatePropagation(); e.stopPropagation(); suppressClick = false; }
}, true);

// ---- Desktop - 6: the selected disc moves onto the record player ----
// Once a selected album has settled in the front spot and its disc has
// popped out, the disc lifts off, turns once and glides over to hover just
// above the platter, tilting into the player's angle on the way. There the
// real 3D record takes over and is lowered onto the platter inside the 3D
// player, so it slides in under the tonearm instead of the arm popping out
// over it afterwards. The 3D scene has no perspective, so the record's
// on-screen shape is a flat (affine) transform the flying copy can match
// exactly. The record stays on the player until another album's replaces it.
const record3d = document.getElementById("record3d");
const record3dImg = record3d.querySelector("img");
const DISC_BOX = 186.071;          // gallery disc box (Desktop - 5)
const RECORD_BOX = 414;            // platter record box (Desktop - 6 "Record")
const RECORD_Z = 25.65;            // Desktop - 6 "Record" height on the platter
const HOVER_Z = 45;                // how far above the platter it hovers (clears the tonearm)
const PLAY_DELAY_MS = 350;         // let the disc's pop-out settle first
const FLIGHT_MS = 650;             // gallery → hovering over the platter
const LOWER_MS = 320;              // hovering → resting on the platter
const FLIGHT_LIFT_PX = 45;         // arc height (screen px) at the middle of the flight
const FLIGHT_TURN = Math.PI / 2;   // the disc turns a quarter turn into place on the way
let playIndex = null;              // album whose disc is on the player
let flight = null;                 // { i, el, from, to, start }
let settledFor = null, settledSince = 0;
// Very gentle start and stop (zero speed and acceleration at both ends).
const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);

// Where an element's own w × h box lands on screen, as [a, b, c, d, e, f].
function screenAffine(el, w, h) {
  const pts = [[0, 0], [w, 0], [0, h]].map(([x, y]) => {
    const m = document.createElement("span");
    m.style.cssText = `position:absolute;left:${x}px;top:${y}px;width:0;height:0;`;
    el.appendChild(m);
    const r = m.getBoundingClientRect();
    m.remove();
    return [r.left, r.top];
  });
  const [o, u, v] = pts;
  return [(u[0] - o[0]) / w, (u[1] - o[1]) / w, (v[0] - o[0]) / h, (v[1] - o[1]) / h, o[0], o[1]];
}
const mul = (m, n) => [m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
                       m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
                       m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];

function setRecordArt(i) {
  const src = featureLayers[i].querySelector(".feature-disc img");
  record3dImg.src = src.getAttribute("src");
  record3dImg.classList.toggle("feature-disc__own", src.classList.contains("feature-disc__own"));
}

let recordZ = RECORD_Z, recordAngle = 0; // height on the platter, and how far it has turned (deg)
const drawRecord = () => { record3d.style.transform = `translateZ(${recordZ.toFixed(3)}px) rotateZ(${recordAngle.toFixed(2)}deg)`; };
const setRecordZ = (z) => { recordZ = z; drawRecord(); };

function placeRecord(i) {
  if (playIndex !== null && playIndex !== i) featureLayers[playIndex].classList.remove("is-playing");
  const changed = playIndex !== i;
  playIndex = i;
  if (changed || songFor !== i) { sideProgress = 0; loadSong(i); }
  featureLayers[i].classList.add("is-playing");
  setRecordArt(i);
  setRecordZ(RECORD_Z);
  record3d.classList.add("is-on");
}

// Reduced motion: the old record simply goes (no fade, no flight).
function fadeOldRecord() {
  record3d.classList.remove("is-on");
}

// Switching records: the old one lifts straight up off the platter (in the 3D
// player, so it clears the tonearm), then flies back across and tucks in
// behind its own album cover, while the new disc flies over to the player.
const RETURN_LIFT_MS = 160;        // rising off the platter
const RETURN_MS = 560;             // platter → behind its cover
const RETURN_ARC_PX = 50;          // arc height on the way back
const RETURN_TURN = Math.PI / 2;   // it turns a quarter turn as it goes
let returning = null;              // { i, old, z0, ang, start, phase, el, from }

const inv = (m) => {
  const det = m[0] * m[3] - m[1] * m[2];
  return [m[3] / det, -m[1] / det, -m[2] / det, m[0] / det,
          (m[2] * m[5] - m[3] * m[4]) / det, (m[1] * m[4] - m[0] * m[5]) / det];
};

function returnOldRecord(oldIndex) {
  finishReturn();
  if (oldIndex === null || !record3d.classList.contains("is-on")) return;
  const old = record3d.cloneNode(true);
  old.removeAttribute("id");
  record3d.after(old);
  record3d.classList.remove("is-on");
  song.pause();                    // the old song stops as its disc lifts off
  returning = { i: oldIndex, old, z0: recordZ, ang: recordAngle, start: performance.now(), phase: "lift" };
}

// Where album i's disc sits tucked behind its cover (unturned), on screen.
function tuckedDiscAffine(i) {
  const s = screenAffine(featureLayers[i].querySelector(".feature-scale"), 100, 100);
  return mul(s, [1, 0, 0, 1, 16.789 - 126.29, -92.5]);
}

function updateReturn(now) {
  if (!returning) return;
  const r = returning;
  const k = RECORD_BOX / DISC_BOX;
  if (r.phase === "lift") {
    const t = Math.min(1, (now - r.start) / RETURN_LIFT_MS);
    r.old.style.transform = `translateZ(${(r.z0 + HOVER_Z * smoother(t)).toFixed(3)}px) rotateZ(${r.ang.toFixed(2)}deg)`;
    if (t < 1) return;
    // Above the tonearm now: a flat copy in the album layer (under the covers) takes over.
    r.old.style.transform = `translateZ(${(r.z0 + HOVER_Z).toFixed(3)}px)`;
    r.from = mul(screenAffine(r.old, RECORD_BOX, RECORD_BOX), [k, 0, 0, k, 0, 0]);
    const el = document.createElement("div");
    el.className = "disc-flyer disc-flyer--return";
    const img = r.old.querySelector("img").cloneNode();
    el.appendChild(img);
    gallery.appendChild(el);
    r.old.remove();
    r.el = el;
    r.phase = "fly";
    r.start = now;
  }
  const t = Math.min(1, (now - r.start) / RETURN_MS);
  const e = smoother(t);
  const to = tuckedDiscAffine(r.i);          // follows the cover if the wheel moves
  const m = r.from.map((v, j) => v + (to[j] - v) * e);
  const c = DISC_BOX / 2, a = r.ang * Math.PI / 180 + RETURN_TURN * e;
  const cos = Math.cos(a), sin = Math.sin(a);
  const out = mul(m, [cos, sin, -sin, cos, c - cos * c + sin * c, c - sin * c - cos * c]);
  out[5] -= RETURN_ARC_PX * Math.sin(Math.PI * e);
  const local = mul(inv(screenAffine(gallery, 100, 100)), out);
  r.el.style.transform = `matrix(${local.map((v) => v.toFixed(5)).join(",")})`;
  if (t === 1) finishReturn();
}

function finishReturn() {
  if (!returning) return;
  const { i, old, el } = returning;
  returning = null;
  old.remove();
  if (el) el.remove();
  if (i !== playIndex) featureLayers[i].classList.remove("is-playing"); // back in its sleeve
}

function startFlight(i) {
  stopPlaying(); // a new record goes on: lift the arm off the old one first
  const discEl = featureLayers[i].querySelector(".feature-disc");
  const oldIndex = playIndex !== i ? playIndex : null;
  if (reduceMotion) {
    if (oldIndex !== null) featureLayers[oldIndex].classList.remove("is-playing");
    fadeOldRecord(); placeRecord(i); closeAlbumsAfterLanding(); return;
  }
  returnOldRecord(oldIndex);
  playIndex = null;
  spinSpeed = 0; recordAngle = 0; // the new record arrives still
  const from = screenAffine(discEl, DISC_BOX, DISC_BOX);
  // Measure the record where it will hover, just above the platter.
  setRecordZ(RECORD_Z + HOVER_Z);
  const k = RECORD_BOX / DISC_BOX;
  const to = mul(screenAffine(record3d, RECORD_BOX, RECORD_BOX), [k, 0, 0, k, 0, 0]);
  // How far the lowering moves it on screen, so it can start at the arc's
  // sinking speed (π·lift / flight time) and the hand-over has no pause.
  setRecordZ(RECORD_Z);
  const dropPx = Math.abs(screenAffine(record3d, 1, 1)[5] - to[5]) || 1;
  const sinkPxPerMs = Math.PI * FLIGHT_LIFT_PX / FLIGHT_MS;
  const lowerSlope = Math.min(2.5, sinkPxPerMs * LOWER_MS / dropPx);
  setRecordZ(RECORD_Z + HOVER_Z);
  setRecordArt(i);
  const el = document.createElement("div");
  el.className = "disc-flyer";
  const img = discEl.querySelector("img").cloneNode();
  img.removeAttribute("width"); img.removeAttribute("height");
  el.appendChild(img);
  document.body.appendChild(el);
  featureLayers[i].classList.add("is-playing");  // the copy takes the disc's place
  flight = { i, el, from, to, lowerSlope, start: performance.now(), lowering: false };
  drawFlight(flight.start);
}

function drawFlight(now) {
  const elapsed = now - flight.start;
  if (!flight.lowering) {
    // Glide over: a soft arc and a gentle quarter turn into place. The arc
    // runs on plain time, so the disc is already sinking as it arrives over
    // the platter and the lowering carries straight on at the same speed.
    const t = Math.min(1, elapsed / FLIGHT_MS);
    const e = smoother(t);
    const m = flight.from.map((v, j) => v + (flight.to[j] - v) * e);
    const c = DISC_BOX / 2, a = -FLIGHT_TURN * (1 - e), s = 1 + 0.04 * Math.sin(Math.PI * e);
    const cos = Math.cos(a) * s, sin = Math.sin(a) * s;
    const local = [cos, sin, -sin, cos, c - cos * c + sin * c, c - sin * c - cos * c];
    const out = mul(m, local);
    out[5] -= FLIGHT_LIFT_PX * Math.sin(Math.PI * t);
    flight.el.style.transform = `matrix(${out.map((v) => v.toFixed(5)).join(",")})`;
    if (t < 1) return;
    // Hovering over the platter: the real 3D record takes over, exactly in place.
    record3d.classList.add("is-on");
    flight.el.remove();
    flight.lowering = true;
  }
  // Lower it onto the platter, in the 3D player, so it passes under the tonearm.
  // Starts at the speed the arc was sinking at, then eases to rest.
  const t = Math.min(1, (elapsed - FLIGHT_MS) / LOWER_MS);
  const m0 = flight.lowerSlope;
  const s = m0 * (t * t * t - 2 * t * t + t) + (3 * t * t - 2 * t * t * t);
  setRecordZ(RECORD_Z + HOVER_Z * (1 - s));
  if (t === 1) { finishFlight(); closeAlbumsAfterLanding(); }
}

// Once the record is on the platter, the album screen rolls away and the
// player slides back to the centre; the Records button brings the albums
// back to change the track.
const CLOSE_AFTER_LANDING_MS = 450;
let closeAlbumsTimer = null;
function closeAlbumsAfterLanding() {
  clearTimeout(closeAlbumsTimer);
  closeAlbumsTimer = setTimeout(() => {
    if (stage.classList.contains("is-gallery") && !flight && !(drag && drag.moved)) toggleGallery();
  }, CLOSE_AFTER_LANDING_MS);
}

function finishFlight() {
  if (!flight) return;
  const { i, el } = flight;
  flight = null;
  el.remove();
  placeRecord(i);
}

// ---- Playing: the power knob and the tonearm ----
// Like a real turntable, two separate controls (case open):
//  • The left knob is the motor: press it and it clicks round, and the
//    platter spins up to 33⅓ rpm; press it again and it winds down to a stop.
//  • The tonearm: press it and it lifts, swings over onto the record's outer
//    groove and lowers; press it again and it goes back to its rest.
// The record only plays with the arm down on a turning record: then the arm
// tracks slowly inwards (as fast as the record turns), lifting and returning
// on its own at the end of the side.
const tonearm3d = document.getElementById("tonearm3d");
const powerKnob = document.getElementById("powerKnob");
const tonearmSwing = document.getElementById("tonearmSwing");
// Deck coordinates (px, on the turntable deck): the arm's bearing and stylus
// at rest (tonearm group at 557, 13), and the record's centre.
const ARM_PIVOT = [557 + 68, 13 + 58];
const ARM_STYLUS = [557 + 61, 13 + 486];
const RECORD_CENTRE = [22.56 + 27.41 + RECORD_BOX / 2, 4.34 + 28.71 + RECORD_BOX / 2];
const GROOVE_OUT = 188;           // lead-in groove radius (px on the 414 px record)
const GROOVE_IN = 86;             // run-out groove, just outside the label
const SIDE_S = 240;               // how long the arm takes to track across (s)
const RPM_DEG_PER_S = 200;        // 33⅓ rpm
const SPIN_UP = 2, SPIN_DOWN = 2.2;   // seconds to get up to speed / wind down to a stop
const ARM_LIFT_PX = 9;            // cueing lift
const ARM_SWING_MS = 1300, ARM_CUE_MS = 420;

// Arm angle (deg, clockwise) that puts the stylus at radius r on the record.
function armAngleFor(r) {
  const vx = ARM_STYLUS[0] - ARM_PIVOT[0], vy = ARM_STYLUS[1] - ARM_PIVOT[1];
  const dist = (deg) => {
    const a = deg * Math.PI / 180, c = Math.cos(a), s = Math.sin(a);
    return Math.hypot(ARM_PIVOT[0] + vx * c - vy * s - RECORD_CENTRE[0], ARM_PIVOT[1] + vx * s + vy * c - RECORD_CENTRE[1]);
  };
  let lo = 0, hi = 0;
  while (hi < 120 && dist(hi) > r) hi += 0.5;     // first angle that reaches r
  lo = Math.max(0, hi - 0.5);
  for (let k = 0; k < 30; k++) { const mid = (lo + hi) / 2; if (dist(mid) > r) lo = mid; else hi = mid; }
  return hi;
}

const arm = { angle: 0, lift: 0 };
let armQueue = [], armTween = null;
let armDown = false, landed = false, sideProgress = 0, playerLoop = null, playerLast = 0;
let motorOn = false, spinSpeed = 0;
// The music plays only while the stylus is in the groove of a turning record.
const isPlaying = () => armDown && landed && spinSpeed > 0;

function drawArm() {
  tonearmSwing.style.transform = `translateZ(${(arm.lift * ARM_LIFT_PX).toFixed(2)}px) rotateZ(${arm.angle.toFixed(3)}deg)`;
}
function queueArm(steps) {
  armQueue = steps.slice();
  armTween = null;
  runPlayer();
}

// ---- The songs ----
// Each album's song lives in assets/music, named like its disc
// (e.g. assets/music/the-feeling.mp3, or .m4a / .wav). It loads when the disc lands
// on the platter and plays only while the stylus is in the groove of a
// turning record: lifting the arm pauses it, putting it back carries on from
// the same spot, and switching the motor off slows the song down (pitch and
// all) as the platter winds down. The arm crosses the record over the song's
// real length. With no local file it plays the song's official Apple Music
// preview instead (see below); a song with neither stays silent.
const MUSIC_DIR = "assets/music/";
const MUSIC_EXTS = [".mp3", ".m4a", ".wav"];
const MIN_RATE = 0.0625;           // slowest the browser can play; below it the song pauses
const song = new Audio();
song.preload = "auto";
song.preservesPitch = false;       // slowing down drops the pitch, like a real record
song.mozPreservesPitch = false;
song.webkitPreservesPitch = false;
let songFor = null, songReady = false;

const songSlug = (i) => albums[i].dataset.disc.split("/").pop().replace(/\.[^.]+$/, "");

// Official Apple Music previews (30 s), used when there's no local file — e.g.
// on a hosted copy without assets/music. Each cover's data-apple-id is its
// track on Apple Music; one lookup fetches every preview's address plus the
// link to the full song (appleSongs[i].url, for a "Listen on Apple Music"
// link). Preview addresses can change, so they're looked up fresh each visit.
const appleSongs = albums.map(() => null);
let appleLookup = null;
function lookUpApplePreviews() {
  if (appleLookup) return appleLookup;
  const ids = albums.map((el) => el.dataset.appleId).filter(Boolean);
  appleLookup = !ids.length ? Promise.resolve() :
    fetch(`https://itunes.apple.com/lookup?id=${ids.join(",")}&entity=song&country=us`)
      .then((r) => r.json())
      .then(({ results }) => {
        albums.forEach((el, i) => {
          const t = results.find((x) => String(x.trackId) === el.dataset.appleId);
          if (t && t.previewUrl) appleSongs[i] = { preview: t.previewUrl, url: t.trackViewUrl };
        });
      })
      .catch(() => {});                // offline or blocked: those albums stay silent
  return appleLookup;
}

function loadSong(i) {
  songFor = i; songReady = false;
  song.pause();
  let ext = 0;
  const tryNext = () => {
    if (songFor !== i) return;
    if (ext < MUSIC_EXTS.length) {
      song.src = MUSIC_DIR + songSlug(i) + MUSIC_EXTS[ext++];
      song.load();
      return;
    }
    // No local file: the official preview, if Apple Music has this song.
    if (ext++ === MUSIC_EXTS.length) {
      lookUpApplePreviews().then(() => {
        if (songFor !== i) return;
        if (appleSongs[i]) { song.src = appleSongs[i].preview; song.load(); }
        else song.removeAttribute("src");  // not on Apple Music: silent
      });
      return;
    }
    song.removeAttribute("src");         // the preview failed too: silent
  };
  song.onerror = tryNext;
  song.onloadedmetadata = () => { if (songFor === i) songReady = isFinite(song.duration) && song.duration > 0; };
  tryNext();
}
song.addEventListener("ended", () => { sideProgress = 1; });

// Keep the song in step with the player every frame.
function syncSong() {
  const rate = spinSpeed / RPM_DEG_PER_S;
  const play = songReady && isPlaying() && rate >= MIN_RATE;
  if (play) {
    song.playbackRate = Math.min(1, rate);
    if (song.paused) song.play().catch(() => {});
  } else if (!song.paused) song.pause();
}

function lowerArm() {
  if (armDown || playIndex === null || flight) return;
  armDown = true; landed = false;
  // Drop the needle where the song was left off (the start for a fresh record).
  if (sideProgress >= 1) sideProgress = 0;
  const r = GROOVE_OUT + (GROOVE_IN - GROOVE_OUT) * sideProgress;
  queueArm([["lift", 1, ARM_CUE_MS], ["angle", armAngleFor(r), ARM_SWING_MS], ["lift", 0, ARM_CUE_MS], ["land"]]);
}
function returnArm() {
  if (!armDown && arm.angle === 0 && arm.lift === 0) return;
  armDown = false; landed = false;
  queueArm([["lift", 1, ARM_CUE_MS], ["angle", 0, ARM_SWING_MS], ["lift", 0, ARM_CUE_MS]]);
}
function setMotor(on) {
  motorOn = on;
  powerKnob.classList.toggle("is-on", on);
  runPlayer();
}
// A new record goes on: arm back to its rest and the motor off first.
function stopPlaying() { returnArm(); setMotor(false); }

tonearm3d.addEventListener("click", (e) => {
  if (!stage.classList.contains("is-open")) return; // closed case: the click opens it as usual
  e.stopPropagation();                               // never closes the case
  if (armDown) returnArm(); else lowerArm();
});
powerKnob.addEventListener("click", (e) => {
  if (!stage.classList.contains("is-open")) return;
  e.stopPropagation();
  setMotor(!motorOn);
  powerKnob.classList.add("is-pressed");
  setTimeout(() => powerKnob.classList.remove("is-pressed"), 140);
});

function runPlayer() {
  if (playerLoop) return;
  playerLast = performance.now();
  playerLoop = requestAnimationFrame(playerFrame);
}

function playerFrame(now) {
  const dt = Math.min(0.05, (now - playerLast) / 1000);
  playerLast = now;

  // Arm: work through the cue steps one at a time, each eased gently.
  if (!armTween && armQueue.length) {
    const [prop, to, ms] = armQueue.shift();
    if (prop === "land") landed = true;
    else armTween = { prop, from: arm[prop], to, start: now, ms: reduceMotion ? 0 : ms };
  }
  if (armTween) {
    const t = armTween.ms ? Math.min(1, (now - armTween.start) / armTween.ms) : 1;
    arm[armTween.prop] = armTween.from + (armTween.to - armTween.from) * smoother(t);
    if (t === 1) armTween = null;
  } else if (isPlaying()) {
    // Playing: the groove carries the arm inwards as the record turns — in
    // step with the song when there is one — and at the end it lifts off and
    // returns (the motor keeps going).
    if (songReady) {
      if (sideProgress < 1) sideProgress = Math.min(1, song.currentTime / song.duration);
    } else {
      sideProgress = Math.min(1, sideProgress + (dt / SIDE_S) * (spinSpeed / RPM_DEG_PER_S));
    }
    arm.angle = armAngleFor(GROOVE_OUT + (GROOVE_IN - GROOVE_OUT) * sideProgress);
    if (sideProgress === 1) {
      returnArm();
      if (songReady) { song.pause(); song.currentTime = 0; }
    }
  }
  drawArm();
  stage.classList.toggle("is-playing-record", isPlaying());
  syncSong();

  // Platter: spins up while the motor is on, winds down steadily after.
  spinSpeed = motorOn
    ? Math.min(RPM_DEG_PER_S, spinSpeed + RPM_DEG_PER_S * dt / SPIN_UP)
    : Math.max(0, spinSpeed - RPM_DEG_PER_S * dt / SPIN_DOWN);
  if (spinSpeed) { recordAngle = (recordAngle + spinSpeed * dt) % 360; drawRecord(); }

  const busy = armTween || armQueue.length || motorOn || spinSpeed;
  if (!busy) syncSong();             // make sure nothing keeps playing once it all stops
  playerLoop = busy ? requestAnimationFrame(playerFrame) : null;
}

function updatePlay(now, dragging) {
  if (flight) { drawFlight(now); return; }
  const settled = selectedIndex !== null && !selectTurn && !dragging && galleryProgress === 1;
  if (!settled) { settledFor = null; return; }
  if (settledFor !== selectedIndex) { settledFor = selectedIndex; settledSince = now; }
  if (playIndex !== selectedIndex && now - settledSince >= PLAY_DELAY_MS
      && featureLayers[selectedIndex].classList.contains("is-featured")) startFlight(selectedIndex);
}

function galleryFrame(now) {
  const dt = Math.min(0.05, (now - lastFrame) / 1000);
  lastFrame = now;

  // Roll in / out.
  if (galleryProgress !== galleryTarget) {
    const t = galleryDuration ? Math.min(1, Math.max(0, (now - galleryStart) / galleryDuration)) : 1;
    galleryProgress = galleryFrom + (galleryTarget - galleryFrom) * t;
  }

  // Constant drift + scroll momentum, or turning "the feeling" to the front.
  updateSpin(dt, now);

  // Which album the mouse is over, checked every frame so it stays right as
  // the covers turn under a still mouse (its disc + title count too).
  const dragging = drag && drag.moved;
  updateHover();

  // The covers make room around the selected album, or else the hovered one;
  // the gap slides smoothly from one album to the next.
  const roomFor = dragging ? null : selectedIndex ?? hoveredIndex;
  const ease = reduceMotion ? 1 : 1 - Math.exp(-SPREAD_RATE * dt);
  roomWeight.forEach((w, i) => {
    const target = i === roomFor ? 1 : 0;
    roomWeight[i] = Math.abs(target - w) < 0.001 ? target : w + (target - w) * ease;
  });

  // Discs + text pop for the hovered album straight away, and for the
  // selected one as it glides into the front spot.
  const selPop = selectedIndex !== null && (!selectTurn || selectProgress >= DISC_POP_AT);
  featureLayers.forEach((layer, i) => {
    const sel = selPop && i === selectedIndex;
    layer.classList.toggle("is-featured", !dragging && (sel || i === hoveredIndex));
    layer.classList.toggle("is-preview", !sel && i === hoveredIndex); // quicker hover timings
  });

  drawGallery(galleryProgress);
  updatePlay(now, dragging); // after drawing, so the disc is measured where it is now
  updateReturn(now);

  if (galleryTarget === 0 && galleryProgress === 0) {
    gallery.classList.remove("is-animating");
    galleryLoop = null;
    return;
  }
  galleryLoop = requestAnimationFrame(galleryFrame);
}

function animateGallery(to) {
  galleryFrom = galleryProgress;
  galleryTarget = to;
  galleryDuration = reduceMotion ? 0 : GALLERY_MS * Math.abs(to - galleryFrom);
  galleryStart = performance.now() + (to > galleryFrom && !reduceMotion ? GALLERY_DELAY_MS : 0);
  gallery.classList.add("is-animating");
  if (!galleryLoop) {
    lastFrame = performance.now();
    galleryLoop = requestAnimationFrame(galleryFrame);
  }
}

function toggleGallery() {
  clearTimeout(closeAlbumsTimer);
  const open = stage.classList.toggle("is-gallery");
  recordsButton.setAttribute("aria-expanded", String(open));
  gallery.setAttribute("aria-hidden", String(!open));
  if (!open) { drag = null; hoveredIndex = null; gallery.classList.remove("is-dragging"); deselectAlbum(); finishFlight(); finishReturn(); }
  animateGallery(open ? 1 : 0);
}

window.addEventListener("wheel", (e) => {
  if (!stage.classList.contains("is-gallery")) return;
  e.preventDefault();
  if (drag && drag.moved) return; // the pointer has the wheel
  deselectAlbum();  // scrolling moves the ring on from the selected album
  const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
  if (reduceMotion) { ringAngle += px * 0.004; return; } // step without momentum
  spinVelocity = Math.max(-MAX_SPIN_RAD_PER_S, Math.min(MAX_SPIN_RAD_PER_S, spinVelocity + px * SCROLL_SPIN));
}, { passive: false });

drawGallery(0);

let ready3D = false;
function on3DReady() {
  if (ready3D) return;
  ready3D = true;
  stage.classList.add("is-ready");
  stage.addEventListener("click", toggleCover);
  startMouseTilt();
}

prism.addEventListener("transitionend", (e) => {
  if (e.target === prism && stage.classList.contains("is-3d")) on3DReady();
});
if (reduceMotion) {
  // No transitions run with reduced motion, so there is no transitionend to wait for.
  const originalGoTo3D = goTo3D;
  goTo3D = () => { originalGoTo3D(); on3DReady(); };
}
const introAnimations = turntable.getAnimations();

if (reduceMotion || introAnimations.length === 0) {
  setTimeout(goTo3D, PAUSE_BEFORE_3D_MS);
} else {
  Promise.all(introAnimations.map((a) => a.finished)).then(() => {
    setTimeout(goTo3D, PAUSE_BEFORE_3D_MS);
  });
}

// ---- Background flow (Figma "background", 89:118) ----
// The six aura blobs drift slowly and never stop: each one's position, turn
// and size follow two long, gently overlapping waves with different lengths
// (about 20–60 s), roaming a few hundred px across the page (the top-right
// blobs drift down-left and the bottom-left ones up-right, so the colours
// cross and mix), melting into new shapes without ever visibly looping or
// pausing. Every blob starts at its Figma position and the motion eases in
// over the first few seconds.
const BG_EASE_IN_S = 6;
// [x amplitudes, x periods, y amplitudes, y periods, turn (deg), turn period, swell, swell period]
const BG_FLOWS = [
  { x: [-340, 110], px: [47, 19], y: [260, 90], py: [37, 23], r: 35, pr: 53, s: 0.12, ps: 29 },  // Ellipse 91
  { x: [-300, 120], px: [53, 22], y: [300, 80], py: [43, 17], r: -30, pr: 61, s: 0.14, ps: 31 }, // Ellipse 92
  { x: [-380, 100], px: [41, 21], y: [240, 110], py: [49, 26], r: 40, pr: 47, s: 0.1, ps: 27 },  // Ellipse 93
  { x: [360, 90], px: [43, 18], y: [-280, 100], py: [57, 24], r: -38, pr: 51, s: 0.12, ps: 33 }, // Ellipse 94
  { x: [320, 130], px: [59, 25], y: [-320, 90], py: [39, 20], r: 32, pr: 67, s: 0.14, ps: 37 },  // Ellipse 95
  { x: [340, 100], px: [45, 21], y: [-300, 100], py: [51, 18], r: -34, pr: 43, s: 0.1, ps: 31 }, // Ellipse 96
];
const bgBlobs = [...document.querySelectorAll(".bg-blob")];
const wave = (t, amps, periods) =>
  amps.reduce((sum, a, i) => sum + a * Math.sin((2 * Math.PI * t) / periods[i]), 0);

if (!reduceMotion) {
  const bgStart = performance.now();
  const bgFrame = (now) => {
    const t = (now - bgStart) / 1000;
    const k = smoother(Math.min(1, t / BG_EASE_IN_S));   // eases in from Figma's layout
    bgBlobs.forEach((el, i) => {
      const f = BG_FLOWS[i];
      const x = k * wave(t, f.x, f.px);
      const y = k * wave(t, f.y, f.py);
      const r = k * f.r * Math.sin((2 * Math.PI * t) / f.pr);
      const s = 1 + k * f.s * Math.sin((2 * Math.PI * t) / f.ps);
      el.style.transform = `translate(${x.toFixed(2)}px, ${y.toFixed(2)}px) rotate(${r.toFixed(3)}deg) scale(${s.toFixed(4)})`;
    });
    requestAnimationFrame(bgFrame);
  };
  requestAnimationFrame(bgFrame);
}

// ---- Instruction text (Figma Desktop - 1, 3, 4, 8, 9) ----
// One line at a time, for what's on screen. Each fades in, stays up long
// enough to read, then fades out by itself (see .hint in styles-3d.css).
// Each line shows only once per visit.
//   welcome  intro and the turn into 3D           (Desktop - 1)
//   open     3D player, lid shut                  (Desktop - 3)
//   browse   albums open                          (Desktop - 4)
//   pick     albums, once you've dragged/scrolled
//            or after a few seconds               (Desktop - 8)
//   play     a record on the platter, not playing (Desktop - 9)
// Nothing shows while a record plays, or with the lid open and no record.
const HINT_PICK_AFTER_MS = 5000;
const hints = Object.fromEntries([...document.querySelectorAll(".hint")].map((el) => [el.dataset.hint, el]));
let browsed = false, browseTimer = 0;

function currentHint() {
  const c = stage.classList;
  if (!c.contains("is-ready")) return "welcome";
  if (c.contains("is-gallery")) return browsed ? "pick" : "browse";
  if (!c.contains("is-open")) return "open";
  if (record3d.classList.contains("is-on") && !c.contains("is-playing-record")) return "play";
  return null;
}
// How long a line stays up once it has faded in: an easy reading pace
// (about 0.3 s a word, plus a second to notice it), never under 2.5 s.
const HINT_MS_PER_WORD = 300;
const HINT_NOTICE_MS = 1000;
const HINT_MIN_MS = 2500;
const HINT_FADE_IN_MS = 1000;      // .hint.is-shown's delay + fade
const readingTime = (el) =>
  Math.max(HINT_MIN_MS, el.textContent.trim().split(/\s+/).length * HINT_MS_PER_WORD + HINT_NOTICE_MS);

// Each line shows once per visit. It counts as seen once it has fully faded
// in; a line cut off sooner (the screen changed straight away) can still
// come back the next time its screen is reached.
const hintsSeen = new Set();
let hintKey = null, hintTimer = 0, hintShownAt = 0;
function updateHint() {
  const found = currentHint();
  if (found === hintKey) return;   // same screen: let its line run its course
  if (hintKey && performance.now() - hintShownAt >= HINT_FADE_IN_MS) hintsSeen.add(hintKey);
  const key = found && !hintsSeen.has(found) ? found : null;
  hintKey = found;
  clearTimeout(hintTimer);
  for (const [k, el] of Object.entries(hints)) el.classList.toggle("is-shown", k === key);
  if (key) {
    hintShownAt = performance.now();
    hintTimer = setTimeout(() => { hints[key].classList.remove("is-shown"); hintsSeen.add(key); },
      HINT_FADE_IN_MS + readingTime(hints[key]));
  } else {
    hintShownAt = Infinity;        // nothing new went up on this screen
  }
}
function markBrowsed() {
  if (browsed) return;
  browsed = true;
  updateHint();
}

// Each time the albums open, start on "drag + scroll"; move on to "click the
// desired track" once they've been dragged or scrolled, or after a pause.
new MutationObserver(() => {
  const open = stage.classList.contains("is-gallery");
  if (open && !browseTimer) browseTimer = setTimeout(markBrowsed, HINT_PICK_AFTER_MS);
  if (!open && browseTimer) { clearTimeout(browseTimer); browseTimer = 0; browsed = false; }
  updateHint();
}).observe(stage, { attributes: true, attributeFilter: ["class"] });
new MutationObserver(updateHint).observe(record3d, { attributes: true, attributeFilter: ["class"] });
window.addEventListener("wheel", () => { if (stage.classList.contains("is-gallery")) markBrowsed(); });
window.addEventListener("pointermove", () => { if (drag && drag.moved) markBrowsed(); });

requestAnimationFrame(updateHint); // the welcome line fades in with the intro
