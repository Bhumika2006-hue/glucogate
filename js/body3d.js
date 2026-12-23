/* Procedural human body: skin surface, skeleton, organs, arteries, veins and blood flow.
   Everything is generated here; no model files are loaded. */
(function () {
  const GG = window.GG;

  /* ---------- skin: a smooth signed-distance shape turned into a mesh ---------- */
  function bodyShape(waist, sex) {
    const w = Math.max(0.82, Math.min(1.5, (waist || 84) / 84));
    const hip = sex === "female" ? 1.07 : 1;
    const sh = sex === "female" ? 0.92 : 1;
    const parts = []; // [ax,ay,az, bx,by,bz, r1, r2, depthScale]
    const cap = (a, b, r1, r2, z = 1) => parts.push([...a, ...b, r1, r2, z]);
    cap([0, 1.625, 0.008], [0, 1.655, 0.008], 0.085, 0.09, 1.08);
    cap([0, 1.585, 0.02], [0, 1.6, 0.02], 0.062, 0.07, 1.05);
    cap([0, 1.47, -0.008], [0, 1.56, 0], 0.05, 0.043, 1);
    cap([-0.125 * sh, 1.415, -0.01], [0.125 * sh, 1.415, -0.01], 0.062, 0.062, 1);
    cap([-0.065 * sh, 1.33, 0], [-0.04, 1.2, 0], 0.105 * sh, 0.085, 1.15);
    cap([0.065 * sh, 1.33, 0], [0.04, 1.2, 0], 0.105 * sh, 0.085, 1.15);
    cap([0, 1.19, 0], [0, 1.06, 0.012 * w], 0.105 * w, 0.112 * w, 1.18 / Math.pow(w, 0.3));
    cap([-0.055 * hip, 0.985, 0], [0.055 * hip, 0.985, 0], 0.103 * hip * Math.sqrt(w), 0.103 * hip * Math.sqrt(w), 1.15);
    for (const s of [-1, 1]) {
      cap([s * 0.19 * sh, 1.4, -0.01], [s * 0.258, 1.135, -0.012], 0.054, 0.037, 1);
      cap([s * 0.258, 1.135, -0.012], [s * 0.315, 0.875, 0.01], 0.039, 0.025, 1);
      cap([s * 0.322, 0.845, 0.014], [s * 0.342, 0.765, 0.022], 0.027, 0.022, 1.5);
      cap([s * 0.082 * hip, 0.95, 0], [s * 0.102, 0.54, 0.004], 0.083 * hip, 0.05, 1);
      cap([s * 0.102, 0.54, 0.004], [s * 0.11, 0.09, -0.008], 0.053, 0.031, 1);
      cap([s * 0.111, 0.045, -0.01], [s * 0.118, 0.032, 0.115], 0.036, 0.027, 1);
    }
    return parts;
  }

  function distance(parts, x, y, z) {
    let d = 1e3;
    const k = 0.04;
    for (let i = 0; i < parts.length; i++) {
      const p = parts[i];
      const bx = p[3] - p[0], by = p[4] - p[1], bz = p[5] - p[2];
      const px = x - p[0], py = y - p[1], pz = z - p[2];
      let t = (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = px - bx * t, dy = py - by * t, dz = (pz - bz * t) * p[8];
      const e = Math.sqrt(dx * dx + dy * dy + dz * dz) - (p[6] + (p[7] - p[6]) * t);
      const h = Math.max(k - Math.abs(d - e), 0) / k;
      d = Math.min(d, e) - h * h * k * 0.25;
    }
    return d;
  }

  /* Surface nets: one vertex per grid cell the surface crosses, joined into quads. */
  function surface(THREE, parts, cell) {
    const min = [-0.4, -0.02, -0.19], max = [0.4, 1.77, 0.21];
    const n = min.map((m, i) => Math.ceil((max[i] - m) / cell) + 1);
    const [nx, ny, nz] = n;
    const f = new Float32Array(nx * ny * nz);
    const at = (i, j, k) => i + nx * (j + ny * k);
    for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++)
      f[at(i, j, k)] = distance(parts, min[0] + i * cell, min[1] + j * cell, min[2] + k * cell);
    const vert = new Int32Array(nx * ny * nz).fill(-1);
    const pos = [], nor = [], idx = [];
    const edges = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
    const c = new Float32Array(8), e = 0.004;
    for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
      let mask = 0;
      for (let q = 0; q < 8; q++) {
        c[q] = f[at(i + (q & 1), j + ((q >> 1) & 1), k + (q >> 2))];
        if (c[q] < 0) mask |= 1 << q;
      }
      if (mask === 0 || mask === 255) continue;
      let sx = 0, sy = 0, sz = 0, count = 0;
      for (const [a, b] of edges) {
        if ((c[a] < 0) === (c[b] < 0)) continue;
        const t = c[a] / (c[a] - c[b]);
        sx += (a & 1) + ((b & 1) - (a & 1)) * t;
        sy += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t;
        sz += (a >> 2) + ((b >> 2) - (a >> 2)) * t;
        count++;
      }
      const x = min[0] + (i + sx / count) * cell, y = min[1] + (j + sy / count) * cell, z = min[2] + (k + sz / count) * cell;
      vert[at(i, j, k)] = pos.length / 3;
      pos.push(x, y, z);
      const gx = distance(parts, x + e, y, z) - distance(parts, x - e, y, z);
      const gy = distance(parts, x, y + e, z) - distance(parts, x, y - e, z);
      const gz = distance(parts, x, y, z + e) - distance(parts, x, y, z - e);
      const len = Math.hypot(gx, gy, gz) || 1;
      nor.push(gx / len, gy / len, gz / len);
    }
    const stride = [1, nx, nx * ny];
    for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const p = at(i, j, k);
      for (let a = 0; a < 3; a++) {
        const inside = f[p] < 0;
        if (inside === f[p + stride[a]] < 0) continue;
        const u = stride[(a + 1) % 3], w = stride[(a + 2) % 3];
        const q = [vert[p - u - w], vert[p - w], vert[p], vert[p - u]];
        if (q.some((x) => x < 0)) continue;
        if (inside) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]);
        else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    g.setIndex(idx);
    return g;
  }

  GG.scenes.body = function (THREE, ctx) {
    const { world, view } = ctx;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    const curve = (pts) => new THREE.CatmullRomCurve3(pts.map((p) => V(...p)));
    view.width = 0.82; view.height = 1.9; view.spin = 0.18;
    view.goal.set(0, 0.875, 0); view.goalDist = view.dist = 3.35;

    const root = new THREE.Group();
    world.add(root);
    const groups = {};
    for (const name of ["skin", "skeleton", "organs", "blood"]) root.add((groups[name] = new THREE.Group()));
    /* skin: glass-like, brightest at the outline, with a slow scan line */
    const skinMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { time: { value: 0 }, color: { value: new THREE.Color(0x4ea2ff) }, strength: { value: 1 } },
      vertexShader: `varying vec3 n; varying vec3 e; varying float h;
        void main(){
          vec4 mv = modelViewMatrix * vec4(position, 1.);
          n = normalize(normalMatrix * normal); e = -mv.xyz; h = position.y;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: "uniform float time; uniform vec3 color; uniform float strength; varying vec3 n; varying vec3 e; varying float h; void main(){ float f=pow(1.-abs(dot(normalize(n),normalize(e))),2.4); float scan=smoothstep(.985,1.,sin(h*9.-time*1.4)); float line=.5+.5*sin(h*520.); gl_FragColor=vec4(color,(f*.85+.028+scan*.11+line*.016)*strength); }",
    });
    const skin = new THREE.Mesh(new THREE.BufferGeometry(), skinMat);
    skin.renderOrder = 5;
    groups.skin.add(skin);
    let shapeKey = "", timer = 0;
    function shapeBody(waist, sex) {
      const key = Math.round(waist || 84) + ":" + sex;
      if (key === shapeKey) return;
      const first = !shapeKey;
      shapeKey = key;
      const build = () => {
        const old = skin.geometry;
        skin.geometry = surface(THREE, bodyShape(waist, sex), 0.0125);
        old.dispose();
      };
      clearTimeout(timer);
      first ? build() : (timer = setTimeout(build, 180));
    }

    /* ---------- skeleton ---------- */
    const bone = new THREE.MeshStandardMaterial({ color: 0xded6c2, roughness: 0.62, metalness: 0.05,
      emissive: 0x25211a, transparent: true, opacity: 0.92 });
    const dark = new THREE.MeshBasicMaterial({ color: 0x0a1220, transparent: true });
    const add = (mesh, group = groups.skeleton) => (group.add(mesh), mesh);
    const ball = (p, r, sx = 1, sy = 1, sz = 1, mat = bone, group) => {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), mat);
      m.position.set(...p);
      m.scale.set(sx, sy, sz);
      return add(m, group);
    };
    const rod = (a, b, r, knob = 1.55) => {
      const A = V(...a), B = V(...b), dir = B.clone().sub(A), len = dir.length();
      const profile = [[0, -0.5], [knob, -0.48], [knob * 0.92, -0.42], [1, -0.33], [0.82, 0], [1, 0.33], [knob * 0.92, 0.42], [knob, 0.48], [0, 0.5]]
        .map(([x, y]) => new THREE.Vector2(x * r, y * len));
      const m = new THREE.Mesh(new THREE.LatheGeometry(profile, 12), bone);
      m.position.copy(A).addScaledVector(dir, 0.5);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), dir.normalize());
      return add(m);
    };
    const tube = (pts, r, mat = bone, group = groups.skeleton, seg = 40) =>
      add(new THREE.Mesh(new THREE.TubeGeometry(curve(pts), seg, r, 8, false), mat), group);

    ball([0, 1.652, 0.004], 0.07, 1, 1.02, 1.12);
    ball([0, 1.612, 0.04], 0.045, 1.05, 0.9, 0.85);
    for (const s of [-1, 1]) ball([s * 0.026, 1.633, 0.075], 0.017, 1.15, 0.9, 0.5, dark);
    ball([0, 1.608, 0.078], 0.008, 0.8, 1.2, 0.6, dark);
    tube([[-0.055, 1.617, 0.015], [-0.042, 1.575, 0.052], [0, 1.557, 0.07], [0.042, 1.575, 0.052], [0.055, 1.617, 0.015]], 0.009);
    tube([[-0.026, 1.586, 0.072], [0, 1.584, 0.08], [0.026, 1.586, 0.072]], 0.0042);

    const spine = curve([[0, 1.55, -0.012], [0, 1.47, -0.03], [0, 1.35, -0.062], [0, 1.22, -0.05], [0, 1.1, -0.03], [0, 1.02, -0.046], [0, 0.95, -0.06]]);
    for (let i = 0; i < 24; i++) {
      const t = i / 25, p = spine.getPointAt(t), dir = spine.getTangentAt(t);
      const r = 0.015 + t * 0.012;
      const v = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.017, 12), bone);
      v.position.copy(p);
      v.quaternion.setFromUnitVectors(V(0, -1, 0), dir);
      add(v);
      ball([p.x, p.y, p.z - r - 0.008], 0.007, 0.7, 0.7, 1.7);
    }
    for (let i = 0; i < 11; i++) {
      const y = 1.445 - i * 0.026;
      const wide = 0.078 + 0.055 * Math.sin((Math.min(i, 9) / 9) * 2.1 + 0.25);
      const z = spine.getPointAt(Math.min(0.99, (1.55 - y) / 0.6)).z;
      for (const s of [-1, 1]) {
        const pts = [[s * 0.012, y, z], [s * wide * 0.78, y - 0.012, z - 0.012], [s * wide, y - 0.04, -0.002], [s * wide * 0.8, y - 0.062, 0.055]];
        if (i < 7) pts.push([s * 0.02, y - 0.05, 0.083]);
        else if (i < 9) pts.push([s * wide * 0.45, y - 0.045, 0.078]);
        tube(pts, 0.0052);
      }
    }
    tube([[0, 1.41, 0.08], [0, 1.33, 0.09], [0, 1.24, 0.082]], 0.011);
    for (const s of [-1, 1]) {
      tube([[s * 0.012, 1.425, 0.066], [s * 0.07, 1.44, 0.052], [s * 0.125, 1.435, 0.012], [s * 0.178, 1.422, -0.012]], 0.0085);
      const blade = new THREE.Shape();
      blade.moveTo(0, 0); blade.lineTo(0.09, 0.015); blade.lineTo(0.02, -0.125); blade.closePath();
      const sc = new THREE.Mesh(new THREE.ExtrudeGeometry(blade, { depth: 0.006, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.004, bevelSegments: 2 }), bone);
      sc.position.set(s * 0.055, 1.39, -0.082);
      sc.scale.x = s;
      add(sc);
      /* pelvis */
      tube([[s * 0.02, 1.02, -0.055], [s * 0.085, 1.055, -0.045], [s * 0.128, 1.025, 0], [s * 0.11, 0.985, 0.038]], 0.016);
      tube([[s * 0.11, 0.985, 0.038], [s * 0.085, 0.94, 0.01], [s * 0.052, 0.9, 0.022], [s * 0.012, 0.925, 0.05]], 0.011);
      tube([[s * 0.11, 0.985, 0.038], [s * 0.065, 0.955, 0.052], [s * 0.012, 0.93, 0.056]], 0.009);
      /* arm and hand */
      ball([s * 0.185, 1.405, -0.014], 0.024);
      rod([s * 0.19, 1.39, -0.014], [s * 0.257, 1.14, -0.014], 0.013);
      rod([s * 0.255, 1.128, -0.02], [s * 0.305, 0.885, -0.004], 0.0085);
      rod([s * 0.268, 1.126, 0.002], [s * 0.325, 0.885, 0.022], 0.0075);
      for (let f = 0; f < 5; f++) {
        const off = (f - 2) * 0.0105;
        const thumb = f === 0;
        const base = [s * (0.317 + off * 0.35), 0.868, 0.012 - off];
        const mid = [s * (0.332 + off * 0.5), thumb ? 0.832 : 0.815, 0.018 - off * (thumb ? 2.4 : 1.25)];
        const tip = [s * (0.343 + off * 0.55), thumb ? 0.8 : 0.75 + Math.abs(off) * 0.6, 0.022 - off * (thumb ? 2.9 : 1.4)];
        rod(base, mid, 0.0036); rod(mid, tip, 0.003);
      }
      /* leg and foot */
      ball([s * 0.088, 0.955, 0], 0.027);
      rod([s * 0.082, 0.955, 0], [s * 0.11, 0.945, -0.008], 0.011);
      rod([s * 0.112, 0.94, -0.006], [s * 0.102, 0.548, 0.004], 0.0165);
      ball([s * 0.102, 0.54, 0.036], 0.018, 1, 1.1, 0.6);
      rod([s * 0.1, 0.528, 0.004], [s * 0.108, 0.095, -0.01], 0.014);
      rod([s * 0.128, 0.515, -0.012], [s * 0.132, 0.095, -0.018], 0.0062);
      ball([s * 0.11, 0.055, -0.024], 0.025, 0.85, 0.85, 1.3);
      for (let f = 0; f < 5; f++) {
        const off = (f - 2) * 0.012;
        const end = [s * (0.116 + off), 0.028, 0.092 - f * 0.006];
        rod([s * (0.11 + off * 0.35), 0.052, 0], end, 0.0047);
        rod(end, [end[0] + s * off * 0.15, 0.024, end[2] + 0.034 - f * 0.003], 0.0035);
      }
    }

    /* ---------- organs ---------- */
    const flesh = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.05,
      emissive: color, emissiveIntensity: 0.22, transparent: true, opacity: 0.93 });
    const organs = {};
    function organ(name, mats, meshes, anchor) {
      const g = new THREE.Group();
      meshes.forEach((m) => g.add(m));
      groups.organs.add(g);
      organs[name] = { g, mats: [].concat(mats), anchor: V(...anchor) };
    }
    const blob = (p, s, mat, rz = 0) => {
      const geo = new THREE.SphereGeometry(1, 26, 20);
      const a = geo.attributes.position;
      for (let i = 0; i < a.count; i++) {
        const x = a.getX(i), y = a.getY(i), z = a.getZ(i);
        const n = 1 + 0.06 * Math.sin(5 * x + 3 * y) * Math.sin(4 * z + 2 * x);
        a.setXYZ(i, x * n, y * n, z * n);
      }
      geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, mat);
      m.position.set(...p); m.scale.set(...s); m.rotation.z = rz;
      return m;
    };
    const brainMat = flesh(0xc79bb0);
    organ("brain", brainMat, [blob([-0.022, 1.668, 0.004], [0.032, 0.04, 0.058], brainMat), blob([0.022, 1.668, 0.004], [0.032, 0.04, 0.058], brainMat)], [0.03, 1.69, 0.04]);
    /* eyes sit in the sockets and show once the skull turns see-through */
    const eyeWhite = flesh(0xdfe8f2), iris = flesh(0x2b6f8f);
    for (const s of [-1, 1]) {
      const eye = blob([s * 0.026, 1.633, 0.07], [0.0125, 0.0125, 0.0125], eyeWhite);
      const pupil = blob([s * 0.026, 1.633, 0.0815], [0.0055, 0.0055, 0.003], iris);
      organs.brain.g.add(eye, pupil);
    }
    const lungMat = new THREE.MeshStandardMaterial({ color: 0x7fb2d9, emissive: 0x24445e, transparent: true, opacity: 0.26, depthWrite: false });
    organ("lungs", lungMat, [blob([-0.064, 1.325, 0.002], [0.045, 0.092, 0.05], lungMat, -0.12), blob([0.068, 1.325, 0.002], [0.043, 0.088, 0.048], lungMat, 0.12)], [-0.07, 1.36, 0.03]);
    const heartMat = flesh(0xd63f4a);
    const heart = [blob([0, 0, 0], [0.033, 0.045, 0.032], heartMat, 0.55), blob([-0.015, 0.024, 0.002], [0.022, 0.024, 0.022], heartMat)];
    organ("heart", heartMat, heart, [0.02, 1.3, 0.05]);
    organs.heart.g.position.set(0.018, 1.292, 0.035);
    const liverMat = flesh(0x8e3a34);
    organ("liver", liverMat, [blob([-0.042, 1.19, 0.022], [0.085, 0.042, 0.055], liverMat, 0.16), blob([0.025, 1.2, 0.036], [0.048, 0.022, 0.035], liverMat, -0.2)], [-0.085, 1.19, 0.06]);
    const stomMat = flesh(0xc4806f);
    organ("stomach", stomMat, [new THREE.Mesh(new THREE.TubeGeometry(curve([[0.012, 1.225, 0.02], [0.062, 1.2, 0.035], [0.064, 1.155, 0.042], [0.025, 1.13, 0.045], [-0.01, 1.138, 0.035]]), 30, 0.021, 12, false), stomMat)], [0.07, 1.185, 0.055]);
    const panMat = flesh(0xffb02e);
    const pan = [];
    [[-0.04, 1.108, 0.022, 0.02], [-0.02, 1.113, 0.034, 0.017], [0, 1.118, 0.038, 0.015], [0.02, 1.124, 0.034, 0.013], [0.04, 1.132, 0.026, 0.012], [0.056, 1.14, 0.016, 0.009]]
      .forEach(([x, y, z, r]) => pan.push(blob([x, y, z], [r * 1.25, r * 0.85, r * 0.85], panMat, 0.3)));
    organ("pancreas", panMat, pan, [0.03, 1.125, 0.05]);
    const kidMat = flesh(0xa54455);
    organ("kidneys", kidMat, [blob([-0.065, 1.105, -0.035], [0.023, 0.042, 0.018], kidMat, -0.15), blob([0.065, 1.12, -0.035], [0.023, 0.042, 0.018], kidMat, 0.15)], [0.075, 1.1, -0.02]);
    const gutMat = flesh(0xb26a73);
    const gutPts = [];
    for (let i = 0; i <= 70; i++) gutPts.push([Math.sin(i * 0.62) * 0.058, 1.085 - i * 0.00155, 0.028 + Math.cos(i * 1.37) * 0.022]);
    organ("gut", gutMat, [new THREE.Mesh(new THREE.TubeGeometry(curve(gutPts), 220, 0.0095, 8, false), gutMat)], [-0.05, 1.01, 0.06]);

    /* ---------- arteries, veins and what flows in them ---------- */
    const trunk = {
      artery: [
        [[0.012, 1.31, 0.032], [0.004, 1.385, 0.024], [0.012, 1.405, -0.012], [0.008, 1.3, -0.022], [0.006, 1.14, -0.008], [0.004, 1.01, -0.01]],
      ],
      vein: [
        [[-0.018, 0.995, -0.006], [-0.022, 1.12, 0], [-0.024, 1.22, -0.004], [-0.018, 1.29, 0.02]],
        [[-0.022, 1.46, 0.005], [-0.022, 1.39, 0.012], [-0.012, 1.325, 0.028]],
      ],
    };
    const branches = [];
    for (const s of [-1, 1]) {
      const a = [
        [[0.006, 1.39, 0.014], [s * 0.022, 1.45, 0.022], [s * 0.028, 1.53, 0.022], [s * 0.038, 1.6, 0.03], [s * 0.04, 1.67, 0.03], [s * 0.012, 1.705, 0.01]],
        [[0.006, 1.39, 0.012], [s * 0.07, 1.415, 0.02], [s * 0.17, 1.395, 0.012], [s * 0.22, 1.28, 0.008], [s * 0.255, 1.14, 0.016], [s * 0.292, 1.0, 0.024], [s * 0.316, 0.88, 0.03], [s * 0.34, 0.785, 0.034]],
        [[0.004, 1.01, -0.01], [s * 0.05, 0.965, 0.022], [s * 0.078, 0.9, 0.04], [s * 0.085, 0.74, 0.028], [s * 0.096, 0.56, -0.022], [s * 0.102, 0.34, -0.006], [s * 0.106, 0.11, 0.006], [s * 0.118, 0.04, 0.09]],
      ];
      a.forEach((p, i) => branches.push({ kind: "artery", pts: p, r: [0.0062, 0.0058, 0.0085][i] }));
      a.forEach((p, i) => branches.push({ kind: "vein", r: [0.0062, 0.0058, 0.0085][i] * 1.08,
        pts: p.map(([x, y, z]) => [x + s * (i ? 0.014 : 0.012), y - 0.006, z - 0.016]) }));
    }
    trunk.artery.forEach((p) => branches.push({ kind: "artery", pts: p, r: 0.0125 }));
    trunk.vein.forEach((p) => branches.push({ kind: "vein", pts: p, r: 0.0125 }));
    [[[0.006, 1.17, -0.014], [-0.02, 1.175, 0.02], [-0.075, 1.195, 0.04]],
     [[0.006, 1.15, -0.012], [0.02, 1.13, 0.02], [0.045, 1.133, 0.025]],
     [[0.006, 1.12, -0.012], [0.035, 1.12, -0.03], [0.063, 1.118, -0.033]],
     [[0.006, 1.115, -0.012], [-0.035, 1.108, -0.03], [-0.063, 1.105, -0.033]],
     [[0.006, 1.08, -0.01], [0, 1.05, 0.02], [-0.03, 1.02, 0.042]]].forEach((p) => branches.push({ kind: "artery", pts: p, r: 0.0042 }));

    const artMat = new THREE.MeshStandardMaterial({ color: 0xe5484d, emissive: 0x7a1218, transparent: true, opacity: 0.52, depthWrite: false, roughness: 0.3 });
    const veinMat = new THREE.MeshStandardMaterial({ color: 0x3b7fd4, emissive: 0x10356e, transparent: true, opacity: 0.46, depthWrite: false, roughness: 0.3 });
    const paths = branches.map((b) => {
      const c = curve(b.pts);
      groups.blood.add(new THREE.Mesh(new THREE.TubeGeometry(c, 60, b.r, 8, false), b.kind === "artery" ? artMat : veinMat));
      const samples = c.getSpacedPoints(160);
      return { kind: b.kind, r: b.r, samples, length: c.getLength() };
    });
    const total = paths.reduce((s, p) => s + p.length, 0);
    const pickPath = () => {
      let x = Math.random() * total;
      for (const p of paths) if ((x -= p.length) <= 0) return p;
      return paths[0];
    };
    function makeFlow(count) {
      return Array.from({ length: count }, () => {
        const path = pickPath();
        return { path, t: Math.random(), speed: (0.1 + Math.random() * 0.05) / path.length,
          off: V((Math.random() - 0.5), (Math.random() - 0.5), (Math.random() - 0.5)).multiplyScalar(path.r * 1.5) };
      });
    }
    const tmp = V(0, 0, 0);
    function along(p) {
      const s = p.path.samples, f = p.t * (s.length - 1), i = Math.min(s.length - 2, Math.floor(f));
      return tmp.copy(s[i]).lerp(s[i + 1], f - i).add(p.off);
    }
    const cells = makeFlow(650);
    const cellMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.0046, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), cells.length);
    const red = new THREE.Color(0xff6b6b), blue = new THREE.Color(0x6fb0ff);
    cells.forEach((c, i) => cellMesh.setColorAt(i, c.path.kind === "artery" ? red : blue));
    cellMesh.frustumCulled = false;
    groups.blood.add(cellMesh);

    const glow = GG.glow(THREE);
    const MAX = 1400;
    const sugar = makeFlow(MAX);
    const sugarPos = new Float32Array(MAX * 3);
    const sugarGeo = new THREE.BufferGeometry();
    sugarGeo.setAttribute("position", new THREE.BufferAttribute(sugarPos, 3));
    const sugarMat = new THREE.PointsMaterial({ color: 0xffb02e, size: 0.019, map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const sugarPts = new THREE.Points(sugarGeo, sugarMat);
    sugarPts.frustumCulled = false;
    sugarPts.renderOrder = 4;
    groups.blood.add(sugarPts);

    const INS = 40;
    const insPos = new Float32Array(INS * 3);
    const insGeo = new THREE.BufferGeometry();
    insGeo.setAttribute("position", new THREE.BufferAttribute(insPos, 3));
    const insPts = new THREE.Points(insGeo, new THREE.PointsMaterial({ color: 0x4be3c1, size: 0.016, map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    insPts.frustumCulled = false;
    groups.organs.add(insPts);
    const insPath = curve([[0.02, 1.12, 0.045], [-0.01, 1.14, 0.07], [-0.03, 1.175, 0.078], [-0.06, 1.195, 0.075]]);

    /* waist band, shown when the visitor has typed a waist size */
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x4be3c1, transparent: true, opacity: 0.9 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 8, 90), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(0, 1.075, 0.008);
    ring.visible = false;
    root.add(ring);

    /* platform */
    const floor = new THREE.Group();
    [0.34, 0.43, 0.56].forEach((r, i) => {
      const m = new THREE.Mesh(new THREE.RingGeometry(r, r + 0.003 + (i === 0 ? 0.004 : 0), 96),
        new THREE.MeshBasicMaterial({ color: 0x4ea2ff, transparent: true, opacity: 0.45 - i * 0.12, side: THREE.DoubleSide }));
      m.rotation.x = -Math.PI / 2;
      floor.add(m);
    });
    root.add(floor);

    let data = {}, shown = "";
    const FOCUS = { body: [0, 0.875, 0, 3.35, 1.9], pancreas: [0, 1.14, 0, 1.15, 0.5], heart: [0, 1.29, 0, 1.15, 0.5],
      head: [0, 1.62, 0, 1.0, 0.4], legs: [0, 0.45, 0, 2.0, 1.0] };

    return {
      set(next) {
        data = next;
        const layers = { skin: true, skeleton: true, organs: true, blood: true, ...next.layers };
        for (const k in groups) groups[k].visible = layers[k];
        shapeBody(next.waist, next.sex || "male");
        /* looking closely at an organ: let the bones in front of it fade */
        const close = ["pancreas", "heart", "head"].includes(next.focus);
        bone.opacity = close ? 0.22 : 0.92;
        bone.depthWrite = !close;
        dark.opacity = close ? 0.08 : 1;
        dark.depthWrite = !close;
        const f = FOCUS[next.focus] || FOCUS.body;
        view.goal.set(f[0], f[1], f[2]); view.goalDist = f[3]; view.height = f[4];
        view.width = next.focus && next.focus !== "body" ? f[4] * 0.8 : 0.82;
        /* turn to face the visitor when they pick a part, and hold still while they look closely */
        const part = next.focus || "body";
        if (part !== shown) { if (shown) view.yaw = 0; shown = part; view.spin = part === "body" ? 0.18 : 0; }
        ring.visible = !!next.waist;
        if (next.waist) {
          const w = Math.max(0.82, Math.min(1.5, next.waist / 84));
          ring.scale.set(0.135 * w, 0.118 * Math.pow(w, 1.2), 0.135);
          ringMat.color.set(next.waistTone === "bad" ? 0xff6b6b : next.waistTone === "warn" ? 0xffb02e : 0x4be3c1);
        }
      },
      labels() {
        return (data.labels || []).map((l) => ({ ...l, id: l.at, pos: l.at === "waist" ? V(0.15, 1.075, 0.05)
          : l.at === "blood" ? V(0.086, 0.66, 0.035) : organs[l.at].anchor })).filter(
          (l) => l.at === "waist" || (l.at === "blood" ? groups.blood.visible : groups.organs.visible));
      },
      update(t, dt) {
        const beat = Math.pow(Math.max(0, Math.sin(t * 7.2)), 8) + 0.6 * Math.pow(Math.max(0, Math.sin(t * 7.2 - 0.9)), 8);
        organs.heart.g.scale.setScalar(1 + beat * 0.12);
        skinMat.uniforms.time.value = t;
        const push = dt * (0.75 + beat * 1.3);
        const m = new THREE.Matrix4();
        cells.forEach((c, i) => {
          c.t = (c.t + c.speed * push * (c.path.kind === "artery" ? 1 : -0.7) + 1) % 1;
          cellMesh.setMatrixAt(i, m.setPosition(along(c)));
        });
        cellMesh.instanceMatrix.needsUpdate = true;
        const known = data.glucose != null;
        const count = Math.min(MAX, Math.round(known ? data.glucose * 4.2 : 320));
        for (let i = 0; i < count; i++) {
          const g = sugar[i];
          g.t = (g.t + g.speed * push * 1.1 * (g.path.kind === "artery" ? 1 : -0.7) + 1) % 1;
          along(g).toArray(sugarPos, i * 3);
        }
        sugarGeo.setDrawRange(0, count);
        sugarGeo.attributes.position.needsUpdate = true;
        sugarMat.opacity = known ? 1 : 0.55;
        for (let i = 0; i < INS; i++) {
          const u = (t * 0.22 + i / INS) % 1;
          insPath.getPoint(u, tmp);
          tmp.x += Math.sin(i * 12.9) * 0.012; tmp.y += Math.cos(i * 7.3) * 0.012;
          tmp.toArray(insPos, i * 3);
        }
        insGeo.attributes.position.needsUpdate = true;
        for (const [name, o] of Object.entries(organs)) {
          if (name === "lungs") continue;
          const lit = (data.highlight || []).includes(name);
          o.mats.forEach((mat) => (mat.emissiveIntensity = lit ? 0.55 + 0.35 * Math.sin(t * 4) : 0.22));
        }
      },
      dispose() { clearTimeout(timer); glow.dispose(); },
    };
  };
})();
