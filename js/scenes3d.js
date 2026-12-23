/* Blood-vessel simulation, architecture diagrams and 3D data views. */
(function () {
  const GG = window.GG;

  const std = (THREE, color, extra) => new THREE.MeshStandardMaterial({ color, roughness: 0.4, metalness: 0.1,
    emissive: color, emissiveIntensity: 0.18, ...extra });
  const glass = (THREE, color, opacity) => std(THREE, color, { transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
  function box(THREE, w, h, d, mat, x, y, z, edge) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    if (edge != null) m.add(new THREE.LineSegments(new THREE.EdgesGeometry(m.geometry),
      new THREE.LineBasicMaterial({ color: edge, transparent: true, opacity: 0.7 })));
    return m;
  }

  /* ---------------- a slice of blood vessel above a row of body cells ---------------- */
  GG.scenes.vessel = function (THREE, ctx) {
    const { world, view } = ctx;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    view.width = 5.4; view.height = 3.4; view.goal.set(0, -0.28, 0); view.goalDist = view.dist = 7.2;
    view.maxYaw = 0.7; view.pitch = 0.1;
    const L = 6.4, R = 0.9;

    const wall = new THREE.Mesh(new THREE.CylinderGeometry(R, R, L, 64, 1, true, Math.PI * 0.95, Math.PI * 1.1),
      std(THREE, 0x8c2f39, { side: THREE.DoubleSide, roughness: 0.7 }));
    wall.rotation.z = Math.PI / 2;
    wall.rotation.x = Math.PI / 2;
    world.add(wall);
    const front = new THREE.Mesh(new THREE.CylinderGeometry(R, R, L, 64, 1, true), glass(THREE, 0xff9d9d, 0.07));
    front.rotation.z = Math.PI / 2;
    world.add(front);
    for (const x of [-L / 2, L / 2]) {
      const rim = new THREE.Mesh(new THREE.TorusGeometry(R, 0.045, 12, 70), std(THREE, 0xd9646c));
      rim.position.x = x;
      rim.rotation.y = Math.PI / 2;
      world.add(rim);
    }

    /* red cells are biconcave discs */
    const profile = [[0, -0.022], [0.05, -0.028], [0.1, -0.052], [0.135, -0.035], [0.145, 0], [0.135, 0.035], [0.1, 0.052], [0.05, 0.028], [0, 0.022]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    const dummy = new THREE.Object3D();
    const rnd = (a, b) => a + Math.random() * (b - a);
    const inTube = (max) => {
      const a = rnd(0, Math.PI * 2), r = Math.sqrt(Math.random()) * max;
      return V(rnd(-L / 2, L / 2), Math.sin(a) * r, Math.cos(a) * r);
    };
    const reds = new THREE.InstancedMesh(new THREE.LatheGeometry(profile, 24), std(THREE, 0xc62f3b), 80);
    const redData = Array.from({ length: 80 }, () => ({ p: inTube(R - 0.16), v: rnd(0.35, 0.75),
      rx: rnd(0, 6), ry: rnd(0, 6), spin: rnd(-1, 1) }));
    reds.frustumCulled = false;
    world.add(reds);

    const MAXG = 320;
    const sugar = new THREE.InstancedMesh(new THREE.TorusGeometry(0.052, 0.022, 6, 6),
      std(THREE, 0xffb02e, { emissiveIntensity: 0.75 }), MAXG);
    sugar.frustumCulled = false;
    world.add(sugar);
    const sugarData = Array.from({ length: MAXG }, () => ({ p: inTube(R - 0.09), v: rnd(0.45, 0.9), a: rnd(0, 6), cell: -1, u: 0, from: V(0, 0, 0) }));

    const MAXI = 60;
    const insulin = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.075), std(THREE, 0x4be3c1, { emissiveIntensity: 0.7 }), MAXI);
    insulin.frustumCulled = false;
    world.add(insulin);
    const insData = Array.from({ length: MAXI }, () => ({ p: inTube(R - 0.1), v: rnd(0.3, 0.7), a: rnd(0, 6) }));

    const cellX = [-2.4, -1.2, 0, 1.2, 2.4];
    const cells = cellX.map((x) => {
      const mat = std(THREE, 0x3d4f7a, { transparent: true, opacity: 0.93 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.55, 32, 24), mat);
      body.scale.set(1, 0.72, 0.85);
      body.position.set(x, -1.68, 0);
      world.add(body);
      const nucleus = new THREE.Mesh(new THREE.SphereGeometry(0.15, 20, 16), std(THREE, 0x8f7bd1));
      nucleus.position.set(x + 0.12, -1.75, 0.46);
      world.add(nucleus);
      const door = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.04, 10, 30), std(THREE, 0x8892a6));
      door.position.set(x, -1.27, 0);
      door.rotation.x = Math.PI / 2;
      world.add(door);
      return { mat, door, x, fill: 0 };
    });

    let data = { glucose: 100, insulin: 0.3, sensitivity: 1 };
    let acc = 0;
    return {
      set(next) { data = { ...data, ...next }; },
      labels() {
        const uptake = data.insulin * data.sensitivity;
        return [
          { id: "g", pos: V(-1.9, 0.98, 0), side: "left", title: "Sugar (glucose)", note: Math.round(data.glucose) + " mg/dL", tone: "sugar" },
          { id: "i", pos: V(1.9, 0.98, 0), side: "right", title: "Insulin", note: data.insulin > 0.55 ? "high" : data.insulin > 0.3 ? "raised" : "resting", tone: "mint" },
          { id: "c", pos: V(0, -2.12, 0.3), side: "right", center: true, title: "Body cells",
            note: uptake > 0.45 ? "doors open, taking in sugar" : data.sensitivity < 0.6 ? "doors respond poorly" : "doors mostly closed" },
        ];
      },
      update(t, dt) {
        const beat = 1 + 0.5 * Math.pow(Math.max(0, Math.sin(t * 7)), 6);
        const move = (o) => { o.p.x += o.v * dt * beat; if (o.p.x > L / 2) o.p.x -= L; };
        redData.forEach((o, i) => {
          move(o);
          dummy.position.copy(o.p); dummy.rotation.set(o.rx + t * o.spin, o.ry, o.spin); dummy.scale.setScalar(1);
          dummy.updateMatrix(); reds.setMatrixAt(i, dummy.matrix);
        });
        reds.instanceMatrix.needsUpdate = true;
        const count = Math.min(MAXG, Math.round(data.glucose * 0.9));
        const uptake = data.insulin * data.sensitivity;
        acc += dt * uptake * count * 0.09;
        while (acc >= 1) {
          acc -= 1;
          const o = sugarData[Math.floor(Math.random() * count)];
          if (o && o.cell < 0 && o.p.y < 0.1) {
            o.cell = cells.reduce((best, c, i) => (Math.abs(c.x - o.p.x) < Math.abs(cells[best].x - o.p.x) ? i : best), 0);
            o.u = 0; o.from.copy(o.p);
          }
        }
        sugarData.forEach((o, i) => {
          if (o.cell >= 0) {
            o.u += dt * 0.8;
            const c = cells[o.cell];
            if (o.u < 0.6) dummy.position.lerpVectors(o.from, V(c.x, -1.2, 0), o.u / 0.6);
            else dummy.position.set(c.x, -1.2 - (o.u - 0.6) * 1.1, 0);
            if (o.u >= 1) { c.fill = Math.min(1, c.fill + 0.12); o.cell = -1; o.p.copy(inTube(R - 0.09)); o.p.x = -L / 2; }
          } else {
            move(o);
            dummy.position.copy(o.p);
          }
          dummy.rotation.set(o.a + t, o.a * 2, t * 0.6);
          dummy.scale.setScalar(o.cell >= 0 ? 1 - Math.max(0, o.u - 0.6) * 1.8 : 1);
          dummy.updateMatrix(); sugar.setMatrixAt(i, dummy.matrix);
        });
        sugar.count = count;
        sugar.instanceMatrix.needsUpdate = true;
        insData.forEach((o, i) => {
          move(o);
          dummy.position.copy(o.p); dummy.rotation.set(o.a + t * 1.4, o.a, t); dummy.scale.setScalar(1);
          dummy.updateMatrix(); insulin.setMatrixAt(i, dummy.matrix);
        });
        insulin.count = Math.round(data.insulin * MAXI);
        insulin.instanceMatrix.needsUpdate = true;
        cells.forEach((c) => {
          c.fill = Math.max(0, c.fill - dt * 0.25);
          c.mat.emissive.setHex(0x3d4f7a).lerp(new THREE.Color(0xffb02e), c.fill * 0.7);
          c.mat.emissiveIntensity = 0.18 + c.fill * 0.4;
          c.door.material.color.set(uptake > 0.45 ? 0x4be3c1 : data.sensitivity < 0.6 ? 0xff8a80 : 0x8892a6);
          c.door.material.emissive.copy(c.door.material.color);
          c.door.scale.setScalar(0.75 + Math.min(1, uptake) * 0.55);
        });
      },
    };
  };

  /* ---------------- layered architecture and the safety-gate flow ---------------- */
  GG.LAYERS = [
    { id: "sense", name: "Sensing", color: 0x4be3c1, nodes: ["Glucometer / CGM", "Watch: pulse, steps", "BP cuff, scale, tape", "Food photo, symptoms"], built: [1, 0, 1, 0] },
    { id: "edge", name: "Edge or fog", color: 0x4ea2ff, nodes: ["Clean signals", "Fill gaps", "Small model on device", "Urgent low or high alert"], built: [1, 0, 0, 1] },
    { id: "cloud", name: "Cloud", color: 0xa48bff, nodes: ["Record and labs", "Ensemble (tables)", "Transformer (signals)", "Calibration, drift"], built: [0, 0, 0, 0] },
    { id: "app", name: "Application", color: 0xffb02e, nodes: ["Risk with 'not sure'", "Refer for HbA1c", "Food and drink advice", "Clinician dashboard"], built: [1, 1, 1, 0] },
  ];

  GG.scenes.layers = function (THREE, ctx) {
    const { world, view } = ctx;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    view.width = 5.6; view.height = 4.4; view.goal.set(0, 0.28, 0); view.goalDist = view.dist = 8.4;
    view.pitch = 0.3; view.yaw = -0.35; view.maxYaw = 0.9;
    let data = { selected: "app" }, onPick = null;
    const shapes = [() => new THREE.CylinderGeometry(0.17, 0.17, 0.12, 24), () => new THREE.BoxGeometry(0.3, 0.2, 0.3),
      () => new THREE.OctahedronGeometry(0.21), () => new THREE.TorusKnotGeometry(0.11, 0.04, 60, 8)];
    const built = GG.LAYERS.map((layer, i) => {
      const g = new THREE.Group();
      g.position.y = -1.65 + i * 1.1;
      const plate = box(THREE, 4.8, 0.08, 1.8, glass(THREE, layer.color, 0.13), 0, 0, 0, layer.color);
      plate.userData.layer = layer.id;
      g.add(plate);
      const nodes = layer.nodes.map((n, j) => {
        const m = new THREE.Mesh(shapes[(i + j) % 4](), layer.built[j] ? std(THREE, layer.color)
          : new THREE.MeshBasicMaterial({ color: layer.color, wireframe: true, transparent: true, opacity: 0.6 }));
        m.position.set(-1.8 + j * 1.2, 0.27, j % 2 ? 0.35 : -0.35);
        g.add(m);
        return m;
      });
      world.add(g);
      return { g, plate, nodes, layer };
    });
    const glow = GG.glow(THREE);
    const N = 150;
    const pos = new Float32Array(N * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffe0a0, size: 0.11, map: glow, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
    pts.frustumCulled = false;
    world.add(pts);
    const lanes = Array.from({ length: N }, () => ({ level: Math.floor(Math.random() * 3), a: Math.floor(Math.random() * 4), b: Math.floor(Math.random() * 4), u: Math.random() }));
    const at = (i, j) => V(-1.8 + j * 1.2, -1.65 + i * 1.1 + 0.27, j % 2 ? 0.35 : -0.35);
    return {
      set(next) { data = next; onPick = next.onPick; },
      pick(ray) {
        const hit = ray.intersectObjects(built.map((b) => b.plate), false)[0];
        if (hit && onPick) onPick(hit.object.userData.layer);
      },
      labels() {
        const out = [];
        built.forEach((b, i) => {
          out.push({ id: b.layer.id, pos: V(-2.4, b.g.position.y, 0.9), side: "right", title: b.layer.name, tone: data.selected === b.layer.id ? "sugar" : "" });
          if (data.selected === b.layer.id) b.nodes.forEach((n, j) => out.push({ id: b.layer.id + j, center: true,
            pos: V(n.position.x, b.g.position.y + (j % 2 ? 0.72 : 0.5), n.position.z), title: b.layer.nodes[j], note: b.layer.built[j] ? "on this site" : "design only" }));
        });
        return out;
      },
      update(t, dt) {
        built.forEach((b) => {
          const on = data.selected === b.layer.id;
          b.plate.material.opacity += ((on ? 0.34 : 0.09) - b.plate.material.opacity) * 0.12;
          b.nodes.forEach((n, j) => { n.rotation.y = t * (on ? 1.2 : 0.3) + j; n.scale.setScalar(on ? 1.15 + Math.sin(t * 3 + j) * 0.06 : 0.9); });
        });
        lanes.forEach((l, i) => {
          l.u += dt * 0.45;
          if (l.u > 1) { l.u = 0; l.level = Math.floor(Math.random() * 3); l.a = l.b; l.b = Math.floor(Math.random() * 4); }
          at(l.level, l.a).lerp(at(l.level + 1, l.b), l.u).toArray(pos, i * 3);
        });
        geo.attributes.position.needsUpdate = true;
      },
      dispose() { glow.dispose(); },
    };
  };

  GG.scenes.gate = function (THREE, ctx) {
    const { world, view } = ctx;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    view.width = 6.8; view.height = 4.2; view.goal.set(0, 0, 0); view.goalDist = view.dist = 9;
    view.maxYaw = 0.6; view.pitch = 0.24; view.yaw = -0.2;
    const NODES = {
      in: [-3, 0.2, 0, "Your answers and labs", 0x4be3c1, 1], score: [-1.5, 0.2, 0, "Two risk scores", 0x4ea2ff, 1],
      model: [-1.5, 1.45, 0, "Trained AI models", 0xa48bff, 0], gate: [0.35, 0.2, 0, "Safety gate", 0xffffff, 1],
      stop1: [-1.5, -1.35, 0, "Stop: get an HbA1c test", 0xff6b6b, 1], stop2: [0.35, -1.35, 0, "Stop: doctor decides", 0xff6b6b, 1],
      food: [2.6, 1.25, 0, "Food and activity advice", 0x4be3c1, 1], herb: [2.6, 0.1, 0, "Herb evidence, no doses", 0xffb02e, 1],
      homeo: [2.6, -1.05, 0, "Homeopathy: explain only", 0x9aa7bd, 1],
    };
    const meshes = {};
    for (const [id, [x, y, z, , color, on]] of Object.entries(NODES)) {
      if (id === "gate") {
        const g = new THREE.Group();
        const mat = std(THREE, 0xc9d6ea);
        g.add(box(THREE, 0.14, 1.15, 0.3, mat, -0.36, 0, 0), box(THREE, 0.14, 1.15, 0.3, mat, 0.36, 0, 0), box(THREE, 0.86, 0.14, 0.3, mat, 0, 0.62, 0));
        const veil = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 1.08), glass(THREE, 0x4be3c1, 0.25));
        g.add(veil);
        g.position.set(x, y, z);
        world.add(g);
        meshes[id] = g;
        continue;
      }
      const m = box(THREE, 0.95, 0.52, 0.45, on ? glass(THREE, color, 0.42) : glass(THREE, color, 0.06), x, y, z, color);
      world.add(m);
      meshes[id] = m;
    }
    const EDGES = [["in", "score"], ["score", "gate"], ["model", "gate"], ["score", "stop1"], ["gate", "stop2"], ["gate", "food"], ["gate", "herb"], ["gate", "homeo"]];
    const curves = EDGES.map(([a, b]) => {
      const A = V(...NODES[a].slice(0, 3)), B = V(...NODES[b].slice(0, 3));
      const mid = A.clone().lerp(B, 0.5); mid.z += 0.45;
      const c = new THREE.QuadraticBezierCurve3(A, mid, B);
      /* draw only the part of each link that is outside its two boxes */
      const inside = (p, id) => Math.abs(p.x - NODES[id][0]) < (id === "gate" ? 0.45 : 0.49) && Math.abs(p.y - NODES[id][1]) < (id === "gate" ? 0.66 : 0.28);
      const open = new THREE.CatmullRomCurve3(c.getPoints(60).filter((p) => !inside(p, a) && !inside(p, b)));
      world.add(new THREE.Mesh(new THREE.TubeGeometry(open, 30, 0.018, 6, false),
        new THREE.MeshBasicMaterial({ color: a === "model" ? 0x4a4470 : 0x3a5a86, transparent: true, opacity: 0.8 })));
      return { a, b, c };
    });
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), std(THREE, 0xffb02e, { emissiveIntensity: 1 }));
    world.add(orb);
    const PATHS = { pass: ["in", "score", "gate", "food"], herb: ["in", "score", "gate", "herb"], test: ["in", "score", "stop1"], doctor: ["in", "score", "gate", "stop2"] };
    let data = { path: "test" }, start = null;
    return {
      set(next) { if (next.path !== data.path) start = null; data = next; },
      labels() {
        const active = PATHS[data.path];
        return Object.entries(NODES).map(([id, n]) => ({ id, center: true, pos: V(n[0], n[1] - (id === "gate" ? 0.72 : 0.4), n[2]),
          title: n[3], note: n[5] ? "" : "design only", tone: active.includes(id) ? "sugar" : "" }));
      },
      update(t) {
        if (start == null) start = t;
        const path = PATHS[data.path];
        const u = ((t - start) * 0.55) % (path.length - 0.2);
        const seg = Math.min(path.length - 2, Math.floor(u));
        const edge = curves.find((e) => e.a === path[seg] && e.b === path[seg + 1]);
        edge.c.getPoint(Math.min(1, u - seg), orb.position);
        const stopping = data.path === "test" || data.path === "doctor";
        orb.material.color.set(stopping && u > path.length - 2 ? 0xff6b6b : 0xffb02e);
        orb.material.emissive.copy(orb.material.color);
        for (const [id, m] of Object.entries(meshes)) {
          const s = path.includes(id) ? 1.06 + Math.sin(t * 3) * 0.02 : 0.94;
          m.scale.setScalar(s);
        }
      },
    };
  };

  /* ---------------- how it works: five checkpoints that people pass through or leave ---------------- */
  GG.scenes.steps = function (THREE, ctx) {
    const { world, view } = ctx;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    view.width = 8; view.height = 3; view.goal.set(0, 0.05, 0); view.goalDist = view.dist = 6.2;
    view.pitch = 0.2; view.yaw = -0.3; view.maxYaw = 0.9;
    const NAMES = ["Who is this?", "Urgent signs, tests", "Two scores", "Not sure?", "Safety gate"];
    const X = (i) => -2.8 + i * 1.4;
    let data = { selected: 0 }, onPick = null;
    const rings = NAMES.map((n, i) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.06, 14, 64), std(THREE, 0x4ea2ff));
      ring.position.x = X(i);
      ring.rotation.y = Math.PI / 2;
      const veil = new THREE.Mesh(new THREE.CircleGeometry(0.58, 48), glass(THREE, 0x4ea2ff, 0.08));
      ring.add(veil);
      veil.userData.step = i;
      world.add(ring);
      return { ring, veil };
    });
    world.add(box(THREE, 7.6, 0.03, 0.2, std(THREE, 0x1b2a44), 0, -0.74, 0));
    const N = 120;
    const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(0.055, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }), N);
    dots.frustumCulled = false;
    world.add(dots);
    const spawn = (u) => ({ x: -3.8 + u * 7.6, a: Math.random() * 6.28, r: Math.sqrt(Math.random()) * 0.38, v: 0.7 + Math.random() * 0.4,
      leaves: Math.random() < 0.55 ? Math.floor(Math.random() * 5) : -1, fall: 0 });
    const people = Array.from({ length: N }, () => spawn(Math.random()));
    const dummy = new THREE.Object3D(), color = new THREE.Color();
    return {
      set(next) { data = next; onPick = next.onPick; },
      pick(ray) { const hit = ray.intersectObjects(rings.map((r) => r.veil), false)[0]; if (hit && onPick) onPick(hit.object.userData.step); },
      labels() {
        return NAMES.map((n, i) => ({ id: "s" + i, center: true, pos: V(X(i), 0.8, 0), title: i + 1 + ". " + n, tone: data.selected === i ? "sugar" : "" }));
      },
      update(t, dt) {
        rings.forEach((r, i) => {
          const on = data.selected === i;
          r.ring.material.color.set(on ? 0xffb02e : 0x4ea2ff);
          r.ring.material.emissive.copy(r.ring.material.color);
          r.ring.material.emissiveIntensity = on ? 0.55 : 0.18;
          r.ring.scale.setScalar(on ? 1.12 + Math.sin(t * 3) * 0.02 : 1);
          r.veil.material.color.copy(r.ring.material.color);
          r.veil.material.opacity = on ? 0.22 : 0.07;
        });
        people.forEach((p, i) => {
          const gone = p.leaves >= 0 && p.x >= X(p.leaves);
          if (gone) { p.fall += dt; p.x += dt * 0.15; } else p.x += p.v * dt;
          const size = gone ? Math.max(0, 1 - p.fall / 1.6) : 1;
          dummy.position.set(p.x, Math.sin(p.a) * p.r - p.fall * p.fall * 0.9, Math.cos(p.a) * p.r);
          dummy.scale.setScalar(size);
          dummy.updateMatrix();
          dots.setMatrixAt(i, dummy.matrix);
          dots.setColorAt(i, color.set(gone ? (p.leaves === data.selected ? 0xffb02e : 0x6c7f9f) : 0x4be3c1));
          if (p.x > 3.8 || p.fall > 1.6) people[i] = spawn(0);
        });
        dots.instanceMatrix.needsUpdate = true;
        dots.instanceColor.needsUpdate = true;
      },
    };
  };

  /* ---------------- drinks: one glass each, liquid height = hazard ratio ---------------- */
  GG.scenes.drinks = function (THREE, ctx) {
    const { world, view } = ctx;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    view.width = 7.4; view.height = 3.4; view.goal.set(0, 0.85, 0); view.goalDist = view.dist = 8.6;
    view.pitch = 0.22; view.maxYaw = 0.7;
    const DRINKS = [["Coffee", 0.74, 0x8b5a3c], ["Water", 0.77, 0x6ec6ff], ["Tea", 0.79, 0xc98a3d], ["Low-fat milk", 0.88, 0xeee8da],
      ["Diet drinks", 0.96, 0x9aa7bd], ["Fruit juice", 0.98, 0xff9f43], ["Sugary drinks", 1.2, 0xe5484d]];
    const H = 1.7;
    const liquids = DRINKS.map(([name, hr, color], i) => {
      const x = -3 + i;
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.28, 2.35, 40, 1, true), glass(THREE, 0xbfdcff, 0.13));
      cup.position.set(x, 1.175, 0);
      const lip = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.012, 8, 50), std(THREE, 0xbfdcff));
      lip.position.set(x, 2.35, 0); lip.rotation.x = Math.PI / 2;
      const liquid = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 40), std(THREE, color, { transparent: true, opacity: 0.92 }));
      liquid.position.x = x;
      world.add(cup, lip, liquid);
      return { liquid, h: hr * H, name, hr, x };
    });
    const line = box(THREE, 7.1, 0.015, 0.015, new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, H, 0.42);
    world.add(line, box(THREE, 7.3, 0.08, 1.1, std(THREE, 0x1b2a44), 0, -0.05, 0));
    let t0 = null;
    return {
      labels() {
        return liquids.map((d, i) => ({ id: d.name, center: true, pos: V(d.x, i % 2 ? -0.62 : -0.22, 0.45), title: d.name, note: d.hr.toFixed(2), tone: d.hr > 1 ? "bad" : "" }))
          .concat({ id: "one", pos: V(-3.55, H, 0.42), side: "right", title: "1.00 = no difference" });
      },
      update(t) {
        if (t0 == null) t0 = t;
        liquids.forEach((d, i) => {
          const k = Math.max(0, Math.min(1, (t - t0 - i * 0.09) / 0.9));
          const h = Math.max(0.01, d.h * (1 - Math.pow(1 - k, 3)) + Math.sin(t * 2 + i) * 0.012);
          const r = 0.265 + (h / 2.35) * 0.075;
          d.liquid.scale.set(r, h, r);
          d.liquid.position.y = h / 2 + 0.01;
        });
      },
    };
  };

  /* ---------------- glucose log: one column per reading ---------------- */
  GG.scenes.columns = function (THREE, ctx) {
    const { world, view } = ctx;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    view.width = 6.8; view.height = 3.2; view.goal.set(0, 0.9, 0); view.goalDist = view.dist = 8;
    view.pitch = 0.3; view.yaw = -0.25; view.maxYaw = 1.1;
    const W = 6, S = 0.0085;
    const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ roughness: 0.4, emissive: 0x101828 }), 120);
    bars.count = 0; bars.frustumCulled = false;
    world.add(bars);
    world.add(box(THREE, W + 0.4, (180 - 70) * S, 0.9, glass(THREE, 0x4be3c1, 0.1), 0, 125 * S, 0, 0x4be3c1));
    world.add(box(THREE, W + 0.5, 0.05, 1.1, std(THREE, 0x1b2a44), 0, -0.03, 0));
    let values = [], shown = [], empty = true;
    const dummy = new THREE.Object3D(), color = new THREE.Color();
    return {
      set(next) {
        const v = next.values || [];
        const step = Math.max(1, Math.ceil(v.length / 120));
        values = [];
        /* when thinning, keep the reading furthest from 110 so lows and highs stay visible */
        for (let i = 0; i < v.length; i += step)
          values.push(v.slice(i, i + step).reduce((a, b) => (Math.abs(b - 110) > Math.abs(a - 110) ? b : a)));
        shown = values.map((_, i) => shown[i] || 0);
        empty = !values.length;
      },
      labels() {
        if (empty) return [{ id: "none", center: true, pos: V(0, 2.1, 0), title: "No readings yet", note: "add one or show example data" }];
        return [{ id: "70", pos: V(-W / 2 - 0.2, 70 * S, 0.5), side: "right", title: "70" },
          { id: "180", pos: V(-W / 2 - 0.2, 180 * S, 0.5), side: "right", title: "180 mg/dL" }];
      },
      update() {
        const n = values.length, w = Math.min(0.45, W / Math.max(n, 1));
        values.forEach((v, i) => {
          shown[i] += (v - shown[i]) * 0.08;
          const h = Math.max(0.01, shown[i] * S);
          dummy.position.set(n === 1 ? 0 : -W / 2 + w / 2 + (i * (W - w)) / (n - 1), h / 2, 0);
          dummy.scale.set(w * 0.72, h, 0.32);
          dummy.updateMatrix();
          bars.setMatrixAt(i, dummy.matrix);
          bars.setColorAt(i, color.set(v < 70 ? 0xff6b6b : v > 180 ? 0xffb02e : 0x4ea2ff));
        });
        bars.count = n;
        bars.instanceMatrix.needsUpdate = true;
        if (bars.instanceColor) bars.instanceColor.needsUpdate = true;
      },
    };
  };

  /* ---------------- herbs: HbA1c fall with its uncertainty ---------------- */
  GG.scenes.herbs = function (THREE, ctx) {
    const { world, view } = ctx;
    const V = (x, y, z) => new THREE.Vector3(x, y, z);
    view.width = 7.2; view.height = 4.6; view.goal.set(0, 0, 0); view.goalDist = view.dist = 8.8;
    view.maxYaw = 0.6; view.pitch = 0.08;
    const DATA = [["Bael", 1.6, 0.3, 3], ["Nettle", 1.3, 0.2, 2.4], ["Gynostemma", 1.0, 0.6, 1.5], ["Isabgol", 0.9, 0.3, 1.4], ["Methi", 0.6, 0.4, 0.9],
      ["Boswellia", 0.5, 0.4, 0.7], ["Giloy", 0.5, 0.5, 0.6], ["Kalonji", 0.4, 0.1, 0.6], ["Karela", 0.3, 0.1, 0.4]];
    const X0 = -2, S = 1.6;
    const rows = DATA.map(([name, m, lo, hi], i) => {
      const y = 1.8 - i * 0.45;
      const bar = box(THREE, 1, 0.24, 0.24, std(THREE, 0xffb02e), X0, y, 0);
      const ci = box(THREE, (hi - lo) * S, 0.025, 0.025, new THREE.MeshBasicMaterial({ color: 0xffffff }), X0 + ((lo + hi) / 2) * S, y, 0.16);
      for (const e of [lo, hi]) world.add(box(THREE, 0.025, 0.16, 0.025, new THREE.MeshBasicMaterial({ color: 0xffffff }), X0 + e * S, y, 0.16));
      world.add(bar, ci);
      return { bar, name, m, y };
    });
    world.add(box(THREE, 0.02, 4.3, 0.5, std(THREE, 0xbfdcff), X0, 0, 0));
    let t0 = null;
    return {
      labels() {
        return rows.map((r) => ({ id: r.name, pos: V(X0 - 0.1, r.y, 0), side: "left", title: r.name, note: "−" + r.m.toFixed(1) }));
      },
      update(t) {
        if (t0 == null) t0 = t;
        rows.forEach((r, i) => {
          const k = Math.max(0.001, Math.min(1, (t - t0 - i * 0.07) / 0.8));
          const len = r.m * S * (1 - Math.pow(1 - k, 3));
          r.bar.scale.x = Math.max(0.001, len);
          r.bar.position.x = X0 + len / 2;
        });
      },
    };
  };
})();
