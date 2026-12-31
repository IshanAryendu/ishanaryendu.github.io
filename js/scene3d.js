/* The opening scene in 3D. site.js decides where things go in pixels; this file draws them.
   One unit is 10 pixels at z = 0, which is the shoreline. The view is a window onto the city:
   when the camera moves, z = 0 stays still, so nothing drifts over the text. */
import * as T from "./vendor/three.module.js";

const U = 10, D = 120, EYE = 13;
const themes = {
  light: { fog: "#4a90cc", low: "#1d3561", mid: "#3d6296", high: "#7d9fc9", glass: "#a9d4f5", lit: "#ffe9b8", glow: 0.16, sun: 1.0, key: 3.4, fill: 1.5, water: "#23477f", sheen: "#8cc8f0", land: "#2a4677", metal: "#eef4fb" },
  dark: { fog: "#28497c", low: "#0c1528", mid: "#1c2f52", high: "#33507f", glass: "#3a62a0", lit: "#ffd48a", glow: 0.42, sun: 0.45, key: 1.7, fill: 0.9, water: "#0e1a33", sheen: "#3b69a8", land: "#111d36", metal: "#dbe6f5" }
};
const GREEN = "#bbed97";

const randomFrom = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* Joins shapes into one mesh, so each drone or tower costs a few draws */
const merge = (parts) => {
  const pos = [], nor = [];
  for (const p of parts) {
    const g = p.index ? p.toNonIndexed() : p;
    pos.push(g.attributes.position.array); nor.push(g.attributes.normal.array);
  }
  const join = (list) => { const out = new Float32Array(list.reduce((n, a) => n + a.length, 0)); let at = 0; for (const a of list) { out.set(a, at); at += a.length; } return out; };
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(join(pos), 3));
  g.setAttribute("normal", new T.BufferAttribute(join(nor), 3));
  return g;
};
const up = new T.Vector3(0, 1, 0);
const rod = (a, b, r1, r2 = r1, sides = 6) => {
  const from = new T.Vector3(...a), to = new T.Vector3(...b), way = to.clone().sub(from);
  const g = new T.CylinderGeometry(r2, r1, way.length(), sides);
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, way.normalize()));
  const m = from.add(to).multiplyScalar(0.5);
  return g.translate(m.x, m.y, m.z);
};
const block = (w, h, d, x, y, z) => new T.BoxGeometry(w, h, d).translate(x, y, z);

const fogPart = `
  float haze = 1.0 - exp(-max(vDepth - 118.0, 0.0) * 0.0062);
  color = mix(color, fog, haze);`;

