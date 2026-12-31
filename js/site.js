{
  const $ = (s) => document.querySelector(s);
  const NS = "http://www.w3.org/2000/svg";
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  /* The light round a button: strokes of falling length that share one head, so the tail fades through the brand colors */
  for (const button of document.querySelectorAll(".actions .second, #project .button")) {
    const aura = document.createElementNS(NS, "svg");
    aura.setAttribute("class", "aura"); aura.setAttribute("aria-hidden", "true");
    const tail = [[255, 246, 207], [255, 209, 23], [245, 163, 38], [235, 116, 52], [219, 50, 121], [177, 147, 200]], steps = 32;
    for (let i = steps; i > 0; i--) {
      const f = (i - 1) / (steps - 1), k = f * (tail.length - 1), n = Math.min(Math.floor(k), tail.length - 2);
      const color = tail[n].map((v, c) => Math.round(v + (tail[n + 1][c] - v) * (k - n)));
      const r = document.createElementNS(NS, "rect");
      r.setAttribute("pathLength", 100); r.setAttribute("rx", 24);
      r.setAttribute("stroke", `rgb(${color})`); r.setAttribute("stroke-opacity", (1 - f ** 1.5 * 0.92).toFixed(2));
      r.style.setProperty("--len", `${1 + f * 33}px`);
      aura.append(r);
    }
    button.append(aura);
  }

  /* Glows and cursors rest while their part of the page is off screen */
  const awake = new IntersectionObserver((list) => list.forEach((e) => e.target.classList.toggle("asleep", !e.isIntersecting)), { rootMargin: "80px" });
  document.querySelectorAll(".hero, .cards > *").forEach((part) => awake.observe(part));

  /* Email: the link works on its own; the second button copies the address */
  const email = $("#email"), copy = $("#copy-email"), said = $("#email-status");
  if (email && copy) {
    const address = email.href.replace("mailto:", ""), label = copy.textContent;
    let timer = 0;
    copy.hidden = false;
    copy.addEventListener("click", async () => {
      let done = true;
      try { await navigator.clipboard.writeText(address); } catch { done = false; }
      copy.textContent = done ? "Copied!" : address; // if copying is blocked, the address is there to select
      if (said) said.textContent = done ? "Email address copied" : `Copying is blocked. The address is ${address}`;
      clearTimeout(timer);
      if (done) timer = setTimeout(() => { copy.textContent = label; said && (said.textContent = ""); }, 2500);
    });
  }

  const wait = (ms) => new Promise((done) => setTimeout(done, ms));

  /* The name in the menu bar is typed, deleted and typed again. It waits while someone points at it, and stays whole without motion */
  const typed = $(".typed");
  if (typed) (async () => {
    const name = typed.textContent, box = $(".name"), rest = async (ms) => { await wait(ms); while (document.hidden || still.matches || box.matches(":hover, :focus-visible")) await wait(300); };
    still.addEventListener("change", () => { if (still.matches) typed.textContent = name; });
    const show = async (n, ms) => { if (!still.matches) typed.textContent = name.slice(0, n); await wait(ms); };
    for (await rest(1500); ; await rest(4500)) {
      for (let n = name.length - 1; n >= 0; n--) await show(n, 45);
      await wait(500);
      for (let n = 1; n <= name.length; n++) await show(n, 70 + Math.random() * 90);
    }
  })();

  /* About me is a zsh session that runs once: each command is typed letter by letter, then its text prints at once. The text stays in the
     page the whole time and is only transparent until its turn, so the card never changes size. */
  const zsh = $(".zsh");
  if (zsh) {
    const parts = [...zsh.querySelectorAll(".keys, .out")].map((node) => {
      const text = node.textContent, shown = document.createElement("span"), rest = document.createElement("span");
      rest.className = "rest"; node.replaceChildren(shown, rest);
      const show = (n) => { shown.textContent = text.slice(0, n); rest.textContent = text.slice(n); };
      return { node, text, show, slow: node.matches(".keys"), sign: node.matches(".keys") ? node.previousElementSibling : null };
    });
    const fill = (n) => parts.forEach((p) => { p.show(n); p.sign?.classList.toggle("rest", !n && p !== parts[0]); });
    const focusOn = (p) => parts.forEach((x) => x.node.classList.toggle("at", x === p));
    let inView = false;
    new IntersectionObserver(([e]) => { inView = e.isIntersecting; }, { rootMargin: "0px 0px -25% 0px" }).observe(zsh);
    const seenNow = async () => { while (!inView || document.hidden) await wait(150); };
    const finish = () => { fill(1e4); focusOn(parts[parts.length - 1]); };
    const run = async () => {
      fill(0); focusOn(parts[0]);
      await seenNow();
      await wait(700);
      for (const p of parts) {
        await seenNow();
        if (still.matches) return;
        if (p.slow) {
          focusOn(p); p.sign.classList.remove("rest");
          await wait(450);
          for (let n = 1; n <= p.text.length && !still.matches; n++) { await seenNow(); p.show(n); await wait(60 + Math.random() * 80); }
          await wait(350);
        } else { p.show(1e4); focusOn(null); await wait(1100); } // output prints at once, then the next prompt
      }
    };
    still.addEventListener("change", () => { if (still.matches) finish(); });
    if (still.matches) finish(); else run();
  }

  /* Experience: every bar shares one scale, from January of the first year to the end of this month */
  const month = (text) => { const [y, m] = text.split("-").map(Number); return y * 12 + m - 1; };
  const jobs = [...document.querySelectorAll(".jobs > li[data-start]")];
  if (jobs.length) {
    const today = new Date(), end = today.getFullYear() * 12 + today.getMonth() + 1;
    const from = Math.floor(Math.min(...jobs.map((li) => month(li.dataset.start))) / 12) * 12;
    const share = (months) => `${Math.max(0, months / (end - from) * 100).toFixed(1)}%`;
    for (const li of jobs) {
      const bar = li.querySelector(".span i"), ends = li.querySelectorAll(".ends span"), last = li.dataset.end === "now" ? end : month(li.dataset.end) + 1;
      bar?.style.setProperty("--a", share(month(li.dataset.start) - from));
      bar?.style.setProperty("--b", share(end - last));
      if (ends.length === 2) { ends[0].textContent = from / 12; ends[1].textContent = today.getFullYear(); }
    }
  }

  /* Navigation */
  const nav = $(".top nav"), menu = $(".menu");
  const setMenu = (open) => { nav.classList.toggle("open", open); menu.setAttribute("aria-expanded", open); };
  menu.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.classList.contains("open")) { setMenu(false); menu.focus(); }
  });
  document.addEventListener("pointerdown", (e) => { if (nav.classList.contains("open") && !e.target.closest(".bar")) setMenu(false); });
  /* The bar is one piece of glass: each pill is a lobe, and a circle that touches two neighbors makes the neck between them */
  const bar = $(".bar"), skin = $(".skin"), wide = matchMedia("(min-width: 1025px)"), outline = { lobes: [], necks: [] };
  const art = (parent, inside) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("aria-hidden", "true"); s.innerHTML = inside; parent.prepend(s); return s; };
  const shade = art(bar, '<defs><filter id="bar-blur" x="-10%" y="-100%" width="120%" height="400%"><feGaussianBlur stdDeviation="13"/></filter><mask id="bar-out" maskUnits="userSpaceOnUse" x="-60" y="-60" width="5000" height="260"><path fill="#fff" d="M-60-60h5000v260h-5000z"/><path class="cut-path" fill="#000"/></mask></defs><g mask="url(#bar-out)"><path class="cut-path" fill="#0b1426" fill-opacity=".6" transform="translate(0 14)" filter="url(#bar-blur)"/></g>');
  const rim = art(skin, '<defs><linearGradient id="bar-rim" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff" stop-opacity=".78"/><stop offset=".3" stop-color="#fff" stop-opacity=".2"/><stop offset=".66" stop-color="#fff" stop-opacity=".16"/><stop offset="1" stop-color="#fff" stop-opacity=".48"/></linearGradient></defs><path class="cut-path" fill="none" stroke="url(#bar-rim)" stroke-width="2.5"/>');
  const cutBar = () => {
    const box = bar.getBoundingClientRect(), neck = 13;
    const lobes = (wide.matches ? [$(".name"), $(".links"), $(".resume")] : [$(".name"), menu]).filter(Boolean).map((n) => { const r = n.getBoundingClientRect(); return { a: r.left - box.left, b: r.right - box.left }; });
    const r = box.height / 2, necks = [];
    if (!r || lobes.some((l) => l.b - l.a < 2 * r)) return;
    let top = `M${r} 0`, low = "";
    lobes.forEach((l, i) => {
      const next = lobes[i + 1];
      if (!next) { top += `H${l.b - r}A${r} ${r} 0 0 1 ${l.b - r} ${2 * r}`; low = `H${l.a + r}` + low; return; }
      const half = (next.a - l.b) / 2 + r, x = l.b - r + half;
      const f = (half * half + neck * neck - r * r) / (2 * (r - neck)), up = neck + f; // radius and height of the neck circle
      const dx = half * r / (r + f), dy = up * r / (r + f), x1 = l.b - r + dx, x2 = next.a + r - dx;
      necks.push({ x, x1, x2, up, f });
      top += `H${l.b - r}A${r} ${r} 0 0 1 ${x1} ${r - dy}A${f} ${f} 0 0 0 ${x2} ${r - dy}A${r} ${r} 0 0 1 ${next.a + r} 0`;
      low = `A${r} ${r} 0 0 1 ${x2} ${r + dy}A${f} ${f} 0 0 0 ${x1} ${r + dy}A${r} ${r} 0 0 1 ${l.b - r} ${2 * r}` + (i ? `H${l.a + r}` : `H${r}`) + low;
    });
    const d = `${top}${low}A${r} ${r} 0 0 1 ${r} 0Z`;
    Object.assign(outline, { lobes, necks });
    skin.style.clipPath = `path("${d}")`;
    [shade, rim].forEach((s) => s.querySelectorAll(".cut-path").forEach((p) => p.setAttribute("d", d)));
    bar.classList.add("cut");
  };
  const cutWatch = new ResizeObserver(cutBar);
  [bar, ...document.querySelectorAll(".bar .lobe")].forEach((n) => cutWatch.observe(n));
  const links = new Map([...nav.querySelectorAll('a[href^="#"]')].map((a) => [a.hash.slice(1), a]));
  const marked = [...document.querySelectorAll("main section[id]")].filter((x) => links.has(x.id));
  const spy = () => {
    const atBottom = scrollY + innerHeight >= document.documentElement.scrollHeight - 20;
    const now = atBottom ? marked[marked.length - 1] : marked.filter((x) => x.getBoundingClientRect().top < innerHeight * 0.45).pop();
    links.forEach((a, id) => { if (now && id === now.id) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current"); });
  };

  /* Publication filter */
  const filters = $(".filters");
  if (filters) filters.hidden = false;
  filters?.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    filters.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    const papers = [...document.querySelectorAll(".list:not(.picks) > li")];
    papers.forEach((li) => { li.hidden = b.value !== "all" && (b.value === "aerial" ? !("aerial" in li.dataset) : li.dataset.kind !== b.value); });
    const status = $("#pub-status");
    if (status) status.textContent = `Showing ${papers.filter((li) => !li.hidden).length} of ${papers.length} publications`;
  });

  /* Print: folded lists open for the paper copy, then go back to how they were */
  let folded = [];
  addEventListener("beforeprint", () => { folded = [...document.querySelectorAll("details:not([open])")]; folded.forEach((d) => { d.open = true; }); });
  addEventListener("afterprint", () => { folded.forEach((d) => { d.open = false; }); folded = []; });

  /* Opening scene: drones carry the signal when the near tower is down. */
  const sky = $(".sky"), svg = $("#scene"), note = $("#scene-text");
  const el = (parent, tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    parent.append(n);
    return n;
  };
  let world = null; // the 3D version, once it has loaded; the flat drawing is the fallback
  let towerUp = false, live = 1, air, W = 0, H = 0, ground = 0, near, far, phones = [], drones = [], links2 = [], packets = [], nearG, nearWaves, frame = 0;

  const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const skyline = (id, seed, fill, min, max, step, windows) => {
    const r = random(seed);
    let d = "", lit = "";
    for (let x = -10; x < W + 10;) {
      const w = step * (0.6 + r() * 0.9), h = min + r() * r() * (max - min);
      d += `M${x} ${ground}v${-h}h${w}v${h}z`;
      if (windows) for (let y = ground - h + 10; y < ground - 12; y += 14)
        for (let u = x + 8; u < x + w - 8; u += 12) if (r() < 0.22) lit += `M${u} ${y}h4v6h-4z`;
      x += w + (r() < 0.3 ? step * 0.4 : 0);
    }
    const g = el(svg, "g", { id });
    el(g, "path", { d, fill });
    if (lit) el(g, "path", { d: lit, fill: "#ffd96a", opacity: 0.75 });
  };

  const mast = (x, h) => {
    if (world) return { x, y: ground - h };
    const g = el(svg, "g", { stroke: "#fff", "stroke-width": 2.5, fill: "none", "stroke-linecap": "round" });
    let d = `M${x - 15} ${ground}L${x} ${ground - h}L${x + 15} ${ground}`;
    for (let i = 0; i < 5; i++) {
      const a = i / 5, b = (i + 1) / 5;
      d += `M${x - 15 * (1 - a)} ${ground - h * a}L${x + 15 * (1 - b)} ${ground - h * b}M${x + 15 * (1 - a)} ${ground - h * a}L${x - 15 * (1 - b)} ${ground - h * b}`;
    }
    el(g, "path", { d });
    const waves = el(g, "g", {});
    for (const q of [13, 23]) {
      const y = ground - h, k = q * 0.7;
      el(waves, "path", { d: `M${x - k} ${y - k}A${q} ${q} 0 0 0 ${x - k} ${y + k}M${x + k} ${y - k}A${q} ${q} 0 0 1 ${x + k} ${y + k}` });
    }
    el(g, "circle", { cx: x, cy: ground - h, r: 4, fill: "#bbed97", stroke: "none" });
    return { x, y: ground - h, g, waves };
  };

  /* The nearest tower is its own switch: its name tag is a power button, and the mast under it can be pressed too */
  const power = svg && document.createElement("button"), farSign = svg && document.createElement("p");
  if (power) {
    power.type = "button"; power.className = "tower fresh";
    power.innerHTML = '<span class="power"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M10 3v6.5M6 5.6a6 6 0 1 0 8 0"/></svg></span><span class="state"></span>';
    farSign.className = "tower far"; farSign.innerHTML = '<span class="lamp"></span>Tower in range';
    $(".hero").insertBefore(power, note); $(".hero").insertBefore(farSign, note);
  }
  const at = (node, x, y) => { node.style.left = `${x}px`; node.style.top = `${y - node.offsetHeight / 2}px`; };
  const placeSigns = () => {
    if (!power) return;
    const phone = innerWidth <= 640, edge = beside.matches ? W * 0.57 : 8, actions = $(".actions");
    farSign.hidden = innerWidth <= 900;
    const room = farSign.hidden ? W - 8 : far.x - 34 - farSign.offsetWidth - 12; // where the near sign has to end
    if (!farSign.hidden) at(farSign, far.x - 34 - farSign.offsetWidth, far.y);
    power.classList.remove("tight");
    power.classList.toggle("tight", phone || beside.matches || Math.max(edge, W * 0.478) + power.offsetWidth > room); // only the power sign fits
    const w = power.offsetWidth, tall = power.offsetHeight;
    let x = Math.max(edge, Math.min(near.x - w / 2, room - w)), y = near.y - 44;
    if (phone) y = ground - (ground - near.y) * 0.52; // on a phone it sits on the mast, clear of the drones
    const crowded = phone && y - tall / 2 < actions.offsetTop + actions.offsetHeight; // the smallest phones have no free sky, so it moves below the road
    power.classList.toggle("crowded", crowded);
    if (crowded) { x = actions.offsetLeft; y = $(".hero").offsetHeight - 42; }
    at(power, x, y);
    power.style.setProperty("--mast-x", `${near.x - x}px`); power.style.setProperty("--mast-h", `${crowded ? 0 : ground - y - tall / 2}px`);
  };

  const beside = matchMedia("(min-width: 641px) and (max-width: 900px) and (max-height: 740px)"); // small and wide: drones go right of the text
  const drone = (small) => {
    const g = el(air, "g", {}), b = el(g, "g", { transform: `scale(${small ? 0.85 : 1.15})` });
    el(b, "path", { d: "M-24 -3H24M-24 -3v-6M24 -3v-6M-7 7l-5 8M7 7l5 8", stroke: "#fff", "stroke-width": 3, "stroke-linecap": "round", fill: "none" });
    el(b, "rect", { x: -12, y: -8, width: 24, height: 15, rx: 6, fill: "#fff" });
    el(b, "circle", { cx: 0, cy: 0, r: 3.5, fill: "#589f25" });
    return [g, [-24, 24].map((x) => el(b, "ellipse", { cx: x, cy: -10, rx: 14, ry: 2.2, fill: "#fff", opacity: 0.8 }))];
  };
  const backdrop = (small) => {
    skyline("far-city", 71, "#ffffff1f", 60, small ? 100 : 210, 62, false);
    skyline("near-city", 19, "#46306a", 24, small ? 60 : 104, 54, true);
    el(svg, "rect", { x: 0, y: ground, width: W, height: H - ground, fill: "#33265c" });
    const mirror = el(svg, "g", { transform: `translate(0 ${2 * ground}) scale(1 -1)`, opacity: 0.55 });
    el(mirror, "use", { href: "#far-city" });
    el(mirror, "use", { href: "#near-city" });
    const wave = random(7);
    let ripples = "";
    for (let i = 0; i < W / 26; i++) {
      const x = wave() * W, y = ground + 8 + wave() * (H - ground - 14), w = 10 + wave() * 46;
      ripples += `M${x.toFixed(0)} ${y.toFixed(0)}h${w.toFixed(0)}`;
    }
    el(svg, "path", { d: ripples, stroke: "#ffb052", "stroke-width": 1.5, "stroke-linecap": "round", opacity: 0.45 });
    air = el(svg, "g", {});
    return el(air, "g", { fill: "none", stroke: "#bbed97", "stroke-width": 2, "stroke-dasharray": "2 7", "stroke-linecap": "round" });
  };
  const build = () => {
    if (!svg) return;
    W = sky.clientWidth; H = sky.clientHeight;
    const small = innerWidth <= 900, side = beside.matches;
    ground = Math.min(H, innerHeight) - (innerWidth <= 640 ? 68 : 80);
    svg.replaceChildren();
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const text = $(".actions");
    const top = side ? H * 0.16 : small ? Math.min(text ? text.offsetTop + text.offsetHeight + 24 : H * 0.3, ground - 84) : H * 0.1;
    const tall = (px) => Math.min(px, Math.max(84, (ground - top) * 0.62));
    const Y = (f) => top + f * (ground - top);

    const layer = world ? null : backdrop(small);

    near = mast(W * (side ? 0.62 : small ? 0.36 : 0.6), tall(small ? 118 : 175));
    nearG = near.g; nearWaves = near.waves;
    far = mast(W * (side ? 0.94 : small ? 0.87 : 0.905), tall(small ? 150 : 220));

    phones = (side ? [0.57, 0.7, 0.78, 0.86] : small ? [0.07, 0.22, 0.5, 0.67] : [0.44, 0.495, 0.55, 0.68, 0.78]).map((f) => {
      const x = W * f, y = ground - 14;
      if (world) return { x, y: y - 14 };
      el(svg, "path", { d: `M${x - 19} ${y + 8}v-7l8 -2 6 -7h12l8 7 5 2v7z`, fill: "#fff" });
      for (const w of [-10, 11]) el(svg, "circle", { cx: x + w, cy: y + 9, r: 4, fill: "#1f3156", stroke: "#fff", "stroke-width": 1.5 });
      return { x, y: y - 14 };
    });
    if (!world) links2 = [...phones, far].map(() => el(layer, "path", {})); // the last one joins the drones

    const spots = side ? [[0.69, 0.42], [0.8, 0.12], [0.91, 0.36]] : small ? [[0.14, 0.34], [0.42, 0.12], [0.66, 0.32]] : [[0.5, 0.5], [0.63, 0.26], [0.74, 0.46], [0.83, 0.28]];
    const old = drones;
    drones = spots.map(([fx, fy], i) => {
      const [g, rotors] = world ? [] : drone(small);
      const d = { g, rotors, hx: W * fx, hy: Y(fy), px: W * (fx + (small ? 0 : 0.03)), py: Y(fy) - (ground - top) * 0.12, phase: i * 1.7 };
      const keep = old[i] && old.W === W && !still.matches;
      d.x = keep ? old[i].x : d.hx;
      d.y = keep ? old[i].y : d.hy;
      return d;
    });
    drones.W = W;
    if (!world) packets = phones.map((_, i) => ({ t: i * 0.19, c: el(air, "circle", { r: 4.5, fill: "#fff" }) }));
    world?.layout(plan());
    showState();
    onScroll();
    draw(performance.now());
  };
  const plan = () => ({ W, H, ground, small: innerWidth <= 900, near, far, phones, drones });

  const showState = () => {
    nearG?.setAttribute("opacity", towerUp ? 1 : 0.45);
    nearWaves?.setAttribute("opacity", towerUp ? 1 : 0);
    if (power) {
      const words = towerUp ? "Tower up" : "Tower down";
      power.classList.toggle("up", towerUp);
      power.lastChild.textContent = words;
      power.setAttribute("aria-label", `${words}. ${towerUp ? "Take it down" : "Bring it back up"}`);
    }
    if (note) note.textContent = `${towerUp ? "The tower is up and carries the signal." : "The tower is down, so drones relay the signal."} This is an illustration of my research.`;
    placeSigns();
  };

  /* The drones fade while the cards are read and come back at the end of the page. */
  let shown = 1;
  const onScroll = () => {
    spy();
    const end = document.documentElement.scrollHeight - innerHeight - scrollY;
    live = Math.max(0, Math.min(1, Math.max(1.35 - scrollY / (innerHeight * 0.55), 1.2 - end / (innerHeight * 0.4))));
    if (still.matches) { // no fading: the drones are either there or not, and one new frame shows it
      const before = shown;
      live = shown = live > 0.5 ? 1 : 0;
      if (shown !== before) draw(0);
    }
    air?.setAttribute("opacity", live.toFixed(2));
    sky.classList.toggle("live", live > 0);
    [power, farSign].forEach((sign) => sign?.classList.toggle("away", scrollY > innerHeight * 0.6)); // nobody should tab to a button behind the cards
    if (live > 0) start(); else if (frame) { stop(); draw(performance.now()); } // the last frame clears the drones
  };

  const pathOf = (pts) => "M" + pts.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("L");
  const along = (pts, t) => {
    const seg = pts.slice(1).map((p, i) => Math.hypot(p.x - pts[i].x, p.y - pts[i].y));
    let left = t * seg.reduce((a, b) => a + b, 0);
    for (let i = 0; i < seg.length; i++) {
      if (left <= seg[i]) { const k = left / seg[i]; return { x: pts[i].x + (pts[i + 1].x - pts[i].x) * k, y: pts[i].y + (pts[i + 1].y - pts[i].y) * k }; }
      left -= seg[i];
    }
    return pts[pts.length - 1];
  };

  const draw = (now) => {
    if (!svg) return;
    if (world) {
      try { world.draw(now, { towerUp, live, still: still.matches, scroll: Math.min(1, scrollY / innerHeight) }); } catch { flat(); }
      return;
    }
    const s = now / 1000, move = !still.matches;
    drones.forEach((d) => {
      const drift = towerUp ? 6 : 1;
      const tx = (towerUp ? d.px : d.hx) + (move ? Math.sin(s * 0.42 + d.phase) * W * 0.022 : 0);
      const ty = (towerUp ? d.py : d.hy) + (move ? Math.sin(s * 0.9 + d.phase * 2) * (6 + drift) : 0);
      const k = move ? 0.05 : 1;
      const dx = (tx - d.x) * k;
      d.x += dx; d.y += (ty - d.y) * k;
      d.g.setAttribute("transform", `translate(${d.x.toFixed(1)} ${d.y.toFixed(1)}) rotate(${Math.max(-10, Math.min(10, dx * 5)).toFixed(1)})`);
      d.g.setAttribute("opacity", towerUp ? 0.6 : 1);
      if (move) d.rotors.forEach((r, i) => r.setAttribute("rx", 9 + 5 * Math.abs(Math.sin(s * 23 + i))));
    });
    const routes = phones.map((p) => {
      if (towerUp) return [near, p];
      let best = 0;
      drones.forEach((d, i) => { if (Math.hypot(d.x - p.x, d.y - p.y) < Math.hypot(drones[best].x - p.x, drones[best].y - p.y)) best = i; });
      return [far, ...drones.slice(best).reverse(), p];
    });
    routes.forEach((r, i) => links2[i].setAttribute("d", pathOf(r.slice(-2))));
    links2[phones.length].setAttribute("d", towerUp ? "" : pathOf([...drones, far]));
    packets.forEach((k, i) => {
      if (move) k.t = (k.t + (towerUp ? 0.009 : 0.0045)) % 1;
      const p = along(routes[i], k.t);
      k.c.setAttribute("cx", p.x.toFixed(1)); k.c.setAttribute("cy", p.y.toFixed(1));
    });
  };

  let drawn = 0;
  const loop = (now) => { if (now - drawn > 10) { drawn = now; draw(now); } frame = still.matches ? 0 : requestAnimationFrame(loop); };
  const start = () => { if (!frame && !still.matches) frame = requestAnimationFrame(loop); };
  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  power?.addEventListener("click", () => {
    towerUp = !towerUp;
    power.classList.remove("fresh"); // it stops asking for attention once it has been used
    showState();
    if (still.matches) draw(0);
  });
  const dot = random(23), stars = $(".stars");
  for (let i = 0; i < 90; i++) el(stars, "circle", { cx: `${dot() * 100}%`, cy: `${dot() * 100}%`, r: 0.5 + dot() * 1, fill: "#dcebf8", opacity: 0.3 + dot() * 0.6 });
  build();
  let seen = "";
  new ResizeObserver(() => { 
    const now = [sky.clientWidth, sky.clientHeight].join();
    if (now !== seen) { seen = now; build(); }
  }).observe(sky);
  document.fonts?.ready.then(build); // the text above the drones has its final height

  /* The 3D city loads after the page is drawn, and not at all when the visitor saves data */
  const flat = () => { world?.canvas.remove(); world = null; svg.classList.remove("labels"); build(); };
  const load = () => {
    for (const file of ["three.module.js", "three.core.js"]) { // fetched side by side, not one after the other
      const hint = document.createElement("link");
      hint.rel = "modulepreload"; hint.href = `js/vendor/${file}`; document.head.append(hint);
    }
    return import("./scene3d.js").then(async ({ create }) => {
      const made = await create({ before: svg });
      made.theme(); made.layout(plan());
      await made.show();
      made.canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); if (world) flat(); });
      world = made;
      const recolor = () => { if (world) { world.theme(); draw(performance.now()); } };
      matchMedia("(prefers-color-scheme: dark)").addEventListener("change", recolor);
      new MutationObserver(recolor).observe(document.documentElement, { attributeFilter: ["data-theme"] });
      world.layout(plan());
      draw(performance.now());
      svg.classList.add("labels"); // from here the flat drawing is hidden
    }).catch(() => { if (world) flat(); });
  };
  if (svg && !navigator.connection?.saveData) {
    if ("requestIdleCallback" in window) requestIdleCallback(load, { timeout: 2000 }); else setTimeout(load, 300);
  }

  /* Bends what shows through the edge of a glass surface. Only Chromium can use an
     SVG filter as a backdrop; other browsers keep the plain blur from the stylesheet. */
  const chromium = navigator.userAgentData?.brands.some((b) => b.brand === "Chromium");
  const calm = matchMedia("(prefers-reduced-transparency: reduce), (prefers-contrast: more)");
  if (chromium && !calm.matches && matchMedia("(pointer: fine)").matches) {
    const defs = el(document.body, "svg", { width: 0, height: 0, "aria-hidden": "true", style: "position:absolute" });
    /* how much the glass bends at a point of the bar, and which way is out */
    const barEdge = (x, y, r, rim) => {
      const side = y < 0 ? -1 : 1, neck = outline.necks.find((n) => x > n.x1 && x < n.x2);
      if (neck) {
        const vx = neck.x - x, vy = side * neck.up - y, far = Math.hypot(vx, vy);
        return [Math.max(0, 1 - Math.max(far - neck.f, 0) / rim) ** 2, vx / far, vy / far];
      }
      const l = outline.lobes.find((o) => x <= o.b) || outline.lobes[outline.lobes.length - 1];
      const vx = x - Math.min(Math.max(x, l.a + r), l.b - r), far = Math.hypot(vx, y) || 1;
      return [Math.max(0, 1 - Math.max(r - far, 0) / rim) ** 2, vx / far, y / far];
    };
    const lens = (node, id, blur, strength) => {
      const w = node.offsetWidth, h = node.offsetHeight;
      if (!w || !h) return;
      const radius = Math.min(parseFloat(getComputedStyle(node).borderTopLeftRadius) || 0, h / 2), rim = Math.min(26, h / 2);
      const c = document.createElement("canvas");
      c.width = w; c.height = h;
      const g = c.getContext("2d"), image = g.createImageData(w, h);
      for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
        const px = x + 0.5 - w / 2, py = y + 0.5 - h / 2;
        const qx = Math.abs(px) - w / 2 + radius, qy = Math.abs(py) - h / 2 + radius;
        const ox = Math.max(qx, 0), oy = Math.max(qy, 0), out = Math.hypot(ox, oy);
        const depth = radius - out - Math.min(Math.max(qx, qy), 0);
        let bend = Math.max(0, 1 - Math.max(depth, 0) / rim) ** 2;
        let nx = (out ? ox / out : qx > qy ? 1 : 0) * Math.sign(px), ny = (out ? oy / out : qx > qy ? 0 : 1) * Math.sign(py);
        if (node === skin && outline.lobes.length) [bend, nx, ny] = barEdge(x + 0.5, py, h / 2, rim);
        image.data[i] = 128 - 127 * bend * nx;
        image.data[i + 1] = 128 - 127 * bend * ny;
        image.data[i + 2] = 128;
        image.data[i + 3] = 255;
      }
      g.putImageData(image, 0, 0);
      defs.querySelector("#" + id)?.remove();
      const f = el(defs, "filter", { id, x: 0, y: 0, width: w, height: h, filterUnits: "userSpaceOnUse", primitiveUnits: "userSpaceOnUse", "color-interpolation-filters": "sRGB" });
      el(f, "feGaussianBlur", { in: "SourceGraphic", stdDeviation: blur, result: "soft" });
      el(f, "feImage", { href: c.toDataURL(), x: 0, y: 0, width: w, height: h, result: "map", preserveAspectRatio: "none" });
      el(f, "feDisplacementMap", { in: "soft", in2: "map", scale: strength, xChannelSelector: "R", yChannelSelector: "G" });
      node.style.backdropFilter = `url(#${id}) saturate(1.6)`;
    };
    const lenses = new Map([[skin, ["lens-nav", 9, 70]]]);
    const due = new Set(); // at most one redraw per frame while the window is being resized
    const fit = new ResizeObserver((entries) => {
      if (!due.size) requestAnimationFrame(() => { due.forEach((node) => lens(node, ...lenses.get(node))); due.clear(); });
      entries.forEach((e) => due.add(lenses.has(e.target) ? e.target : skin));
    });
    lenses.forEach((_, node) => node && fit.observe(node));
    document.querySelectorAll(".bar .lobe").forEach((n) => fit.observe(n)); // the necks move when a pill changes width
  }
  addEventListener("scroll", onScroll, { passive: true });
  still.addEventListener("change", onScroll);
}
