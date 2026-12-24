{
  const $ = (s) => document.querySelector(s);
  const NS = "http://www.w3.org/2000/svg";
  const still = matchMedia("(prefers-reduced-motion: reduce)");

  /* Navigation */
  const nav = $(".top nav"), menu = $(".menu");
  const setMenu = (open) => { nav.classList.toggle("open", open); menu.setAttribute("aria-expanded", open); };
  menu.addEventListener("click", () => setMenu(!nav.classList.contains("open")));
  nav.addEventListener("click", (e) => { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && nav.classList.contains("open")) { setMenu(false); menu.focus(); }
  });
  const links = new Map([...nav.querySelectorAll("a")].map((a) => [a.hash.slice(1), a]));
  const spy = new IntersectionObserver((entries) => {
    for (const e of entries) {
      const a = links.get(e.target.id);
      if (!a) continue;
      if (e.isIntersecting) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
    }
  }, { rootMargin: "-45% 0px -54% 0px" });
  document.querySelectorAll("main > section[id]").forEach((s) => spy.observe(s));

  /* Publication filter */
  const filters = $(".filters");
  filters.hidden = false;
  filters.addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    filters.querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", x === b));
    document.querySelectorAll(".list > li").forEach((li) => { li.hidden = b.value !== "all" && li.dataset.kind !== b.value; });
  });

  /* Opening scene: drones carry the signal when the near tower is down. */
  const hero = $(".hero"), svg = $("#scene"), toggle = $("#tower"), note = $("#scene-text");
  const el = (parent, tag, attrs) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    parent.append(n);
    return n;
  };
  let towerUp = false, W = 0, H = 0, ground = 0, near, far, phones = [], drones = [], links2 = [], packets = [], nearG, nearWaves, frame = 0;

  const random = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const skyline = (seed, fill, min, max, step, windows) => {
    const r = random(seed);
    let d = "", lit = "";
    for (let x = -10; x < W + 10;) {
      const w = step * (0.6 + r() * 0.9), h = min + r() * r() * (max - min);
      d += `M${x} ${ground}v${-h}h${w}v${h}z`;
      if (windows) for (let y = ground - h + 10; y < ground - 12; y += 14)
        for (let u = x + 8; u < x + w - 8; u += 12) if (r() < 0.22) lit += `M${u} ${y}h4v6h-4z`;
      x += w + (r() < 0.3 ? step * 0.4 : 0);
    }
    el(svg, "path", { d, fill });
    if (lit) el(svg, "path", { d: lit, fill: "#ffd9ea", opacity: 0.75 });
  };

  const mast = (x, h, label, beside) => {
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
    el(g, "circle", { cx: x, cy: ground - h, r: 4, fill: "#ff9ccb", stroke: "none" });
    const t = el(svg, "text", { x: beside ? x - 32 : x, y: ground - h + (beside ? 5 : -34), fill: "#fff", "font-size": 14, "text-anchor": beside ? "end" : "middle", "font-family": "Instrument Sans, sans-serif" });
    t.textContent = label;
    return { x, y: ground - h, g, waves, t };
  };

  const build = () => {
    W = hero.clientWidth; H = hero.clientHeight;
    const small = innerWidth <= 900, bar = $(".scene-note").offsetHeight;
    ground = H - bar;
    svg.replaceChildren();
    svg.setAttribute("viewBox", `0 0 ${W} ${H}`);
    const top = small ? H - 440 : H * 0.1;
    const Y = (f) => top + f * (ground - top);

    skyline(71, "#ffffff1f", 60, small ? 130 : 210, 62, false);
    skyline(19, "#0a2a86", 24, small ? 70 : 104, 54, true);
    const layer = el(svg, "g", { fill: "none", stroke: "#ff9ccb", "stroke-width": 2, "stroke-dasharray": "2 7", "stroke-linecap": "round" });

    near = mast(W * (small ? 0.36 : 0.6), small ? 130 : 175, "");
    nearG = near.g; nearWaves = near.waves;
    far = mast(W * (small ? 0.87 : 0.94), small ? 160 : 220, small ? "" : "Tower in range", true);

    phones = (small ? [0.07, 0.22, 0.5, 0.67] : [0.36, 0.45, 0.53, 0.68, 0.78]).map((f) => {
      const x = W * f, y = ground - 14;
      el(svg, "rect", { x: x - 6, y: y - 10, width: 12, height: 21, rx: 3, fill: "#fff" });
      el(svg, "rect", { x: x - 3.5, y: y - 6, width: 7, height: 11, rx: 1, fill: "#c2136b" });
      return { x, y: y - 14 };
    });
    links2 = phones.map(() => el(layer, "path", {}));
    links2.push(el(layer, "path", {}));

    const spots = small ? [[0.14, 0.42], [0.42, 0.26], [0.66, 0.4]] : [[0.5, 0.5], [0.63, 0.26], [0.75, 0.46], [0.85, 0.28]];
    const old = drones;
    drones = spots.map(([fx, fy], i) => {
      const g = el(svg, "g", {}), s = small ? 0.85 : 1.15;
      const b = el(g, "g", { transform: `scale(${s})` });
      el(b, "path", { d: "M-24 -3H24M-24 -3v-6M24 -3v-6M-7 7l-5 8M7 7l5 8", stroke: "#fff", "stroke-width": 3, "stroke-linecap": "round", fill: "none" });
      el(b, "rect", { x: -12, y: -8, width: 24, height: 15, rx: 6, fill: "#fff" });
      el(b, "circle", { cx: 0, cy: 0, r: 3.5, fill: "#c2136b" });
      const rotors = [-24, 24].map((x) => el(b, "ellipse", { cx: x, cy: -10, rx: 14, ry: 2.2, fill: "#fff", opacity: 0.8 }));
      const d = { g, rotors, hx: W * fx, hy: Y(fy), px: W * (fx + (small ? 0 : 0.03)), py: Y(fy) - (ground - top) * 0.12, phase: i * 1.7 };
      const keep = old[i] && old.W === W && !still.matches;
      d.x = keep ? old[i].x : d.hx;
      d.y = keep ? old[i].y : d.hy;
      return d;
    });
    drones.W = W;
    packets = phones.map((_, i) => ({ t: i * 0.19, c: el(svg, "circle", { r: 4.5, fill: "#fff" }) }));
    showState();
    draw(performance.now());
  };

  const showState = () => {
    nearG.setAttribute("opacity", towerUp ? 1 : 0.45);
    nearWaves.setAttribute("opacity", towerUp ? 1 : 0);
    near.t.textContent = towerUp ? "Tower working" : "Tower down";
    toggle.textContent = towerUp ? "Take the tower down" : "Restore the tower";
    note.textContent = towerUp
      ? "The tower serves everyone, so the drones wait on standby."
      : "With the tower down, drones relay the signal. A simplified picture of my AURA-GreeN research.";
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

  const loop = (now) => { draw(now); frame = still.matches ? 0 : requestAnimationFrame(loop); };
  const start = () => { if (!frame) frame = requestAnimationFrame(loop); };
  const stop = () => { cancelAnimationFrame(frame); frame = 0; };
  toggle.addEventListener("click", () => { towerUp = !towerUp; showState(); if (still.matches) draw(0); });
  $(".scene-note").hidden = false;
  build();
  let seen = "";
  const size = new ResizeObserver(() => {
    const now = [hero.clientWidth, hero.clientHeight, $(".scene-note").offsetHeight].join();
    if (now !== seen) { seen = now; build(); }
  });
  size.observe(hero);
  size.observe($(".scene-note"));
  const view = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()));
  view.observe(hero);
  still.addEventListener("change", start);
}