export const create = ({ sky, before }) => {
  const canvas = document.createElement("canvas");
  canvas.className = "world";
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: !/[?&]soft/.test(location.search) });
  renderer.toneMapping = T.NoToneMapping;
  let ratio = Math.min(devicePixelRatio, innerWidth <= 900 ? 1.75 : 2);
  renderer.setPixelRatio(ratio);
  before.before(canvas);

  const scene = new T.Scene(), root = new T.Group(), camera = new T.PerspectiveCamera(30, 1, 1, 900);
  scene.add(root);
  const tone = { fog: { value: new T.Color() }, low: { value: new T.Color() }, mid: { value: new T.Color() }, high: { value: new T.Color() }, glass: { value: new T.Color() }, lit: { value: new T.Color() }, glow: { value: 0 }, sun: { value: 1 }, water: { value: new T.Color() }, sheen: { value: new T.Color() }, time: { value: 0 } };

  /* Light, and a small sky for the metal to reflect */
  const key = new T.DirectionalLight("#fff4df", 3), fill = new T.HemisphereLight("#cfe6ff", "#22406f", 1.4);
  key.position.set(-60, 90, 80);
  root.add(key, key.target, fill);
  const room = new T.Scene();
  room.add(new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.ShaderMaterial({
    side: T.BackSide,
    vertexShader: "varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec3 p; void main(){ vec3 c = mix(vec3(.05,.1,.2), vec3(.35,.6,.95), smoothstep(-.2,.6,p.y)); c += vec3(6.,5.4,4.4) * smoothstep(.93,.99,dot(p, normalize(vec3(-.5,.7,.6)))); c += vec3(1.2) * smoothstep(.75,1.,p.y); gl_FragColor = vec4(c, 1.); }"
  })));
  const pm = new T.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(room, 0.03).texture;
  pm.dispose();

  /* City: one box shape, drawn a few hundred times, with windows made in the shader */
  const cityMat = new T.ShaderMaterial({
    uniforms: tone,
    vertexShader: `
      attribute vec3 seed; varying vec3 vP, vN, vS, vV; varying float vDepth, vTop;
      void main() {
        vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vP = position * size; vN = normal; vS = seed; vTop = size.y;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vec4 e = viewMatrix * w; vDepth = -e.z;
        vV = (instanceMatrix * vec4(position, 1.0)).xyz;
        gl_Position = projectionMatrix * e;
      }`,
    fragmentShader: `
      uniform vec3 fog, low, mid, high, glass, lit; uniform float glow, sun, time;
      varying vec3 vP, vN, vS, vV; varying float vDepth, vTop;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      void main() {
        vec3 n = normalize(vN);
        float key = max(dot(n, normalize(vec3(-0.86, 0.5, 0.2))), 0.0);
        vec3 wall = mix(mid, high, vS.x * 0.55);
        vec3 color = wall * (0.55 + 0.75 * key * sun + 0.18 * n.y);
        if (n.y < 0.5) {
          vec2 q = vec2(abs(n.x) > 0.5 ? vP.z : vP.x, vP.y + vTop * 0.5);
          vec2 cell = vec2(0.85 + vS.y * 0.7, 1.25 + vS.z * 0.45), c = q / cell, f = fract(c), id = floor(c);
          vec2 aa = fwidth(c) * 0.75;
          vec2 lo = vec2(vS.y > 0.6 ? 0.06 : 0.22, 0.24), hi = vec2(vS.y > 0.6 ? 0.94 : 0.78, 0.8);
          vec2 m = smoothstep(lo - aa, lo + aa, f) * (1.0 - smoothstep(hi - aa, hi + aa, f));
          float pane = m.x * m.y * step(q.y, vTop - 0.7);
          float far = clamp(max(aa.x, aa.y) * 1.6 - 0.25, 0.0, 1.0);
          pane = mix(pane, 0.33, far);
          float h = hash(id + vS.xy * 91.0 + n.xz * 17.0);
          float on = smoothstep(1.0 - glow, 1.0 - glow + 0.05, fract(h + 0.03 * sin(time * 0.25 + h * 40.0)));
          on = mix(on, glow * 0.8, far);
          vec3 toEye = normalize(cameraPosition - vV);
          float shine = pow(1.0 - abs(dot(toEye, n)), 2.0) * 0.6 + 0.22 * hash(id.yy + vS.zx * 7.0);
          vec3 windowColor = mix(low * 0.9, glass, clamp(shine + 0.2 * (vP.y / vTop + 0.5), 0.0, 0.8));
          color = mix(color, mix(windowColor, lit, on * 0.9), pane);
        }
        color *= mix(0.6, 1.0, smoothstep(0.0, 9.0, vV.y));
        ${fogPart}
        gl_FragColor = vec4(color, 1.0);
        #include <colorspace_fragment>
      }`
  });
  /* The street grid sits at an angle, so two sides of every building face the viewer */
  const r = randomFrom(71), boxes = [], TURN = 0.52, cos = Math.cos(TURN), sin = Math.sin(TURN);
  const add = (x, y, z, w, h, d, s) => boxes.push([x, y + h / 2, z, w, h, d, s]);
  for (let a = -330; a < 330; a += 15) for (let b = -330; b < 330; b += 14) {
    const w = 7 + r() * 5, d = 7 + r() * 4, s = [r(), r(), r()], e = [r(), r(), r(), r(), r()];
    const x = a * cos + b * sin, z = -150 - a * sin + b * cos, reach = (w * sin + d * cos) / 2;
    if (z + reach > -8 || z < -330 || Math.abs(x) > 85 - z * 0.75 || e[0] < 0.07) continue;
    const deep = -z / 17, right = T.MathUtils.smoothstep(x * D / (D - z), -14, 30);
    const h = 3 + deep * (0.3 + 0.5 * right) + e[1] * e[1] * (6 + deep * 2.6) * (0.3 + 0.8 * right);
    add(x, 0, z, w, h, d, s);
    if (h > 13 && e[2] < 0.75) add(x, h, z, w * 0.64, h * (0.12 + e[3] * 0.22), d * 0.64, s);
    else if (e[2] < 0.7) add(x + (e[3] - 0.5) * 2.5, h, z + (e[4] - 0.5) * 2, w * 0.26, 0.7 + e[4], d * 0.3, s);
    if (h > 19 && e[4] < 0.45) add(x, h, z, 0.22, h * 0.3 + 5, 0.22, s);
  }
  const boxShape = new T.BoxGeometry(1, 1, 1);
  boxShape.setAttribute("seed", new T.InstancedBufferAttribute(new Float32Array(boxes.flatMap((b) => b[6])), 3));
  const city = new T.InstancedMesh(boxShape, cityMat, boxes.length), mat4 = new T.Matrix4();
  boxes.forEach(([x, y, z, w, h, d], i) => city.setMatrixAt(i, mat4.makeRotationY(TURN).scale(new T.Vector3(w, h, d)).setPosition(x, y, z)));
  city.frustumCulled = false;
  root.add(city);

  /* Land, the waterfront road and its traffic */
  const landMat = new T.ShaderMaterial({
    uniforms: { ...tone, land: { value: new T.Color() } },
    vertexShader: "varying float vDepth; varying vec3 vN; void main(){ vN = normal; vec4 e = modelViewMatrix * vec4(position,1.); vDepth = -e.z; gl_Position = projectionMatrix * e; }",
    fragmentShader: `uniform vec3 fog, land; varying float vDepth; varying vec3 vN; void main(){ vec3 color = land * (vN.y > .5 ? 1.25 : .7); ${fogPart} gl_FragColor = vec4(color,1.);\n#include <colorspace_fragment>\n}`
  });
  const land = new T.Mesh(merge([block(1400, 1, 420, 0, -0.1, -210), block(1400, 0.5, 0.35, 0, 0.55, -0.4)]), landMat);
  root.add(land);
  const cars = [...Array(46)].map((_, i) => ({ x: r() * 360 - 180, v: (i % 2 ? 1 : -1) * (5 + r() * 5), z: i % 2 ? -3.4 : -5.4 }));
  const carShape = new T.BufferGeometry();
  carShape.setAttribute("position", new T.BufferAttribute(new Float32Array(cars.length * 3), 3));
  carShape.setAttribute("color", new T.BufferAttribute(new Float32Array(cars.flatMap((c) => (c.v > 0 ? [1, 0.93, 0.75] : [1, 0.32, 0.25]))), 3));

  const halo = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "#fff"); g.addColorStop(0.18, "#ffffffd0"); g.addColorStop(0.45, "#ffffff38"); g.addColorStop(1, "#ffffff00");
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(c);
  })();
  const traffic = new T.Points(carShape, new T.PointsMaterial({ map: halo, size: 1.5, vertexColors: true, transparent: true, depthWrite: false }));
  traffic.frustumCulled = false;
  root.add(traffic);
  const spark = (parent, color, size) => {
    const s = new T.Sprite(new T.SpriteMaterial({ map: halo, color, transparent: true, depthWrite: false }));
    s.scale.setScalar(size); parent.add(s);
    return s;
  };

  /* Towers: steel lattice masts, 22 units tall before scaling */
  const mastShape = (() => {
    const parts = [], half = (y) => 2.1 - 1.7 * (y / 20), sides = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
    const at = (i, y) => [sides[i % 4][0] * half(y), y, sides[i % 4][1] * half(y)];
    const levels = [0, 3.6, 7, 10, 12.7, 15.1, 17.2, 18.8, 20];
    for (let i = 0; i < 4; i++) {
      parts.push(rod(at(i, 0), at(i, 20), 0.17, 0.12));
      for (let k = 0; k < levels.length - 1; k++) {
        parts.push(rod(at(i, levels[k]), at(i + 1, levels[k + 1]), 0.065), rod(at(i + 1, levels[k]), at(i, levels[k + 1]), 0.065), rod(at(i, levels[k + 1]), at(i + 1, levels[k + 1]), 0.075));
      }
    }
    parts.push(rod([0, 19.6, 0], [0, 22, 0], 0.09), block(1.7, 0.14, 1.7, 0, 19.9, 0));
    return merge(parts);
  })();
  const panelShape = merge([0, 1, 2].flatMap((i) => [-0.42, 0.42].map((o) => new T.BoxGeometry(0.5, 2.5, 0.22).translate(o * 1.4, 18.2, 1.25).rotateY(i * 2.094 + 0.35)))
    .concat([new T.CylinderGeometry(0.85, 0.7, 0.4, 24).rotateX(Math.PI / 2).translate(0.2, 14, 1.2), new T.CylinderGeometry(0.6, 0.5, 0.35, 24).rotateX(Math.PI / 2).translate(-0.5, 11.6, 1.45)]));
  const makeTower = () => {
    const g = new T.Group();
    const steel = new T.MeshStandardMaterial({ color: "#e8eff8", metalness: 0.45, roughness: 0.42 }), white = new T.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35 });
    g.add(new T.Mesh(mastShape, steel), new T.Mesh(panelShape, white));
    const lamp = spark(g, GREEN, 3); lamp.position.y = 22.1;
    const rings = [0, 1, 2].map(() => {
      const m = new T.Mesh(new T.RingGeometry(0.955, 1, 64), new T.MeshBasicMaterial({ color: "#ffffff", transparent: true, side: T.DoubleSide, depthWrite: false }));
      m.position.y = 21.6; g.add(m);
      return m;
    });
    root.add(g);
    return { g, steel, white, lamp, rings, on: 1 };
  };
  const near = makeTower(), far = makeTower();

  /* Drones: a quadcopter with a shell, folding arms, motors, legs and a camera */
  const shell = (() => {
    const s = new T.Shape(), a = 1.25, b = 0.78, k = 0.5;
    s.moveTo(-a + k, -b).lineTo(a - k, -b).quadraticCurveTo(a, -b, a, -b + k).lineTo(a, b - k).quadraticCurveTo(a, b, a - k, b).lineTo(-a + k, b).quadraticCurveTo(-a, b, -a, b - k).lineTo(-a, -b + k).quadraticCurveTo(-a, -b, -a + k, -b);
    const base = new T.ExtrudeGeometry(s, { depth: 0.34, bevelEnabled: true, bevelThickness: 0.2, bevelSize: 0.2, bevelSegments: 5, curveSegments: 10 }).rotateX(-Math.PI / 2).translate(0, -0.1, 0);
    return merge([base, new T.SphereGeometry(1, 28, 14).scale(1.05, 0.42, 0.66).translate(-0.1, 0.42, 0)]);
  })();
  const tips = [[2.5, 2.35], [2.5, -2.35], [-2.5, 2.35], [-2.5, -2.35]];
  const frameShape = merge(tips.flatMap(([x, z]) => [rod([x * 0.36, 0.12, z * 0.25], [x, 0.36, z], 0.24, 0.15, 10)]));
  const darkShape = merge(tips.flatMap(([x, z]) => [
    new T.CylinderGeometry(0.31, 0.34, 0.56, 18).translate(x, 0.52, z), new T.CylinderGeometry(0.1, 0.1, 0.3, 10).translate(x, 0.88, z),
    rod([x, 0.3, z], [x * 1.04, -0.75, z * 1.04], 0.11, 0.07, 8)
  ]).concat([new T.SphereGeometry(0.42, 20, 14).translate(1.35, -0.42, 0), block(0.5, 0.2, 0.7, 1.05, -0.22, 0), new T.CylinderGeometry(0.2, 0.24, 0.24, 18).rotateZ(-Math.PI / 2).translate(1.76, -0.44, 0)]));
  const bladeShape = merge([block(1.45, 0.035, 0.2, 0.74, 0, 0.03), block(1.45, 0.035, 0.2, -0.74, 0, -0.03)]);
  const discShape = new T.RingGeometry(0.12, 1.52, 48).rotateX(-Math.PI / 2);
  const discMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: "varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: "varying vec3 p; void main(){ float r = length(p.xz) / 1.52; float a = .13 + .3 * smoothstep(.86,.97,r) * (1. - smoothstep(.985,1.,r)); gl_FragColor = vec4(.92,.97,1.,a); }"
  });
  const white = new T.MeshPhysicalMaterial({ color: "#f7fafe", roughness: 0.3, metalness: 0.05, clearcoat: 0.7, clearcoatRoughness: 0.2 });
  const grey = new T.MeshStandardMaterial({ color: "#c3cfdf", roughness: 0.4, metalness: 0.4 });
  const black = new T.MeshStandardMaterial({ color: "#1b2436", roughness: 0.32, metalness: 0.45 });
  const makeDrone = (i) => {
    const g = new T.Group(), body = new T.Group();
    body.add(new T.Mesh(shell, white), new T.Mesh(frameShape, grey), new T.Mesh(darkShape, black));
    const props = tips.map(([x, z], n) => {
      const p = new T.Group(); p.position.set(x, 1, z); p.rotation.y = n * 1.1 + i;
      p.add(new T.Mesh(bladeShape, black), new T.Mesh(discShape, discMat)); body.add(p);
      return p;
    });
    const lights = [[2.62, 0.18, 2.45, GREEN], [2.62, 0.18, -2.45, GREEN], [-2.62, 0.18, 2.45, "#ff6a5e"], [-2.62, 0.18, -2.45, "#ff6a5e"]].map(([x, y, z, c]) => { const s = spark(body, c, 1.1); s.position.set(x, y, z); return s; });
    g.add(body); root.add(g);
    return { g, body, props, lights, at: new T.Vector3(), way: new T.Vector3(), yaw: [-0.75, -2.35, -0.55, -2.6][i], z: [6, -20, 10, -12][i], fresh: true };
  };
  let drones = [], phones = [], links = [], packets = [];

  /* Links: thin beams with pulses that travel towards the phones */
  const beamShape = new T.CylinderGeometry(1, 1, 1, 8, 1, true).translate(0, 0.5, 0);
  const makeBeam = () => {
    const m = new T.Mesh(beamShape, new T.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { time: tone.time, len: { value: 1 }, alpha: { value: 1 }, tint: { value: new T.Color("#c4f5a0") } },
      vertexShader: "varying float y; void main(){ y = position.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
      fragmentShader: "uniform float time,len,alpha; uniform vec3 tint; varying float y; void main(){ float d = y * len; float dash = fract(d / 1.5 - time * 1.6); float a = .16 + .78 * smoothstep(.0,.18,dash) * (1. - smoothstep(.42,.6,dash)); gl_FragColor = vec4(tint, a * alpha);\n#include <colorspace_fragment>\n}"
    }));
    m.frustumCulled = false; root.add(m);
    return m;
  };
  const way = new T.Vector3();
  const setBeam = (m, a, b, alpha) => {
    way.copy(b).sub(a); const n = way.length();
    m.visible = alpha > 0.01 && n > 0.1; m.position.copy(a); m.scale.set(0.11, n, 0.11);
    m.quaternion.setFromUnitVectors(up, way.normalize());
    m.material.uniforms.len.value = n; m.material.uniforms.alpha.value = alpha;
  };

  /* People on the waterfront: a phone above a pulsing ring */
  const phoneShape = new T.BoxGeometry(1.2, 2.2, 0.18), screenShape = new T.PlaneGeometry(0.8, 1.6).translate(0, 0, 0.1);
  const phoneBody = new T.MeshStandardMaterial({ color: "#f4f8fd", roughness: 0.3, metalness: 0.3 }), phoneScreen = new T.MeshBasicMaterial({ color: "#5fb524" });
  const makePhone = () => {
    const g = new T.Group(), slab = new T.Group();
    slab.add(new T.Mesh(phoneShape, phoneBody), new T.Mesh(screenShape, phoneScreen)); slab.position.y = 1.9;
    const ring = new T.Mesh(new T.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: GREEN, transparent: true, side: T.DoubleSide, depthWrite: false }));
    ring.position.y = 0.55; g.add(slab, ring); root.add(g);
    return { g, slab, ring, at: new T.Vector3() };
  };

  /* Water: the scene drawn upside down, then rippled */
  const mirror = new T.WebGLRenderTarget(4, 4, { samples: 0 });
  const water = new T.Mesh(new T.PlaneGeometry(1400, 118).rotateX(-Math.PI / 2).translate(0, 0, 59), new T.ShaderMaterial({
    uniforms: { ...tone, mirror: { value: mirror.texture }, view: { value: new T.Vector2() } },
    vertexShader: "varying vec3 w; void main(){ w = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }",
    fragmentShader: `
      uniform sampler2D mirror; uniform vec2 view; uniform vec3 water, sheen; uniform float time; varying vec3 w;
      float wave(vec2 p) { return sin(p.x * .55 + time * .7 + sin(p.y * .5 - time * .4) * 1.6) * .5 + sin(p.y * 1.9 - time * 1.1 + sin(p.x * .32) * 2.) * .5 + sin(p.x * 1.3 + p.y * 2.7 + time * 1.5) * .3; }
      void main() {
        float calm = smoothstep(0., 9., w.z), h = wave(w.xz);
        vec2 uv = gl_FragCoord.xy / view + vec2(h * .0035, wave(w.xz + 7.3) * .009) * (.25 + calm);
        vec4 m = texture2D(mirror, uv);
        float near = smoothstep(0., 46., w.z);
        vec3 back = mix(sheen, water, .35 + .6 * near);
        vec3 color = mix(back, m.rgb, m.a * (.62 - .34 * near));
        color = mix(color, water, .22 + .4 * near);
        color += sheen * smoothstep(1.02, 1.3, h) * .3 * (1. - near * .6);
        gl_FragColor = vec4(color, 1.);
        #include <colorspace_fragment>
      }`
  }));
  water.frustumCulled = false;
  scene.add(water);

  let view = null, eye = new T.Vector2(), aim = new T.Vector2(), last = 0, slow = 0, frames = 0;
  if (matchMedia("(pointer: fine)").matches) addEventListener("pointermove", (e) => aim.set(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1), { passive: true });

  /* Pixels on screen to a point in the city at depth z */
  const place = (px, py, z, out) => {
    const k = (D - z) / D / U;
    return out.set((px - view.W / 2) * k, EYE + (view.ground - EYE * U - py) * k, z);
  };
  const theme = () => {
    const dark = getComputedStyle(document.documentElement).backgroundColor.includes("21, 33, 57"), t = themes[dark ? "dark" : "light"];
    for (const k of ["fog", "low", "mid", "high", "glass", "lit", "water", "sheen"]) tone[k].value.set(t[k]);
    tone.glow.value = t.glow; tone.sun.value = t.sun; landMat.uniforms.land.value.set(t.land);
    key.intensity = t.key; fill.intensity = t.fill; scene.environmentIntensity = dark ? 0.45 : 0.85;
    traffic.material.opacity = dark ? 1 : 0.75;
  };

  const fit = () => {
    renderer.setPixelRatio(ratio); renderer.setSize(view.W, view.H, false);
    const w = Math.round(view.W * ratio), h = Math.round(view.H * ratio);
    mirror.setSize(w >> 1, h >> 1); water.material.uniforms.view.value.set(w, h);
  };
  const layout = (v) => {
    view = v;
    fit();
    camera.aspect = v.W / v.H; camera.fov = T.MathUtils.radToDeg(2 * Math.atan(v.H / U / 2 / D));
    city.scale.y = v.small ? 0.62 : 1;
    [[near, v.near], [far, v.far]].forEach(([t, p]) => { t.g.position.set((p.x - v.W / 2) / U, 0.4, -1.6); t.g.scale.setScalar((v.ground - p.y) / U / 22); t.g.rotation.y = 0.5; });
    while (drones.length < v.drones.length) drones.push(makeDrone(drones.length));
    while (phones.length < v.phones.length) { phones.push(makePhone()); packets.push(spark(root, "#f3ffe9", 1.7)); }
    while (links.length < v.drones.length + v.phones.length) links.push(makeBeam());
    drones.forEach((d, i) => { d.g.visible = i < v.drones.length; d.fresh = true; d.g.scale.setScalar(v.small ? 0.85 : 1.32); });
    phones.forEach((p, i) => { p.g.visible = packets[i].visible = i < v.phones.length; if (p.g.visible) { p.g.position.set((v.phones[i].x - v.W / 2) / U, 0, -1.2); p.at.copy(p.g.position).setY(2.8); } });
  };

  const goal = new T.Vector3(), tipNear = new T.Vector3(), tipFar = new T.Vector3();
  const draw = (now, { towerUp, live, still, scroll }) => {
    if (!view) return;
    const s = still ? 3 : now / 1000, dt = still ? 0 : Math.min(0.05, (now - last) / 1000 || 0.016), ease = (rate) => (still ? 1 : 1 - Math.exp(-rate * dt));
    if (!still && last && now - last < 200) { slow += now - last; if (++frames === 50) { if (slow / 50 > 30 && ratio > 1) { ratio = Math.max(1, ratio * 0.7); fit(); } frames = slow = 0; } }
    last = now;
    tone.time.value = s;

    eye.x += ((still ? 0 : aim.x * 9 + Math.sin(s * 0.13) * 5) - eye.x) * ease(2);
    eye.y += ((still ? 0 : -aim.y * 2.2 + Math.sin(s * 0.1) * 0.8) - eye.y) * ease(2);
    const high = EYE + eye.y + scroll * 7;
    camera.position.set(eye.x, high, D);
    camera.setViewOffset(view.W, view.H, -eye.x * U, view.H / 2 - (view.ground - high * U), view.W, view.H);

    cars.forEach((c, i) => { c.x += c.v * dt; if (Math.abs(c.x) > 185) c.x = -Math.sign(c.x) * 184; carShape.attributes.position.setXYZ(i, c.x, 1, c.z); });
    carShape.attributes.position.needsUpdate = true;

    const on = view.drones.length;
    near.on += ((towerUp ? 1 : 0) - near.on) * ease(4);
    for (const t of [near, far]) {
      t.steel.color.set("#7283a3").lerp(goalColor.set("#c3d0e2"), t.on); t.white.color.set("#54637f").lerp(goalColor.set("#ffffff"), t.on);
      t.lamp.material.color.set(t.on > 0.5 ? GREEN : "#ff5d50"); t.lamp.material.opacity = t.on > 0.5 ? 1 : 0.35 + 0.65 * Math.max(0, Math.sin(s * 3));
      t.rings.forEach((q, i) => { const k = (s * 0.3 + i / 3) % 1; q.rotation.y = -t.g.rotation.y; q.scale.setScalar(0.8 + k * 4.2); q.material.opacity = t.on * (1 - k) * 0.75; });
      (t === near ? tipNear : tipFar).set(t.g.position.x, t.g.position.y + 22 * t.g.scale.y, t.g.position.z);
    }

    for (let i = 0; i < on; i++) {
      const d = drones[i], p = view.drones[i];
      place((towerUp ? p.px : p.hx) + (still ? 0 : Math.sin(s * 0.42 + p.phase) * view.W * 0.02), (towerUp ? p.py : p.hy) + (still ? 0 : Math.sin(s * 0.9 + p.phase * 2) * 7), d.z + (still ? 0 : Math.sin(s * 0.31 + p.phase) * 7), goal);
      goal.y += (1 - live) * 60;
      if (d.fresh) { d.at.copy(goal); d.fresh = false; }
      d.way.copy(goal).sub(d.at).multiplyScalar(ease(3)); d.at.add(d.way);
      d.g.position.copy(d.at);
      const vx = dt ? d.way.x / dt : 0, vz = dt ? d.way.z / dt : 0, lim = (n) => Math.max(-0.4, Math.min(0.4, n));
      d.g.rotation.set(0.3 + lim(vz * 0.05), 0, lim(-vx * 0.05) + (still ? 0 : Math.sin(s * 1.1 + i) * 0.03));
      d.body.rotation.y = d.yaw + (still ? 0 : Math.sin(s * 0.23 + i * 2) * 0.45);
      d.props.forEach((q, n) => { q.rotation.y += (n % 3 ? 1 : -1) * dt * 34; });
      d.lights.forEach((l, n) => { l.material.opacity = n < 2 ? 0.95 : 0.35 + 0.65 * (Math.sin(s * 5 + i) > 0.3); });
      d.show = live > 0;
      d.g.visible = d.show;
    }

    const air = Math.min(1, live) * (towerUp ? 0 : 1);
    for (let i = 0; i < on; i++) setBeam(links[i], i === on - 1 ? tipFar : drones[i + 1].at, drones[i].at, air);
    for (let i = 0; i < view.phones.length; i++) {
      const p = phones[i];
      p.slab.position.y = 1.9 + (still ? 0 : Math.sin(s * 1.6 + i) * 0.18); p.slab.rotation.y = 0.35 + Math.sin(s * 0.7 + i) * 0.35;
      const k = (s * 0.55 + i * 0.23) % 1; p.ring.scale.setScalar(0.6 + k * 1.7); p.ring.material.opacity = (1 - k) * 0.95;
      let best = 0;
      for (let n = 1; n < on; n++) if (Math.abs(drones[n].at.x - p.at.x) < Math.abs(drones[best].at.x - p.at.x)) best = n;
      const route = towerUp ? [tipNear, p.at] : [tipFar, ...drones.slice(best, on).reverse().map((d) => d.at), p.at];
      setBeam(links[on + i], route[route.length - 2], p.at, Math.min(1, live));
      let total = 0; for (let n = 1; n < route.length; n++) total += route[n].distanceTo(route[n - 1]);
      let left = ((s * (towerUp ? 0.5 : 0.24) + i * 0.19) % 1) * total;
      for (let n = 1; n < route.length; n++) { const len = route[n].distanceTo(route[n - 1]); if (left <= len || n === route.length - 1) { packets[i].position.lerpVectors(route[n - 1], route[n], Math.min(1, left / len)); break; } left -= len; }
      packets[i].material.opacity = Math.min(1, live);
    }

    water.visible = false; root.scale.y = -1;
    renderer.setRenderTarget(mirror); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, camera);
    renderer.setRenderTarget(null); water.visible = true; root.scale.y = 1;
    renderer.render(scene, camera);
    if (!canvas.classList.contains("on")) canvas.classList.add("on");
  };
  const goalColor = new T.Color();
  theme();
  return { layout, draw, theme, canvas, renderer };
};
