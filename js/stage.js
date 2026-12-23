/* One 3D viewport: renderer, camera, drag to rotate, floating labels, clean-up. */
(function () {
  const GG = (window.GG = window.GG || {});
  GG.scenes = {};
  let lib = null;
  GG.three = () => lib || (lib = import("three"));
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  GG.createStage = function (THREE, host, sceneName, data) {
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    host.appendChild(renderer.domElement);
    const layer = document.createElement("div");
    layer.className = "labels";
    host.appendChild(layer);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(32, 1, 0.05, 60);
    const world = new THREE.Group();
    scene.add(world);
    scene.add(new THREE.HemisphereLight(0xbfd8ff, 0x1a1020, 1.5));
    const key = new THREE.DirectionalLight(0xfff1de, 2.2);
    key.position.set(2, 3, 4);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x4ea2ff, 1.6);
    rim.position.set(-3, 1, -3);
    scene.add(rim);

    const view = { yaw: 0, pitch: 0, spin: 0, target: new THREE.Vector3(), dist: 4, height: 2, width: 1,
      goal: new THREE.Vector3(), goalDist: 4, zoom: 1, maxYaw: Math.PI * 4 };
    const api = GG.scenes[sceneName](THREE, { scene, camera, world, renderer, view, calm: calm.matches });
    api.set && api.set(data || {});
    view.target.copy(view.goal);

    let W = 1, H = 1;
    function resize() {
      W = Math.max(1, host.clientWidth);
      H = Math.max(1, host.clientHeight);
      renderer.setSize(W, H, false);
      camera.aspect = W / H;
      camera.updateProjectionMatrix();
    }
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    let visible = true;
    const io = new IntersectionObserver((e) => (visible = e[0].isIntersecting));
    io.observe(host);

    let drag = null, idle = 0;
    const el = renderer.domElement;
    el.style.touchAction = "pan-y";
    const down = (e) => { drag = { x: e.clientX, y: e.clientY, moved: 0 }; el.setPointerCapture(e.pointerId); };
    const move = (e) => {
      if (!drag) return;
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      drag.x = e.clientX; drag.y = e.clientY; drag.moved += Math.abs(dx) + Math.abs(dy);
      view.yaw = Math.max(-view.maxYaw, Math.min(view.maxYaw, view.yaw + dx * 0.009));
      view.pitch = Math.max(-0.5, Math.min(0.9, view.pitch + dy * 0.005));
      idle = 0;
    };
    const ray = new THREE.Raycaster();
    const up = (e) => {
      if (drag && drag.moved < 6 && api.pick) {
        const b = el.getBoundingClientRect();
        ray.setFromCamera({ x: ((e.clientX - b.left) / b.width) * 2 - 1, y: -((e.clientY - b.top) / b.height) * 2 + 1 }, camera);
        api.pick(ray);
      }
      drag = null;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", () => (drag = null));

    const nodes = new Map();
    const v = new THREE.Vector3();
    function drawLabels() {
      const list = api.labels ? api.labels() : [];
      const seen = new Set();
      const placed = [];
      for (const item of list) {
        seen.add(item.id);
        let node = nodes.get(item.id);
        if (!node) {
          node = document.createElement("div");
          node.innerHTML = "<i></i><span><b></b><em></em></span>";
          layer.appendChild(node);
          nodes.set(item.id, node);
        }
        v.copy(item.pos).applyMatrix4(world.matrixWorld).project(camera);
        const x = (v.x * 0.5 + 0.5) * W;
        let y = (-v.y * 0.5 + 0.5) * H;
        const side = item.side || (x < W / 2 ? "left" : "right");
        node.className = "tag " + side + (item.tone ? " " + item.tone : "") + (item.center ? " center" : "");
        const b = node.querySelector("b"), em = node.querySelector("em");
        if (b.textContent !== item.title) b.textContent = item.title;
        if (em.textContent !== (item.note || "")) em.textContent = item.note || "";
        const shown = v.z < 1 && x > -20 && x < W + 20 && y > -10 && y < H + 10;
        node.style.display = shown ? "" : "none";
        node.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        if (shown) placed.push({ span: node.querySelector("span"), x, y, center: !!item.center });
      }
      /* keep every box inside the frame and clear of the boxes above it */
      for (const p of placed) {
        p.w = p.span.offsetWidth;
        p.h = p.span.offsetHeight;
        p.x0 = p.center ? p.x - p.w / 2 : p.x + p.span.offsetLeft;
        p.y0 = p.y + (p.center ? 0 : -11);
      }
      placed.sort((a, b) => a.y0 - b.y0);
      const boxes = [];
      for (const p of placed) {
        const dx = p.x0 < 4 ? 4 - p.x0 : p.x0 + p.w > W - 4 ? W - 4 - p.w - p.x0 : 0;
        const left = p.x0 + dx;
        let top = p.y0;
        for (let hit = true; hit; ) {
          hit = false;
          for (const q of boxes) if (left < q.r + 4 && left + p.w > q.l - 4 && top < q.b + 3 && top + p.h > q.t - 3) { top = q.b + 3; hit = true; }
        }
        boxes.push({ l: left, r: left + p.w, t: top, b: top + p.h });
        p.span.style.translate = `${dx.toFixed(0)}px ${(top - p.y0).toFixed(0)}px`;
      }
      for (const [id, node] of nodes) if (!seen.has(id)) { node.remove(); nodes.delete(id); }
    }

    let raf = 0, last = performance.now(), time = 0;
    function frame(now) {
      raf = requestAnimationFrame(frame);
      /* the first frame's timestamp can be earlier than `last`; time must never run backwards */
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      if (!visible || document.hidden) return;
      const flow = calm.matches ? dt * 0.25 : dt;
      time += flow;
      idle += dt;
      if (!calm.matches && !drag && idle > 3 && view.spin) view.yaw += view.spin * dt;
      const k = 1 - Math.pow(0.002, dt);
      view.target.lerp(view.goal, k);
      view.dist += (view.goalDist - view.dist) * k;
      /* keep the whole subject in frame on narrow viewports */
      const fit = Math.max(1, view.width / view.height / camera.aspect);
      const d = view.dist * fit * view.zoom;
      camera.position.set(view.target.x, view.target.y + Math.sin(view.pitch) * d, view.target.z + Math.cos(view.pitch) * d);
      camera.lookAt(view.target);
      world.rotation.y = view.yaw;
      world.updateMatrixWorld();
      api.update && api.update(time, flow);
      renderer.render(scene, camera);
      drawLabels();
    }
    raf = requestAnimationFrame(frame);

    return {
      set: (d) => api.set && api.set(d),
      zoom: (f) => (view.zoom = Math.max(0.5, Math.min(1.6, view.zoom * f))),
      reset: () => { view.yaw = 0; view.pitch = 0; view.zoom = 1; },
      dispose() {
        cancelAnimationFrame(raf);
        ro.disconnect();
        io.disconnect();
        api.dispose && api.dispose();
        scene.traverse((o) => {
          o.geometry && o.geometry.dispose();
          [].concat(o.material || []).forEach((m) => { m.map && m.map.dispose(); m.dispose(); });
        });
        renderer.dispose();
        renderer.forceContextLoss();
        host.innerHTML = "";
      },
    };
  };

  /* Soft round sprite used for glowing particles. */
  GG.glow = function (THREE) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, "rgba(255,255,255,1)");
    r.addColorStop(0.3, "rgba(255,255,255,.85)");
    r.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  };
})();
