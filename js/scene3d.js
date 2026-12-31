/* The opening scene in 3D. site.js decides where things go in pixels; this file draws them.
   One unit is 10 pixels at z = 0, which is the shoreline. The view is a window onto the city:
   when the camera moves, z = 0 stays still, so nothing drifts over the text. */
import * as T from "./vendor/three.module.js";

const U = 10, D = 120, EYE = 13;
const themes = {
  light: { fog: "#d95f6b", low: "#33265c", mid: "#603e79", high: "#a56f9f", glass: "#ffc98a", lit: "#ffd96a", glow: 0.3, sun: 0.95, key: 3.2, fill: 1.5, water: "#46306a", sheen: "#ffb052", land: "#33265c", metal: "#fbf1f4" },
  dark: { fog: "#7a3270", low: "#120f28", mid: "#294172", high: "#54407f", glass: "#603e79", lit: "#ffd117", glow: 0.42, sun: 0.45, key: 1.7, fill: 0.9, water: "#191635", sheen: "#db3279", land: "#17132f", metal: "#ece3f5" }
};
const GREEN = "#bbed97";

const randomFrom = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/* Joins shapes into one mesh, so each drone or tower costs a few draws */
const merge = (parts) => {
  const pos = [], nor = [];
  for (const p of parts) {
    const g = p.index ? p.toNonIndexed() : p;
    pos.push(g.attributes.position.array); nor.push(g.attributes.normal.array);
    if (g !== p) g.dispose();
    p.dispose(); // the parts are only used here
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

const pause = () => new Promise((done) => setTimeout(done)); // lets the page react between the steps of the setup

export const create = async ({ before }) => {
  const canvas = document.createElement("canvas");
  canvas.className = "world";
  const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: "default", failIfMajorPerformanceCaveat: !/[?&]soft/.test(location.search) });
  renderer.toneMapping = T.NoToneMapping;
  let ratio = Math.min(devicePixelRatio, innerWidth <= 900 ? 1.75 : 2);
  renderer.setPixelRatio(ratio);

  const scene = new T.Scene(), root = new T.Group(), camera = new T.PerspectiveCamera(30, 1, 1, 900);
  scene.add(root);
  const tone = { fog: { value: new T.Color() }, low: { value: new T.Color() }, mid: { value: new T.Color() }, high: { value: new T.Color() }, glass: { value: new T.Color() }, lit: { value: new T.Color() }, glow: { value: 0 }, sun: { value: 1 }, water: { value: new T.Color() }, sheen: { value: new T.Color() }, time: { value: 0 } };

  /* Light, and a small sky for the metal to reflect */
  const key = new T.DirectionalLight("#ffe9cf", 3), fill = new T.HemisphereLight("#f3dcff", "#46306a", 1.4);
  key.position.set(-60, 90, 80);
  root.add(key, key.target, fill);
  const room = new T.Scene();
  const dome = new T.Mesh(new T.SphereGeometry(50, 32, 16), new T.ShaderMaterial({
    side: T.BackSide,
    vertexShader: "varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: "varying vec3 p; void main(){ vec3 c = mix(vec3(.05,.1,.2), vec3(.35,.6,.95), smoothstep(-.2,.6,p.y)); c += vec3(6.,5.4,4.4) * smoothstep(.93,.99,dot(p, normalize(vec3(-.5,.7,.6)))); c += vec3(1.2) * smoothstep(.75,1.,p.y); gl_FragColor = vec4(c, 1.); }"
  }));
  room.add(dome);
  const pm = new T.PMREMGenerator(renderer);
  scene.environment = pm.fromScene(room, 0.03).texture;
  pm.dispose(); dome.geometry.dispose(); dome.material.dispose();

  await pause();
  /* City: one box shape, drawn a few hundred times, with windows made in the shader */
  const cityMat = new T.ShaderMaterial({
    uniforms: { ...tone, sunward: { value: key.position.clone().normalize() } },
    vertexShader: `
      attribute vec3 seed; varying vec3 vP, vN, vL, vS, vV; varying float vDepth, vTop, vH;
      void main() {
        vec3 size = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vP = position * size; vL = normal; vN = normalize(mat3(instanceMatrix) * (normal / size)); vS = seed; vTop = size.y;
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
        vec4 e = viewMatrix * w; vDepth = -e.z;
        vV = w.xyz; vH = (instanceMatrix * vec4(position, 1.0)).y;
        gl_Position = projectionMatrix * e;
      }`,
    fragmentShader: `
      uniform vec3 fog, low, mid, high, glass, lit, sunward; uniform float glow, sun, time;
      varying vec3 vP, vN, vL, vS, vV; varying float vDepth, vTop, vH;
      float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      void main() {
        vec3 n = normalize(vN); // vN is turned with the building, vL says which wall of the box this is
        float key = max(dot(n, sunward), 0.0);
        vec3 wall = mix(mid, high, vS.x * 0.55);
        vec3 color = wall * (0.55 + 0.75 * key * sun + 0.18 * n.y);
        if (n.y < 0.5) {
          vec2 q = vec2(abs(vL.x) > 0.5 ? vP.z : vP.x, vP.y + vTop * 0.5);
          vec2 cell = vec2(0.85 + vS.y * 0.7, 1.25 + vS.z * 0.45), c = q / cell, f = fract(c), id = floor(c);
          vec2 aa = fwidth(c) * 0.75;
          vec2 lo = vec2(vS.y > 0.6 ? 0.06 : 0.22, 0.24), hi = vec2(vS.y > 0.6 ? 0.94 : 0.78, 0.8);
          vec2 m = smoothstep(lo - aa, lo + aa, f) * (1.0 - smoothstep(hi - aa, hi + aa, f));
          float pane = m.x * m.y * step(q.y, vTop - 0.7);
          float far = clamp(max(aa.x, aa.y) * 1.6 - 0.25, 0.0, 1.0);
          pane = mix(pane, 0.33, far);
          float h = hash(id + vS.xy * 91.0 + vL.xz * 17.0);
          float on = smoothstep(1.0 - glow, 1.0 - glow + 0.05, fract(h + 0.03 * sin(time * 0.25 + h * 40.0)));
          on = mix(on, glow * 0.8, far);
          vec3 toEye = normalize(cameraPosition - vV);
          float shine = pow(1.0 - abs(dot(toEye, n)), 2.0) * 0.6 + 0.22 * hash(id.yy + vS.zx * 7.0);
          vec3 windowColor = mix(low * 0.9, glass, clamp(shine + 0.2 * (vP.y / vTop + 0.5), 0.0, 0.8));
          color = mix(color, mix(windowColor, lit, on * 0.9), pane);
        }
        color *= mix(0.6, 1.0, smoothstep(0.0, 9.0, vH));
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

  await pause();
  /* Land and the waterfront road */
  const landMat = new T.ShaderMaterial({
    uniforms: { ...tone, land: { value: new T.Color() } },
    vertexShader: "varying float vDepth; varying vec3 vN; void main(){ vN = normal; vec4 e = modelViewMatrix * vec4(position,1.); vDepth = -e.z; gl_Position = projectionMatrix * e; }",
    fragmentShader: `uniform vec3 fog, land; varying float vDepth; varying vec3 vN; void main(){ vec3 color = land * (vN.y > .5 ? 1.25 : .7); ${fogPart} gl_FragColor = vec4(color,1.);\n#include <colorspace_fragment>\n}`
  });
  const land = new T.Mesh(merge([block(1400, 1, 420, 0, -0.1, -210), block(1400, 0.5, 0.35, 0, 0.55, -0.4)]), landMat);
  root.add(land);
  const halo = (() => {
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "#fff"); g.addColorStop(0.18, "#ffffffd0"); g.addColorStop(0.45, "#ffffff38"); g.addColorStop(1, "#ffffff00");
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    return new T.CanvasTexture(c);
  })();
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
  near.on = 0; // the page opens with this tower down

  await pause();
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
  let drones = [], links = [], packets = [];

  /* Links: thin beams with pulses that travel towards the vehicles */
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
  const setBeam = (m, a, b, alpha) => { // from a down to b
    way.copy(b).sub(a); const n = way.length();
    m.visible = alpha > 0.01 && n > 0.1; m.position.copy(a); m.scale.set(0.11, n, 0.11);
    m.quaternion.setFromUnitVectors(up, way.normalize());
    m.material.uniforms.len.value = n; m.material.uniforms.alpha.value = alpha;
  };

  await pause();
  /* Traffic: cars, vans and buses in two lanes. Each drone or tower links to every vehicle
     close to it, and a vehicle further out keeps its nearest one, so links come and go as traffic moves. */
  const side = (points, width, bevel) => {
    const p = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
    return new T.ExtrudeGeometry(p, { depth: width - bevel * 2, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3 }).translate(0, 0, bevel - width / 2);
  };
  const wheels = (xs, w, size) => merge(xs.flatMap((x) => [w, -w].map((z) => new T.CylinderGeometry(size, size, 0.3, 18).rotateX(Math.PI / 2).translate(x, size, z))));
  const kinds = [
    { len: 2.2, top: 1.5, body: side([[-2.1, 0.42], [2.1, 0.42], [2.12, 0.78], [1.2, 0.92], [-2, 0.98]], 1.85, 0.08), glass: side([[-1.75, 0.95], [1.05, 0.92], [0.35, 1.42], [-1.15, 1.44]], 1.6, 0.07), wheels: wheels([1.3, -1.3], 0.82, 0.38) },
    { len: 2.6, top: 2.1, body: merge([side([[-2.5, 0.45], [2.5, 0.45], [2.5, 1.05], [1.75, 1.2], [1.2, 2], [-2.5, 2.05]], 2, 0.08)]), glass: merge([side([[1.22, 1.24], [1.9, 1.24], [1.3, 1.9], [0.5, 1.9], [0.5, 1.24]], 2.06, 0.02), block(1.1, 0.5, 2.1, -0.4, 1.55, 0)]), wheels: wheels([1.6, -1.6], 0.88, 0.42) },
    { len: 4.4, top: 2.75, body: side([[-4.3, 0.45], [4.3, 0.45], [4.32, 2.55], [4.1, 2.68], [-4.2, 2.68]], 2.2, 0.08), glass: merge([...[-3.3, -2, -0.7, 0.6, 1.9].map((x) => block(1.12, 0.85, 2.34, x, 1.8, 0)), block(0.9, 1.2, 2.1, 3.98, 1.72, 0)]), wheels: wheels([2.8, -2.6], 0.98, 0.46) }
  ];
  const paints = ["#f7f4fb", "#51a2da", "#ffd117", "#db3279", "#38bc3b", "#eb7434"].map((color) => new T.MeshPhysicalMaterial({ color, roughness: 0.34, metalness: 0.15, clearcoat: 0.8, clearcoatRoughness: 0.15 }));
  const tint = new T.MeshStandardMaterial({ color: "#18253d", roughness: 0.12, metalness: 0.5 }), tyre = new T.MeshStandardMaterial({ color: "#141b29", roughness: 0.8 });
  let lampGlow = 1;
  const COUNT = 16, cars = [...Array(COUNT)].map((_, i) => {
    const kind = kinds[[0, 0, 1, 0, 2, 0, 1, 0][i >> 1]], lane = i % 2, g = new T.Group(), body = new T.Group();
    body.add(new T.Mesh(kind.body, paints[(i * 5 + (i >> 1)) % paints.length]), new T.Mesh(kind.glass, tint), new T.Mesh(kind.wheels, tyre));
    body.rotation.y = lane ? Math.PI : 0;
    const lamps = [[kind.len, 0.72, 0.6, "#fff3cf", 1.5], [-kind.len, 0.8, 0.6, "#ff4a3d", 1.1]].flatMap(([x, y, z, c, size]) => [z, -z].map((d) => { const k = spark(body, c, size); k.position.set(x, y, d); return k; }));
    g.add(body); root.add(g);
    const car = { g, lamps, lane, slot: ((i >> 1) + r() * 0.35) / (COUNT / 2), at: new T.Vector3(), top: kind.top, on: 0, by: [], host: null };
    car.ring = new T.Mesh(new T.RingGeometry(0.88, 1, 40).rotateX(-Math.PI / 2), new T.MeshBasicMaterial({ color: GREEN, transparent: true, side: T.DoubleSide, depthWrite: false }));
    car.ring.position.y = 0.06; car.dot = spark(g, GREEN, 1.5); car.dot.position.y = kind.top + 0.1; g.add(car.ring);
    return car;
  });

  await pause();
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
        vec2 uv = clamp(gl_FragCoord.xy / view + vec2(h * .0035, wave(w.xz + 7.3) * .009) * (.25 + calm), .001, .999);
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

  let view = null, stale = true, turn = false, slots = 2, eye = new T.Vector2(), aim = new T.Vector2(), last = 0, slow = 0, frames = 0;
  if (matchMedia("(pointer: fine)").matches) addEventListener("pointermove", (e) => aim.set(e.clientX / innerWidth * 2 - 1, e.clientY / innerHeight * 2 - 1), { passive: true });

  /* Pixels on screen to a point in the city at depth z */
  const place = (px, py, z, out) => {
    const k = (D - z) / D / U;
    return out.set((px - view.W / 2) * k, EYE + (view.ground - EYE * U - py) * k, z);
  };
  const theme = () => {
    const chosen = document.documentElement.dataset.theme, dark = chosen ? chosen === "dark" : matchMedia("(prefers-color-scheme: dark)").matches, t = themes[dark ? "dark" : "light"];
    for (const k of ["fog", "low", "mid", "high", "glass", "lit", "water", "sheen"]) tone[k].value.set(t[k]);
    tone.glow.value = t.glow; tone.sun.value = t.sun; landMat.uniforms.land.value.set(t.land);
    key.intensity = t.key; fill.intensity = t.fill; scene.environmentIntensity = dark ? 0.45 : 0.85;
    lampGlow = dark ? 1 : 0.55; stale = true;
  };

  const fit = () => {
    renderer.setPixelRatio(ratio); renderer.setSize(view.W, view.H, false);
    const w = Math.round(view.W * ratio), h = Math.round(view.H * ratio);
    mirror.setSize(Math.max(1, w >> 1), Math.max(1, h >> 1)); water.material.uniforms.view.value.set(w, h); stale = true;
  };
  const layout = (v) => {
    view = v;
    fit();
    camera.aspect = v.W / v.H; camera.fov = T.MathUtils.radToDeg(2 * Math.atan(v.H / U / 2 / D));
    city.scale.y = v.small ? 0.62 : 1;
    [[near, v.near], [far, v.far]].forEach(([t, p]) => { place(p.x, p.y, -10, t.g.position); t.g.scale.setScalar((t.g.position.y - 0.4) / 22); t.g.position.y = 0.4; t.g.rotation.y = 0.5; });
    while (drones.length < v.drones.length) drones.push(makeDrone(drones.length));
    while (packets.length < COUNT) packets.push(spark(root, "#f3ffe9", 1.7));
    slots = Math.max(2, v.drones.length); // one per drone, or per tower when the tower is on
    while (links.length < slots + COUNT * slots) links.push(makeBeam());
    drones.forEach((d, i) => { d.g.visible = i < v.drones.length; d.fresh = true; d.g.scale.setScalar(v.small ? 0.85 : 1.32); });
    cars.forEach((c) => { c.g.scale.setScalar(v.small ? 1 : 1.3); c.host = null; c.by = Array(slots).fill(0); });
    links.forEach((m) => { m.visible = false; });
    root.traverse((n) => { if (!n.matrixAutoUpdate) return; if (fixed(n)) { n.updateMatrix(); n.matrixAutoUpdate = false; } });
  };
  /* Parts that never move inside their car, tower or drone keep the matrix they have */
  const movers = new Set([root, city, near.g, far.g]);
  const fixed = (n) => {
    if (movers.has(n)) return false;
    for (const t of [near, far]) if (t.rings.includes(n)) return false;
    if (cars.some((c) => n === c.g || n === c.ring) || links.includes(n) || packets.includes(n)) return false;
    return !drones.some((d) => n === d.g || n === d.body || d.props.includes(n));
  };

  const goal = new T.Vector3(), tipNear = new T.Vector3(), tipFar = new T.Vector3(), hosts = [], route = []; // reused every frame
  const draw = (now, { towerUp, live, still, scroll }) => {
    if (!view) return;
    const s = still ? 3 : now / 1000, dt = still ? 0 : Math.min(0.05, (now - last) / 1000 || 0.016), ease = (rate) => (still ? 1 : 1 - Math.exp(-rate * dt));
    if (!still && last && now - last < 200) { slow += now - last; if (++frames === 50) { if (slow / 50 > 42 && ratio > 1) { ratio = Math.max(1, ratio * 0.7); fit(); } frames = slow = 0; } }
    last = now;
    tone.time.value = s;

    eye.x += ((still ? 0 : aim.x * 9 + Math.sin(s * 0.13) * 5) - eye.x) * ease(2);
    eye.y += ((still ? 0 : -aim.y * 2.2 + Math.sin(s * 0.1) * 0.8) - eye.y) * ease(2);
    const high = EYE + eye.y + scroll * 7;
    camera.position.set(eye.x, high, D);
    camera.setViewOffset(view.W, view.H, -eye.x * U, view.H / 2 - (view.ground - high * U), view.W, view.H);

    const road = view.W / U + 34;
    cars.forEach((c) => {
      const along = (c.slot + s * (c.lane ? 7.5 : 6) / road) % 1;
      c.g.position.set((along - 0.5) * road * (c.lane ? -1 : 1), 0.4, c.lane ? -5.6 : -2.4);
      c.at.copy(c.g.position); c.at.y += (c.top + 0.1) * c.g.scale.y;
      c.lamps.forEach((l) => { l.material.opacity = lampGlow; });
    });

    const on = view.drones.length;
    near.on += ((towerUp ? 1 : 0) - near.on) * ease(4);
    for (const t of [near, far]) {
      t.steel.color.set("#7283a3").lerp(goalColor.set("#c3d0e2"), t.on); t.white.color.set("#54637f").lerp(goalColor.set("#ffffff"), t.on);
      t.lamp.material.color.set(t.on > 0.5 ? GREEN : "#ff5d50"); t.lamp.material.opacity = t.on > 0.5 ? 1 : 0.35 + 0.65 * Math.max(0, Math.sin(s * 3));
      t.rings.forEach((q, i) => { const k = (s * 0.3 + i / 3) % 1; q.rotation.y = -t.g.rotation.y; q.scale.setScalar(0.8 + k * 4.2); q.material.opacity = t.on * (1 - k) * 0.75; q.visible = t.on > 0.01; });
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
    hosts.length = 0;
    if (towerUp) hosts.push(tipNear, tipFar); else for (let i = 0; i < on; i++) hosts.push(drones[i].at);
    const close = towerUp ? 0 : view.small ? 5 : 13, range = towerUp ? 30 : 22;
    for (let i = 0; i < COUNT; i++) {
      const c = cars[i];
      let best = hosts[0];
      for (const h of hosts) if (away(h, c) < away(best, c)) best = h;
      if (!hosts.includes(c.host)) { c.host = best; c.by.fill(0); }
      if (away(best, c) < away(c.host, c) - 2) c.host = best; // the small margin stops it flicking between two
      const n = hosts.indexOf(c.host);
      let most = 0;
      for (let h = 0; h < slots; h++) {
        const beam = links[slots + i * slots + h];
        if (!hosts[h]) { beam.visible = false; continue; }
        const limit = h === n ? range : close, reach = limit && 1 - T.MathUtils.smoothstep(away(hosts[h], c), limit - 4, limit);
        c.by[h] += (reach - c.by[h]) * ease(4);
        setBeam(beam, hosts[h], c.at, c.by[h] * Math.min(1, live));
        most = Math.max(most, c.by[h]);
      }
      const shown = most * Math.min(1, live);
      const k = (s * 0.6 + i * 0.23) % 1; c.ring.scale.setScalar(1.6 + k * 2.6); c.ring.material.opacity = (1 - k) * 0.9 * shown;
      c.dot.material.opacity = shown;
      c.ring.visible = c.dot.visible = packets[i].visible = shown > 0.01;
      route.length = 0;
      if (towerUp) route.push(c.host); else { route.push(tipFar); for (let m = on - 1; m >= n; m--) route.push(drones[m].at); }
      route.push(c.at);
      let total = 0; for (let m = 1; m < route.length; m++) total += route[m].distanceTo(route[m - 1]);
      let left = ((s * (towerUp ? 0.5 : 0.24) + i * 0.19) % 1) * total;
      for (let m = 1; m < route.length; m++) { const len = route[m].distanceTo(route[m - 1]); if (left <= len || m === route.length - 1) { packets[i].position.lerpVectors(route[m - 1], route[m], Math.min(1, left / len)); break; } left -= len; }
      packets[i].material.opacity = shown;
    }

    turn = !turn; stale ||= still || turn; // the rippled reflection is redrawn every other frame
    if (stale) {
      stale = false;
      water.visible = false; root.scale.y = -1;
      renderer.setRenderTarget(mirror); renderer.setClearColor(0, 0); renderer.clear(); renderer.render(scene, camera);
      renderer.setRenderTarget(null); water.visible = true; root.scale.y = 1;
    }
    renderer.render(scene, camera);
    if (!canvas.classList.contains("on")) canvas.classList.add("on");
  };
  const away = (h, c) => Math.abs(h.x - c.at.x);
  const goalColor = new T.Color();
  theme();
  /* Shaders compile in the background, once for the screen and once for the reflection. The canvas joins the page last, so a failed setup leaves nothing behind */
  const show = async () => {
    renderer.setRenderTarget(mirror); const reflection = renderer.compileAsync(scene, camera);
    renderer.setRenderTarget(null); await Promise.all([reflection, renderer.compileAsync(scene, camera)]);
    if (renderer.getContext().isContextLost()) throw new Error("The 3D view was lost");
    before.before(canvas);
  };
  return { layout, draw, theme, show, canvas, renderer };
};
