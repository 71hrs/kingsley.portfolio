(() => {
  const stage = document.querySelector(".manifesto-stage");
  if (!stage) return;
  const find = selector => stage.querySelector(selector);
  const scene = find(".manifesto-book-scene");
  const book = find("[data-manifesto-book]");
  const cover = find(".book-cover");
  const foreEdge = find(".book-fore-edge");
  const paperEdge = find(".book-paper-edge");
  const shadow = find(".book-shadow");
  const binding = find("[data-binding]");
  const grid = find(".manifesto-overview");
  const thumbnails = find(".manifesto-thumbnails");
  const search = find("input");
  const options = find(".manifesto-options");
  const status = find(".manifesto-status");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const subjects = [
    "Blank paper", "Tyrannosaurus rex", "Skull study", "Anglerfish",
    "Velociraptor", "Dracorex", "Dinosaur movement", "Triceratops skull",
    "Animal paddocks", "Dragon", "Stegosaurus"
  ];
  const last = subjects.length - 1;
  const clamp = (n, min = 0, max = 1) => Math.max(min, Math.min(max, n));
  const mix = (a, b, t) => a + (b - a) * t;
  const spreads = subjects.map((subject, i) => {
    const art = i ? `url("static/picture/about/manifesto/spread-${i + 1}.jpg")` : "";
    function makeFace(side) {
      const face = document.createElement("div");
      face.className = "book-face " + side;
      if (art) face.style.backgroundImage = art;
      else face.classList.add("is-blank");
      book.append(face);
      return face;
    }
    const thumb = document.createElement("button");
    thumb.type = "button";
    thumb.textContent = i + 1;
    thumb.setAttribute("aria-label", `Page ${i + 1}, ${subject}`);
    if (art) thumb.style.setProperty("--art", art);
    thumb.addEventListener("click", () => {
      dismiss();
      goTo(i);
      scene.focus({ preventScroll: true });
    });
    thumbnails.append(thumb);
    return { left: makeFace("is-left"), right: makeFace("is-right"), thumb };
  });

  // The cover and the selected spread have independent positions.
  // Closing a journal keeps its place, including during a reversed gesture.
  let page = 0;
  let target = 0;
  let openness = 0;
  let opening = false;
  let animation = 0;
  let intro = 0;
  let queuedDirection = 0;
  let messageTimer = 0;
  const pointers = new Map();
  let gesture = null;
  const resize = new ResizeObserver(([entry]) => {
    book.style.setProperty("--book-scale", entry.contentRect.width / 1024);
  });
  book.style.setProperty("--book-scale", scene.getBoundingClientRect().width / 1024);
  resize.observe(scene);

  // Project a half sheet about its spine. The outer edge is nearer the
  // viewer, so it grows as the paper lifts and narrows towards edge-on.
  function project(node, side, spine, width, innerHeight, outerHeight, layer, shade) {
    const ratio = innerHeight / outerHeight;
    const unit = node === cover ? 224 : 236;
    const sx = ratio * width / unit;
    const perspective = side * (ratio - 1) / unit;
    node.style.transform = `translateX(${spine}px) matrix3d(${sx},0,0,${perspective}, 0,${innerHeight / 398},0,0, 0,0,1,0, 0,0,0,1)`;
    node.style.zIndex = layer;
    node.style.setProperty("--shade", shade);
  }

  // Measurements in the recording's 1024 × 720 coordinates, from the
  // centre crease to each successively recessed pair of page edges.
  const edges = [237, 296, 325, 353, 382, 407, 429, 429];
  const heights = [406, 374, 357, 340, 325, 313, 304, 301];
  function at(values, depth) {
    const i = Math.floor(depth);
    return mix(values[i], values[i + 1], depth - i);
  }

  function drawPages(fan) {
    // The blank flyleaf opens first. The stack stays tucked behind it
    // until the sheet is wide enough to cover the central reading area.
    const unfold = Math.sin(fan * Math.PI / 2);
    const reveal = clamp((fan - .45) / .55);
    const stagger = reveal * reveal * (3 - 2 * reveal);
    const halfWidth = mix(14, edges[0], unfold);
    const angle = (page % 1) * Math.PI;
    const tip = halfWidth * Math.cos(angle);
    const lift = Math.sin(angle) ** 2;
    const rim = mix(470, heights[0] + 24 * lift, fan);
    // The cut edge retains its own thickness as the paper turns edge-on.
    paperEdge.hidden = lift === 0;
    paperEdge.style.transform = `translate(${tip}px, -50%) scale(${lift}, ${(rim - 8) / 398})`;
    book.style.setProperty("--rise", -52 * (1 - fan) ** 2 + "px");

    for (const [i, spread] of spreads.entries()) {
      const distance = i - page;
      const depth = Math.abs(distance);
      if (depth >= edges.length - 1) {
        spread.left.hidden = spread.right.hidden = true;
        continue;
      }

      // Each spread slides in one direction. Its crease never swings back
      // when the neighbouring spread takes over at the middle of a turn.
      const near = depth < 1;
      const edge = at(edges, depth);
      const spine = Math.sign(distance) * (edge - edges[0]) * stagger;
      const height = at(heights, depth);
      const inner = mix(438, height - 32 + 17 * Math.min(depth, 1), fan);
      const outer = mix(470, height, fan);
      const layer = 20 - Math.round(depth * 2);
      const arc = near ? 36 * depth * (1 - depth) : 0;
      for (const side of [-1, 1]) {
        const node = side === -1 ? spread.left : spread.right;
        const turning = distance * side < 0;
        // Both faces meet along the same free edge. Near vertical, a
        // narrow strip of each remains visible between the two creases.
        const span = turning ? side * (tip - spine) : halfWidth + arc * stagger;
        node.hidden = (turning && !near) || (!near && !stagger) || span <= 0;
        if (node.hidden) continue;
        const shade = (1 - fan) * .46 + (turning ? .28 * lift : 0) + (side === -1 ? .045 : 0);
        project(node, side, spine - side * .4, span + .8, inner, turning ? rim : outer,
          turning ? 25 : layer, shade);
      }
    }
  }

  // Measurements in the recording's 1024 x 720 view. Interpolate each
  // coordinate with a monotone cubic so the edges can stop and reverse
  // at a measured extremum without swinging past their neighbours.
  function sample(track, t) {
    const i = Math.min(Math.floor(t), track.length - 2);
    const a = track[i], b = track[i + 1];
    const before = track[Math.max(0, i - 1)];
    const after = track[Math.min(track.length - 1, i + 2)];
    const slope = (x, y) => x * y > 0 ? 2 * x * y / (x + y) : 0;
    const u = t - i;
    return a.map((start, k) => {
      const delta = b[k] - start;
      const m = slope(start - before[k], delta);
      const n = slope(delta, after[k] - b[k]);
      return start + u * (m + u * (3 * delta - 2 * m - n + u * (m + n - 2 * delta)));
    });
  }

  // Left edge, centre Y, cover width, spine height, fore-edge height,
  // thickness. The recording skips the initial lift between frames 15
  // and 16. Use the returning cover's perspective to fill that interval.
  const closed = [400, 360, 224, 334, 334, 0];
  const liftCover = [
    closed, [411, 351, 219, 346, 356, 8], [437, 324, 176, 377, 413, 21],
    [469, 288, 78, 409, 497, 35], [477, 267, 0, 431, 542, 43]
  ];
  // Frames 457 to 445 in reverse, including the small settling motion.
  const lowerCover = [
    closed, [402,363,222,327,329,1], [404,368,217,318,320,2],
    [405,371,212,313,315,2], [407,375,207,307,309,3],
    [409,377,206,305,307,3], [414,378,206,304,310,4],
    [421,378,207,310,318,5], [430,374,211,320,332,6],
    [445,363,210,335,358,9], [467,346,174,366,406,20],
    [475,312,58,407,479,35], [474,302,0,415,500,44]
  ];

  // Each sample gives centre Y, height at rim and fold, fold X, then
  // the projected tips of successive leaves, starting at the outer cover.
  // Early tips pass the fold at different times, revealing the reverse
  // of each leaf until the blank right-hand page has turned into view.
  const openFan = [
    [267,542,431,513,482,488,492,496,500,504,508,515],
    [280,528,411,543,471,489,508,530,605,704,709,715],
    [303,498,407,541,460,498,540,620,726,735,741,746],
    [324,469,390,531,440,530,628,723,744,757,765,772],
    [342,438,375,525,403,596,719,772,803,824,840,846],
    [353,413,365,518,356,661,769,804,829,853,874,883],
    [362,399,361,515,316,708,787,814,836,859,880,891],
    [364,394,363,513,287,738,796,819,841,863,885,897],
    [364,398,373,512,269,756,802,824,847,870,892,906],
    [364,401,379,512,259,766,807,829,852,877,902,916],
    [364,402,382,512,255,770,810,832,857,883,909,925],
    [364,403,383,512,254,771,811,835,861,888,915,932],
    [363,404,383,512,255,770,812,837,864,891,919,938],
    [362,405,382,512,260,766,812,838,866,894,922,941],
    [361,406,379,512,266,760,811,838,866,895,923,942],
    [360,406,376,512,270,755,810,837,866,895,922,942],
    [360,406,375,512,274,751,809,837,865,894,920,941],
    [360,406,374,512,275,749,808,837,865,894,919,941]
  ];
  // Frames 445 back to 436. At the end of the journal the fan is on
  // the left and collapses towards the right, before the cover rotates.
  const closeFan = [
    [302,500,415,481,513,508,504,500,496,492,488,479],
    [313,486,401,482,515,509,503,496,489,466,431,426],
    [324,470,394,488,517,511,504,497,486,434,371,358],
    [333,456,388,504,530,498,463,401,344,302,295,289],
    [341,432,375,514,625,401,284,242,218,196,181,174],
    [348,413,375,514,747,276,248,218,193,147,126,113],
    [353,413,382,512,777,248,207,184,163,133,108,91],
    [356,411,381,512,775,250,210,181,154,125,98,77],
    [359,408,378,512,765,261,212,183,155,125,97,79],
    [360,406,374,512,749,275,216,187,159,130,105,83]
  ];

  const rims = openFan[0].slice(4).map((_, i) => {
    const rim = document.createElement("div");
    rim.className = i === 0 || i === 7 ? "book-leaf-edge is-board" : "book-leaf-edge";
    book.append(rim);
    return rim;
  });

  // Anchor the soft shadow just inside the lower edge of the book.
  function castShadow(left, right, height) {
    shadow.style.width = right - left + "px";
    shadow.style.transform = `translate(${left}px, ${height / 2 - 12}px)`;
  }

  // The back board overlaps the front cover's projected corner. Set the
  // paper inside the board so the cover occludes it as the book flattens.
  function drawPaperBlock(tip, height, thickness, width, inner) {
    const face = width / 224;
    const exposed = Math.max(0, thickness - 4 * face);
    foreEdge.hidden = exposed < .1;
    if (foreEdge.hidden) return;

    const corner = 17 * face * height / inner;
    const overlap = Math.min(width, corner + 2);
    const inset = 2 + 4 * face + thickness * .18;
    const style = foreEdge.style;
    style.width = overlap + exposed + "px";
    style.height = height - 2 + "px";
    style.transform = `translate(${tip - overlap - 512}px, -50%)`;
    style.setProperty("--edge-radius", corner + exposed * .18 + "px");
    style.setProperty("--edge-inset", inset + "px");
    style.setProperty("--edge-start", Math.max(0, .23 * thickness - overlap) + "px");
    style.setProperty("--edge-light", clamp((exposed - inset) / 3));
  }

  function drawCover(track, time) {
    const [x, y, width, inner, height, thickness] = sample(track, time);
    book.style.setProperty("--rise", y - 360 + "px");
    cover.hidden = false;
    project(cover, 1, x - 400, Math.max(.1, width), inner * 398 / 334, height * 398 / 334, 30, 0);
    drawPaperBlock(x + width, height, thickness, width, inner);
    for (const spread of spreads) spread.left.hidden = spread.right.hidden = true;
    for (const rim of rims) rim.hidden = true;
    castShadow(x - 512, x - 512 + width + thickness, height);
  }

  function drawFan(track, time, direction) {
    const [y, height, inner, fold, ...tips] = sample(track, time);
    const settle = clamp(time / (direction > 0 ? 10 : 6));
    const shade = .83 * (1 - settle);
    const current = Math.round(page);
    book.style.setProperty("--rise", y - 360 + "px");
    cover.hidden = true;
    // The separate rims now represent the full thickness of the book.
    foreEdge.hidden = true;

    // Adjacent spreads share a tip. When a leaf crosses the fold its
    // other face becomes visible, with the same edge position and height.
    const isBoard = i => i === 0 || i === tips.length - 1;
    const tipHeight = i => {
      const inset = isBoard(i) ? 0 : 8 * (1 - settle);
      return height - (406 - heights[Math.max(0, i - 1)]) * settle - inset;
    };
    for (const [i, spread] of spreads.entries()) {
      const depth = (i - current) * direction;
      if (depth < 0 || depth > 6) {
        spread.left.hidden = spread.right.hidden = true;
        continue;
      }
      const hinge = fold - 512 + direction * (edges[depth] - edges[0]) * settle ** 2;
      const spineHeight = inner - (374 - heights[depth] + (depth ? 15 : 32)) * settle;
      for (const side of [-1, 1]) {
        const node = side < 0 ? spread.left : spread.right;
        const index = depth + Number(side === direction);
        const width = side * (tips[index] - 512 - hinge);
        node.hidden = width <= 0;
        if (node.hidden) continue;
        // The topmost leaf changes when its tip passes the hinge.
        const layer = 16 - side * direction * depth;
        // When several sheets stand almost upright, their overlapping
        // edges obscure the deepest part of the crease.
        const narrow = clamp(1 - width / 86) * (1 - settle);
        const rimHeight = tipHeight(index);
        const foldHeight = mix(spineHeight, rimHeight, .64 * narrow);
        project(node, side, hinge - side * .4, width + .8, foldHeight,
          rimHeight, layer, shade + .24 * narrow + (side < 0 ? .045 : 0));
      }
    }
    for (const [i, rim] of rims.entries()) {
      const board = isBoard(i);
      const thickness = (board ? 10 : 5) * (1 - settle ** 2);
      rim.hidden = thickness < .1;
      if (rim.hidden) continue;
      rim.style.width = thickness + "px";
      rim.style.height = tipHeight(i) - (board ? 2 : 6) - 28 * settle + "px";
      rim.style.transform = `translate(${tips[i] - 512 - thickness / 2}px, -50%)`;
    }
    castShadow(Math.min(...tips) - 512, Math.max(...tips) - 512, height);
  }

  function draw() {
    // A fully open journal uses the interactive, continuous page turn.
    // Opening from the front and closing at the back have different
    // paths. Scrub the same path in reverse if the gesture reverses.
    const back = page === last;
    const coverTrack = back ? lowerCover : liftCover;
    const fanTrack = back ? closeFan : openFan;
    const split = coverTrack.length - 1;
    const time = openness * (split + fanTrack.length - 1);
    const fanTime = time - split;
    const fan = clamp(fanTime / (fanTrack.length - 1));
    paperEdge.hidden = true;
    if (time <= split) {
      drawCover(coverTrack, time);
    } else if (openness < 1 && (page === 0 || back)) {
      drawFan(fanTrack, fanTime, back ? -1 : 1);
    } else {
      for (const rim of rims) rim.hidden = true;
      cover.hidden = foreEdge.hidden = true;
      drawPages(fan);
      const left = at(edges, Math.min(page, 6.9));
      const right = at(edges, Math.min(last - page, 6.9));
      castShadow(-mix(16, left, fan), mix(16, right, fan), mix(470, heights[0], fan));
    }
  }
  function syncControls() {
    const label = opening ? `Page ${target + 1} of ${subjects.length}, ${subjects[target]}` : "Closed journal";
    scene.setAttribute("aria-label", label);
    binding.setAttribute("aria-label", opening ? "Close journal" : "Open journal");
    binding.setAttribute("aria-pressed", opening && grid.hidden);
    find("[data-next]").setAttribute("aria-label", !opening ? "Open journal" : target === last ? "Close journal" : "Next page");
    find("[data-previous]").setAttribute("aria-label", !opening ? "Open journal" : target === 0 ? "Close journal" : "Previous page");
    find("[data-close]").textContent = opening ? "Close journal" : "Open journal";
    for (const [i, spread] of spreads.entries()) {
      if (i === target) spread.thumb.setAttribute("aria-current", "page");
      else spread.thumb.removeAttribute("aria-current");
    }
  }

  function stop() {
    clearTimeout(intro);
    queuedDirection = 0;
    cancelAnimationFrame(animation);
    animation = 0;
  }

  function settle(index, open, velocity = 0) {
    stop();
    target = clamp(index, 0, last);
    opening = open;
    const startPage = page;
    const startOpen = openness;
    const endOpen = Number(open);
    const crossing = startOpen !== endOpen;
    const duration = crossing ? Math.abs(endOpen - startOpen) * 700
      : clamp(305 * Math.abs(page - target) ** .55, 115, 790);
    // Carry the release velocity into a monotone cubic, with no overshoot.
    const slope = target === startPage ? 0 : clamp(velocity * duration / (target - startPage), 0, 3);
    const fullArc = crossing && Math.abs(endOpen - startOpen) === 1;
    const start = performance.now();
    syncControls();
    function frame(now) {
      const t = reduced.matches ? 1 : clamp((now - start) / duration);
      const ease = t * t * (3 - 2 * t);
      page = mix(startPage, target, ease + slope * t * (1 - t) ** 2);
      openness = mix(startOpen, endOpen, fullArc ? t : ease);
      if (t === 1) {
        page = target;
        openness = endOpen;
      }
      draw();
      animation = t < 1 ? requestAnimationFrame(frame) : 0;
      if (t === 1 && queuedDirection) step(queuedDirection);
    }
    frame(start);
  }

  function goTo(index) {
    if (!openness) page = index;
    settle(index, true);
  }
  function toggleBook() {
    dismiss();
    settle(target, !opening);
  }
  function step(direction) {
    // Finish crossing the spine before changing the selected spread.
    // A second click while the back closes should reopen at the front.
    if (animation && openness !== Number(opening)) {
      queuedDirection = direction;
      return;
    }
    if (!opening) return goTo(direction > 0 ? 0 : target);
    const next = target + direction;
    if (next > last || next < 0) settle(target, false);
    else goTo(next);
  }

  function dismiss() {
    grid.hidden = options.hidden = true;
    for (const button of stage.querySelectorAll("[aria-expanded]")) button.setAttribute("aria-expanded", false);
    syncControls();
  }
  function filterGrid() {
    const term = search.value.trim().toLowerCase();
    let matches = 0;
    spreads.forEach(({thumb}, index) => {
      const match = !term || String(index + 1) === term || subjects[index].toLowerCase().includes(term);
      thumb.hidden = !match;
      if (match) matches++;
    });
    thumbnails.dataset.empty = !matches;
  }
  function showGrid(focusSearch) {
    const wasVisible = !grid.hidden;
    dismiss();
    if (wasVisible && !focusSearch) return;
    clearTimeout(intro);
    grid.hidden = false;
    find("[data-grid]").setAttribute("aria-expanded", true);
    search.value = "";
    filterGrid();
    grid.scrollTop = 0;
    syncControls();
    if (focusSearch) search.focus();
  }
  find("[data-grid]").onclick = () => showGrid(false);
  find("[data-find]").onclick = () => showGrid(true);
  search.oninput = filterGrid;
  search.onkeydown = event => {
    if (event.key === "Enter") thumbnails.querySelector("button:not([hidden])")?.click();
  };
  binding.onclick = () => {
    if (grid.hidden) return toggleBook();
    dismiss();
    goTo(target);
  };
  for (const button of stage.querySelectorAll("[data-menu], [data-more]")) {
    button.onclick = () => {
      const show = button.getAttribute("aria-expanded") !== "true";
      dismiss();
      options.hidden = !show;
      options.classList.toggle("from-bottom", button.hasAttribute("data-more"));
      button.setAttribute("aria-expanded", show);
    };
  }
  find("[data-first]").onclick = () => { dismiss(); goTo(0); };
  find("[data-last]").onclick = () => { dismiss(); goTo(last); };
  find("[data-close]").onclick = toggleBook;
  find("[data-next]").onclick = () => step(1);
  find("[data-previous]").onclick = () => step(-1);
  find("[data-share]").onclick = async () => {
    const url = new URL(location.href);
    url.searchParams.set("page", target + 1);
    try {
      await navigator.clipboard.writeText(url.href);
      status.textContent = "Page link copied";
    } catch {
      window.prompt("Copy page link", url.href);
    }
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => { status.textContent = ""; }, 1800);
  };
  stage.addEventListener("pointerdown", event => {
    if (!event.target.closest(".manifesto-options, [data-menu], [data-more]") && !options.hidden) dismiss();
  });

  // Capture the gesture until release, even when the pointer leaves the page.
  function separation() {
    const [a, b] = pointers.values();
    return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
  }
  scene.onpointerdown = event => {
    if (event.button !== 0 || pointers.size >= 2) return;
    scene.setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, event);
    stop();
    const bounds = scene.getBoundingClientRect();
    const x = (event.clientX - bounds.left) / bounds.width;
    gesture = {
      mode: pointers.size === 2 ? "pinch" : "tap",
      separation: pointers.size === 2 ? separation() : 0,
      x, width: bounds.width, height: bounds.height,
      startX: event.clientX, startY: event.clientY,
      startPage: page, startOpen: openness, velocity: 0
    };
  };
  scene.onpointermove = event => {
    const g = gesture;
    const prior = pointers.get(event.pointerId);
    if (!prior || !g) return;
    pointers.set(event.pointerId, event);
    if (g.mode === "pinch") {
      openness = clamp(g.startOpen + (separation() - g.separation) / (g.width * .28));
    } else {
      const dx = event.clientX - g.startX;
      const dy = event.clientY - g.startY;
      if (g.mode === "tap") {
        if (Math.hypot(dx, dy) < 5) return;
        if (Math.abs(dy) > Math.abs(dx)) g.mode = Math.abs(g.x - .5) < .19 ? "down" : "ignore";
        else g.mode = g.startOpen < 1 ? "open" : "turn";
      }
      if (g.mode === "down") openness = clamp(g.startOpen - dy / (g.height * .63));
      if (g.mode === "open") openness = clamp(g.startOpen + Math.abs(dx) / (g.width * .29));
      if (g.mode === "turn") {
        const travel = dx / (g.width * .4);
        const proposed = g.startPage - travel;
        page = clamp(proposed, 0, last);
        openness = clamp(1 - Math.abs(proposed - page) * .82);
        const elapsed = Math.max(1, event.timeStamp - prior.timeStamp);
        g.velocity = (prior.clientX - event.clientX) / elapsed;
      }
    }
    draw();
  };
  function release(event) {
    const g = gesture;
    const previous = pointers.get(event.pointerId);
    pointers.delete(event.pointerId);
    if (!g || !previous) return;
    gesture = null;
    pointers.clear();
    if (event.type !== "pointerup") return settle(target, opening);
    if (g.mode === "tap") {
      if (!opening || g.startOpen < 1) return goTo(target);
      return step(g.x < .5 ? -1 : 1);
    }
    if (g.mode === "turn") {
      const speed = event.timeStamp - previous.timeStamp < 85 ? g.velocity : 0;
      const velocity = speed / (g.width * .4);
      const destination = page + clamp(velocity * 120, -.52, .52);
      const boundary = page === last || page === 0;
      return settle(Math.round(destination), !boundary || openness > .74, velocity);
    }
    if (g.mode === "ignore") return settle(target, opening);
    const threshold = g.mode === "open" ? .24 : .76;
    settle(Math.round(page), openness > threshold);
  }
  scene.onpointerup = scene.onpointercancel = scene.onlostpointercapture = release;

  let gridStart = null;
  grid.onpointerdown = event => {
    gridStart = event.target === search ? null : event;
  };
  grid.onpointerup = event => {
    if (!gridStart) return;
    const dx = event.clientX - gridStart.clientX;
    const dy = event.clientY - gridStart.clientY;
    if (dx > 60 && dx > Math.abs(dy) * 2) {
      dismiss();
      settle(target, false);
    }
    gridStart = null;
  };
  function onKey(event) {
    if (event.key === "Escape") {
      if (!grid.hidden || !options.hidden) dismiss();
      else if (opening) settle(target, false);
      return;
    }
    if (!grid.hidden || event.target === search || pointers.size || event.altKey || event.metaKey || event.ctrlKey) return;
    if (event.key === "ArrowRight") step(1);
    else if (event.key === "ArrowLeft") step(-1);
    else if (event.key === "Home") goTo(0);
    else if (event.key === "End") goTo(last);
    else if (event.target === scene && ["Enter", " "].includes(event.key)) step(1);
    else return;
    event.preventDefault();
  }
  document.addEventListener("keydown", onKey);
  window.__portfolioPageHooks = window.__portfolioPageHooks || {};
  window.__portfolioPageHooks.active = {
    cleanup() {
      stop();
      clearTimeout(messageTimer);
      resize.disconnect();
      document.removeEventListener("keydown", onKey);
    }
  };

  const linkedPage = Number(new URL(location.href).searchParams.get("page"));
  draw();
  syncControls();
  if (Number.isInteger(linkedPage) && linkedPage >= 1 && linkedPage <= subjects.length) {
    goTo(linkedPage - 1);
  } else {
    intro = setTimeout(() => goTo(0), 470);
  }
})();


