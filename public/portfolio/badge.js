/* ============================================================================
   Isaac Lee — the ZEP badge in Experience.

   The ZEP entry (data-badge) keeps a staff badge in its margin column: a
   glossy card on a woven strap, clipped under the entry's date and place.
   The front holds the ZEP logo, the name and the role, all read from the
   page, so it never says anything the entry doesn't. The back is the LT
   monogram. It drops in and swings to rest when it first scrolls into view,
   sways a little in a breeze after that, can be pulled around by hand, and
   a click turns it over (so do Enter and Space when it has focus).

   Wired to the page like this. The entry's logo, date and place stay in the
   markup; badge.css hides the logo above 40rem because the badge carries
   it. A spacer holds the column open to the badge's foot, so the ZEP QUIZ
   plate below starts clear of it. The card is drawn on a canvas that is far
   wider than the column, so it can be pulled out over the page; the canvas
   takes no pointer events, and a button the size of the card follows it
   about, which is what the hand and the keyboard reach. At 40rem and under
   nothing is built; if the window narrows later, badge.css hides what was.

   This is React Bits' Lanyard (reactbits.dev, MIT), moved out of React: the
   same rope (four links, tension that gives before it holds), the same
   rigid card with air drag and a twist spring, the same lit scene (a
   physically shaded card with a clear coat, a metal ring and clamp, a woven
   band), and the same grab, release and tap-to-flip rules. What is this
   page's own: the faces are painted here from the entry's words in the
   page's colours and repainted when the theme turns; the strap ends at a
   clip under the place line instead of running off the top; and the card's
   size and place come from the column.

   three.js is loaded only for this, only above 40rem, and only once the
   entry is near the screen (vendor/three-r187-badge.min.js, a subset built
   by tools/badge-three). Without JavaScript, without WebGL, or if that file
   fails to load, the entry reads as it always has, logo and all.

   With reduced motion there is no drop, no breeze and no swing: let go and
   it settles straight back, and the turn is instant. The loop runs only
   while the badge is on screen.
   ========================================================================== */

(function () {
  "use strict";

  const entry = document.querySelector("#experience article.entry[data-badge]");
  if (!entry || !window.requestAnimationFrame || !window.matchMedia || !window.WebGLRenderingContext) return;
  const when = entry.querySelector(".entry-when");
  const logo = when && when.querySelector("img.entry-logo");
  if (!logo) return;

  const THREE_URL = "/portfolio/vendor/three-r187-badge.min.js";
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const small = window.matchMedia("(max-width: 40rem)");
  const reduced = () => motion.matches;
  const narrow = () => small.matches;

  /* Everything in the scene is in card units: the card is 1.6 wide and 2.25
     tall, and hangs with its centre at the origin. ROPE is the strap, clip
     to ring. The view is the canvas: 7 by 7.6 of those units, so the card
     has room to be pulled about, seen from CAMERA_Z away, which is what sets
     how strongly a turned card foreshortens. */
  const CARD_W = 1.6, CARD_H = 2.25, CARD_REM = 8;
  const THICKNESS = 0.018, BEVEL = 0.007, CORNER = 0.117;
  const SLOT = { width: 0.34, height: 0.07, y: CARD_H / 2 - 0.13 };
  const RING_R = 0.095, RING_TUBE = 0.0135, RING_Y = CARD_H / 2 - 0.055, HANG_Y = RING_Y + RING_R;
  const EYELET_R = 0.036, CLAMP_H = 0.15, STRAP_W = 0.234;
  const ROPE = 0.9, ANCHOR_Y = ROPE + HANG_Y;
  const VIEW_W = 7, VIEW_H = 7.6, CAMERA_Z = 9;
  const JOINTS = 4, NODE_WEIGHT = 1 / 0.05, MAX_STEP = 1 / 960, ITERATIONS = 2, SAMPLES = 56;
  const BAND_COLUMNS = [0, 0.07, 0.93, 1], BAND_BEND = [-0.95, -0.28, 0.28, 0.95];
  const FLIP_SPIN = 9, BREEZE = 0.5;
  /* The faces are painted on a 128 by 180 sheet, the card at a 16px rem. */
  const FACE_W = 128, FACE_H = FACE_W * CARD_H / CARD_W;
  /* The Lee Tennis Co. monogram, as in holo.js (viewBox 94 × 78). */
  const LT = ["M24 11H38L26 53H58L54 66H11Z", "M44 11H83L79 24H66L58 49H44L52 24H40Z"];

  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const words = s => String(s || "").replace(/\s+/g, " ").trim();

  function make(tag, cls, parent) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (parent) parent.appendChild(el);
    return el;
  }

  /* --------------------------------------------------- 1. Reading the page -- */
  function orgName() {
    const h = entry.querySelector("h3");
    if (!h) return "";
    const copy = h.cloneNode(true);
    copy.querySelectorAll('[aria-hidden="true"]').forEach(m => m.remove());
    return words(copy.textContent);
  }
  const h1 = document.querySelector(".lead h1") || document.querySelector("h1");
  const NAME = h1 ? words(h1.textContent) : "";
  const roleEl = entry.querySelector(".entry-role");
  const ROLE = roleEl ? words(roleEl.textContent) : "";

  function palette() {
    const cs = getComputedStyle(document.documentElement);
    const v = name => cs.getPropertyValue(name).trim();
    return {
      card: v("--badge-card") || v("--paper") || "#fbfaf7",
      band: v("--badge-band") || v("--ink") || "#1a1a17",
      ink: v("--ink") || "#1a1a17",
      muted: v("--muted") || "#6a665d",
      rule: v("--rule") || "#ddd8cc",
      accent: v("--accent") || "#9c4221",
      serif: v("--serif") || "Georgia, serif"
    };
  }

  /* ------------------------------------------------- 2. A place on the page --
     The spacer, the rig and the button, before three.js is even asked for,
     so the column is its final height from the first paint and nothing below
     moves when the badge arrives. */
  let reserved = false, asked = false, lanyard = null;
  let space, rig, handle;
  const geo = { ppu: 80, left: 0, top: 0, width: 560, height: 608, dpr: 1 };

  function reserve() {
    reserved = true;
    space = make("span", "badge-space", when);
    space.setAttribute("aria-hidden", "true");
    rig = make("span", "badge-rig", when);
    /* The name is the entry's own words; aria-pressed says it is a toggle. */
    handle = make("span", "badge-handle", rig);
    handle.setAttribute("role", "button");
    handle.setAttribute("tabindex", "0");
    handle.setAttribute("aria-pressed", "false");
    handle.setAttribute("aria-label", [orgName(), NAME, ROLE].filter(Boolean).join(", "));
    handle.hidden = true;
    entry.classList.add("has-badge");
    measure();
    watch();
  }

  /* The entry as it was: for a browser that cannot draw the badge. */
  function release() {
    reserved = false;
    entry.classList.remove("has-badge");
    if (space) space.remove();
    if (rig) rig.remove();
  }

  /* Where the clip sits (under the place line) and where the canvas goes
     around it. The canvas is centred on the hanging card, so the card is
     seen square on at rest. */
  function measure() {
    if (!reserved || narrow()) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const ppu = CARD_REM * rem / CARD_W;
    const wr = when.getBoundingClientRect(), place = when.querySelector("span");
    const foot = place ? place.getBoundingClientRect().bottom - wr.top : 0;
    const ax = CARD_REM * rem / 2, ay = foot + rem;
    const cy = ay + ANCHOR_Y * ppu;
    geo.ppu = ppu;
    geo.width = Math.round(VIEW_W * ppu);
    geo.height = Math.round(VIEW_H * ppu);
    geo.left = Math.round(ax - geo.width / 2);
    geo.top = Math.round(cy - geo.height / 2);
    geo.dpr = Math.min(window.devicePixelRatio || 1, 2);
    space.style.height = Math.ceil(rem + (ANCHOR_Y + CARD_H / 2) * ppu + rem * 0.75) + "px";
    if (lanyard) lanyard.resize();
  }

  /* three.js is asked for when the entry is within a screen or so. */
  function watch() {
    if (!("IntersectionObserver" in window)) { ask(); return; }
    const io = new IntersectionObserver(seen => {
      if (seen.some(en => en.isIntersecting)) { io.disconnect(); ask(); }
    }, { rootMargin: "900px 0px" });
    io.observe(entry);
  }

  function ask() {
    if (asked) return;
    asked = true;
    import(THREE_URL).then(T => {
      if (!reserved) return;
      lanyard = build(T);
      if (!lanyard) release();
    }).catch(release);
  }

  /* ------------------------------------------------------- 3. The lanyard -- */
  function build(T) {
    let renderer;
    try {
      renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    } catch (e) {
      return null;
    }
    renderer.setClearColor(0x000000, 0);
    renderer.outputColorSpace = T.SRGBColorSpace;
    renderer.toneMapping = T.NeutralToneMapping;
    renderer.toneMappingExposure = 1;
    const canvas = renderer.domElement;
    canvas.className = "badge-canvas";
    canvas.setAttribute("aria-hidden", "true");
    rig.insertBefore(canvas, handle);

    const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(2 * Math.atan(VIEW_H / 2 / CAMERA_Z) * 180 / Math.PI, VIEW_W / VIEW_H, 0.1, 200);
    camera.position.set(0, 0, CAMERA_Z);
    camera.lookAt(0, 0, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const keyLight = new T.DirectionalLight(0xffffff, 1.6);
    keyLight.position.set(-2.5, 4, 6);
    const fillLight = new T.DirectionalLight(0xffffff, 0.35);
    fillLight.position.set(3, -1, 4);
    scene.add(keyLight, fillLight);

    /* What the gloss reflects: a dim room with a soft panel overhead, two
       tall lights to the sides and two thin slanted strips, which are the
       streaks that slide over the card as it turns. */
    const environment = (() => {
      const room = new T.Scene();
      room.background = new T.Color(0.035, 0.035, 0.04);
      const plane = new T.PlaneGeometry(1, 1);
      const lamps = [];
      const panel = (intensity, position, scale, rotation) => {
        const lamp = new T.MeshBasicMaterial({ color: new T.Color(intensity, intensity, intensity), side: T.DoubleSide });
        lamps.push(lamp);
        const mesh = new T.Mesh(plane, lamp);
        mesh.position.set(position[0], position[1], position[2]);
        mesh.scale.set(scale[0], scale[1], 1);
        mesh.lookAt(0, 0, 0);
        mesh.rotateZ(rotation || 0);
        room.add(mesh);
      };
      panel(2.6, [0, 4.5, 8], [9, 4]);
      panel(6, [-5.5, 0.5, 7], [0.9, 14]);
      panel(4, [5, -0.5, 8], [0.6, 14]);
      panel(3.5, [0, -1, 9], [24, 0.35], Math.PI / 3);
      panel(2.5, [1, 2.5, 9], [24, 0.2], Math.PI / 3);
      panel(1.4, [0, 6, -6], [12, 4]);
      panel(0.5, [0, -7, 1], [16, 6]);
      panel(0.9, [8, 0, -2], [4, 10]);
      const pmrem = new T.PMREMGenerator(renderer);
      const target = pmrem.fromScene(room, 0.035);
      pmrem.dispose();
      plane.dispose();
      lamps.forEach(lamp => lamp.dispose());
      return target;
    })();
    scene.environment = environment.texture;

    /* ---- Shapes ---- */
    const roundedRect = (path, x, y, width, height, radius) => {
      const r = Math.max(0, Math.min(radius, width / 2, height / 2));
      const k = r * 0.4477;
      path.moveTo(x + r, y);
      path.lineTo(x + width - r, y);
      path.bezierCurveTo(x + width - k, y, x + width, y + k, x + width, y + r);
      path.lineTo(x + width, y + height - r);
      path.bezierCurveTo(x + width, y + height - k, x + width - k, y + height, x + width - r, y + height);
      path.lineTo(x + r, y + height);
      path.bezierCurveTo(x + k, y + height, x, y + height - k, x, y + height - r);
      path.lineTo(x, y + r);
      path.bezierCurveTo(x, y + k, x + k, y, x + r, y);
    };

    /* The card: a bevelled slab with the slot cut through it, and a flat
       face for each side that carries the painted sheet. */
    const cardShape = new T.Shape();
    roundedRect(cardShape, -CARD_W / 2 + BEVEL, -CARD_H / 2 + BEVEL, CARD_W - BEVEL * 2, CARD_H - BEVEL * 2, CORNER - BEVEL);
    const slotHole = new T.Path();
    roundedRect(slotHole, -SLOT.width / 2 - BEVEL, SLOT.y - SLOT.height / 2 - BEVEL,
      SLOT.width + BEVEL * 2, SLOT.height + BEVEL * 2, SLOT.height / 2 + BEVEL);
    cardShape.holes.push(slotHole);
    const slabGeometry = new T.ExtrudeGeometry(cardShape, {
      depth: THICKNESS, bevelEnabled: true, bevelThickness: BEVEL, bevelSize: BEVEL, bevelSegments: 5, curveSegments: 24
    });
    slabGeometry.translate(0, 0, -THICKNESS / 2);
    const faceGeometry = new T.ShapeGeometry(cardShape, 24);
    (() => {
      const position = faceGeometry.getAttribute("position"), uv = faceGeometry.getAttribute("uv");
      for (let i = 0; i < position.count; i++) {
        uv.setXY(i, (position.getX(i) + CARD_W / 2) / CARD_W, (position.getY(i) + CARD_H / 2) / CARD_H);
      }
      uv.needsUpdate = true;
    })();

    const clampGeometry = (() => {
      const shape = new T.Shape();
      const w = STRAP_W * 1.16;
      roundedRect(shape, -w / 2 + 0.014, -CLAMP_H / 2 + 0.014, w - 0.028, CLAMP_H - 0.028, 0.024);
      const geometry = new T.ExtrudeGeometry(shape, {
        depth: 0.02, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.014, bevelSegments: 6, curveSegments: 10
      });
      geometry.translate(0, 0, -0.01);
      return geometry;
    })();

    const bandGeometry = (() => {
      const columns = BAND_COLUMNS.length;
      const geometry = new T.BufferGeometry();
      geometry.setAttribute("position", new T.BufferAttribute(new Float32Array(SAMPLES * columns * 3), 3));
      geometry.setAttribute("normal", new T.BufferAttribute(new Float32Array(SAMPLES * columns * 3), 3));
      geometry.setAttribute("uv", new T.BufferAttribute(new Float32Array(SAMPLES * columns * 2), 2));
      const index = [];
      for (let i = 0; i < SAMPLES - 1; i++) {
        for (let c = 0; c < columns - 1; c++) {
          const a = i * columns + c;
          index.push(a, a + columns, a + 1, a + 1, a + columns, a + columns + 1);
        }
      }
      geometry.setIndex(index);
      return geometry;
    })();

    /* ---- Surfaces ---- */
    const seeded = start => {
      let state = start >>> 0;
      return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    };

    /* A fine grain under the card's coat, as a normal map. */
    const grain = (() => {
      const size = 128;
      const sheet = document.createElement("canvas");
      sheet.width = size;
      sheet.height = size;
      const ctx = sheet.getContext("2d");
      const random = seeded(7);
      const field = Float32Array.from({ length: size * size }, () => random());
      const height = (x, y) => {
        let sum = 0;
        for (let j = -1; j <= 1; j++) {
          for (let i = -1; i <= 1; i++) sum += field[((y + j + size) % size) * size + ((x + i + size) % size)];
        }
        return (sum / 9) * 1.6;
      };
      const image = ctx.createImageData(size, size);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const nx = height((x - 1 + size) % size, y) - height((x + 1) % size, y);
          const ny = height(x, (y - 1 + size) % size) - height(x, (y + 1) % size);
          const length = Math.hypot(nx, ny, 1);
          const i = (y * size + x) * 4;
          image.data[i] = ((nx / length) * 0.5 + 0.5) * 255;
          image.data[i + 1] = ((ny / length) * 0.5 + 0.5) * 255;
          image.data[i + 2] = ((1 / length) * 0.5 + 0.5) * 255;
          image.data[i + 3] = 255;
        }
      }
      ctx.putImageData(image, 0, 0);
      const texture = new T.CanvasTexture(sheet);
      texture.wrapS = T.RepeatWrapping;
      texture.wrapT = T.RepeatWrapping;
      texture.repeat.set(5, 7);
      return texture;
    })();

    /* The strap's weave: over-and-under threads, as a normal map. */
    const weave = (() => {
      const size = 128, threads = 8;
      const random = seeded(19);
      const fiber = Float32Array.from({ length: size * size }, () => random());
      const profile = f => Math.sqrt(Math.max(0, 1 - 4 * f * f));
      const height = (x, y) => {
        const px = ((x % size) + size) % size, py = ((y % size) + size) % size;
        const u = (px / size) * threads, v = (py / size) * threads;
        const cu = Math.floor(u), cv = Math.floor(v);
        const fu = u - cu - 0.5, fv = v - cv - 0.5;
        const lift = (cu + cv) % 2 === 0;
        const warp = profile(fu) * (0.55 + 0.45 * Math.cos(fv * Math.PI * (lift ? 1 : 0.6)));
        const weft = profile(fv) * (0.55 + 0.45 * Math.cos(fu * Math.PI * (lift ? 0.6 : 1)));
        return (lift ? Math.max(warp, weft * 0.7) : Math.max(weft, warp * 0.7)) + fiber[py * size + px] * 0.08;
      };
      const data = new Uint8Array(size * size * 4);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const nx = (height(x - 1, y) - height(x + 1, y)) * 1.6;
          const ny = (height(x, y - 1) - height(x, y + 1)) * 1.6;
          const length = Math.hypot(nx, ny, 1);
          const i = (y * size + x) * 4;
          data[i] = ((nx / length) * 0.5 + 0.5) * 255;
          data[i + 1] = ((ny / length) * 0.5 + 0.5) * 255;
          data[i + 2] = ((1 / length) * 0.5 + 0.5) * 255;
          data[i + 3] = 255;
        }
      }
      const texture = new T.DataTexture(data, size, size);
      texture.wrapS = T.RepeatWrapping;
      texture.wrapT = T.RepeatWrapping;
      texture.magFilter = T.LinearFilter;
      texture.minFilter = T.LinearMipmapLinearFilter;
      texture.generateMipmaps = true;
      texture.needsUpdate = true;
      return texture;
    })();

    const sheetTexture = sheet => {
      const texture = new T.CanvasTexture(sheet);
      texture.colorSpace = T.SRGBColorSpace;
      texture.anisotropy = anisotropy;
      return texture;
    };
    const frontSheet = document.createElement("canvas"), backSheet = document.createElement("canvas");
    const strapSheet = document.createElement("canvas");
    const frontTexture = sheetTexture(frontSheet), backTexture = sheetTexture(backSheet);
    const strapTexture = sheetTexture(strapSheet);
    strapTexture.wrapS = T.ClampToEdgeWrapping;
    strapTexture.wrapT = T.RepeatWrapping;

    /* The card is the glossy finish: a matt sheet under a hard clear coat. */
    const coat = { roughness: 0.42, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06 };
    const frontMaterial = new T.MeshPhysicalMaterial(Object.assign({ map: frontTexture, normalMap: grain, normalScale: new T.Vector2(0.06, 0.06) }, coat));
    const backMaterial = new T.MeshPhysicalMaterial(Object.assign({ map: backTexture, normalMap: grain, normalScale: new T.Vector2(0.06, 0.06) }, coat));
    const edgeMaterial = new T.MeshPhysicalMaterial({ roughness: 0.35, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08 });
    const metalMaterial = new T.MeshStandardMaterial({ color: "#d9dce2", metalness: 1, roughness: 0.16 });
    const pegMaterial = new T.MeshStandardMaterial({ metalness: 0, roughness: 0.5 });
    const bandMaterial = new T.MeshPhysicalMaterial({
      map: strapTexture, normalMap: weave, normalScale: new T.Vector2(0.7, 0.7),
      roughness: 0.68, sheen: 1, sheenRoughness: 0.42, sheenColor: new T.Color(0.32, 0.32, 0.34), side: T.DoubleSide
    });

    /* ---- The things themselves ---- */
    const cardGroup = new T.Group();
    const slabMesh = new T.Mesh(slabGeometry, edgeMaterial);
    const frontMesh = new T.Mesh(faceGeometry, frontMaterial);
    const backMesh = new T.Mesh(faceGeometry, backMaterial);
    frontMesh.position.z = THICKNESS / 2 + BEVEL + 0.0006;
    backMesh.rotation.y = Math.PI;
    backMesh.position.z = -(THICKNESS / 2 + BEVEL + 0.0006);
    const ring = new T.Mesh(new T.TorusGeometry(RING_R, RING_TUBE, 18, 72), metalMaterial);
    ring.position.set(0, RING_Y, 0);
    ring.rotation.y = Math.PI / 2 - 0.7;
    cardGroup.add(slabMesh, frontMesh, backMesh, ring);

    const band = new T.Mesh(bandGeometry, bandMaterial);
    band.frustumCulled = false;

    /* The clamp that gathers the strap above the ring, and its eyelet. */
    const clampGroup = new T.Group();
    const clampMesh = new T.Mesh(clampGeometry, metalMaterial);
    clampMesh.position.y = EYELET_R + CLAMP_H / 2 - 0.004;
    const eyelet = new T.Mesh(new T.TorusGeometry(EYELET_R, 0.0105, 14, 40), metalMaterial);
    clampGroup.add(clampMesh, eyelet);

    /* The clip the strap hangs from, where React Bits' strap leaves the
       frame: the same clamp, fixed to the page, with the sienna peg on it. */
    const clip = new T.Mesh(clampGeometry, metalMaterial);
    clip.position.set(0, ANCHOR_Y + 0.035, 0);
    const peg = new T.Mesh(new T.CylinderGeometry(0.042, 0.042, 0.03, 32), pegMaterial);
    peg.rotation.x = Math.PI / 2;
    peg.position.set(0, ANCHOR_Y + 0.035, 0.035);

    const world = new T.Group();
    world.add(cardGroup, band, clampGroup, clip, peg);
    world.visible = false;
    scene.add(world);

    let raf = 0, last = 0, time = 0, visible = false, dropped = false;

    /* ---- Painting ---- */
    const probe = document.createElement("canvas").getContext("2d");
    const rgb = (value, fallback) => {
      if (!probe) return fallback;
      probe.fillStyle = "#000000";
      probe.fillStyle = value;
      const resolved = probe.fillStyle;
      if (resolved.charAt(0) === "#") {
        const n = parseInt(resolved.slice(1), 16);
        return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
      }
      const parts = resolved.match(/[\d.]+/g);
      return parts && parts.length >= 3 ? [parts[0] / 255, parts[1] / 255, parts[2] / 255] : fallback;
    };
    const css = (c, alpha) => "rgba(" + Math.round(c[0] * 255) + ", " + Math.round(c[1] * 255) + ", " + Math.round(c[2] * 255) + ", " + (alpha == null ? 1 : alpha) + ")";
    const luminance = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

    let mark = null;              // the entry's logo, once it has loaded
    const markImage = new Image();
    markImage.decoding = "async";
    markImage.onload = () => { mark = markImage; paint(); };
    markImage.src = logo.currentSrc || logo.src;

    const wrap = (ctx, text, width) => {
      const lines = [];
      let line = "";
      text.split(" ").forEach(word => {
        const next = line ? line + " " + word : word;
        if (line && ctx.measureText(next).width > width) { lines.push(line); line = word; }
        else line = next;
      });
      if (line) lines.push(line);
      return lines;
    };

    /* A sheet is twice the card's size on screen, so the type comes down
       to the page by an even half and stays sharp. One that changes size
       has its texture's storage thrown away first. */
    const sheetStart = (sheet, texture, pal) => {
      const scale = Math.max(2, Math.round(geo.ppu * CARD_W / FACE_W * geo.dpr * 2 * 4) / 4);
      const w = Math.round(FACE_W * scale), h = Math.round(FACE_H * scale);
      if (sheet.width !== w || sheet.height !== h) { sheet.width = w; sheet.height = h; texture.dispose(); }
      const ctx = sheet.getContext("2d");
      ctx.setTransform(w / FACE_W, 0, 0, h / FACE_H, 0, 0);
      ctx.fillStyle = pal.card;
      ctx.fillRect(0, 0, FACE_W, FACE_H);
      /* A hairline just inside the edge, as the paper badge had. */
      ctx.strokeStyle = pal.rule;
      ctx.lineWidth = 1;
      ctx.beginPath();
      roundedRect(ctx, 2, 2, FACE_W - 4, FACE_H - 4, CORNER * FACE_W / CARD_W - 2);
      ctx.stroke();
      ctx.imageSmoothingQuality = "high";
      return ctx;
    };

    /* Dark type on a pale sheet thins out on its way to the screen (the
       sheet is halved in linear light, which eats a hairline stroke), so
       there it is set a touch heavier. Pale type on a dark sheet is not. */
    const write = (ctx, text, x, y, weight) => {
      ctx.fillText(text, x, y);
      if (!weight) return;
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = weight;
      ctx.lineJoin = "round";
      ctx.strokeText(text, x, y);
    };

    /* The front: logo, name, a sienna rule, role. Set as one block, centred
       in the card under the ring. */
    const paintFront = (pal, pale) => {
      const ctx = sheetStart(frontSheet, frontTexture, pal);
      const cx = FACE_W / 2;
      const markW = 72, markH = mark ? markW * mark.naturalHeight / mark.naturalWidth : 0;
      ctx.font = "italic 12px " + pal.serif;
      const lines = wrap(ctx, ROLE, 108);
      const block = markH + (markH ? 13 : 0) + 18 + 9 + 1 + 9 + lines.length * 15.5;
      let y = 28 + Math.max(0, (FACE_H - 38 - block) / 2);
      if (mark) { ctx.drawImage(mark, cx - markW / 2, y, markW, markH); y += markH + 13; }
      ctx.textAlign = "center";
      ctx.textBaseline = "alphabetic";
      ctx.fillStyle = pal.ink;
      ctx.font = "16px " + pal.serif;
      write(ctx, NAME, cx, y + 14, pale ? 0.45 : 0);
      y += 18 + 9;
      ctx.fillStyle = pal.accent;
      ctx.fillRect(cx - 10, y, 20, 1);
      y += 1 + 9;
      ctx.fillStyle = pal.muted;
      ctx.font = "italic 12px " + pal.serif;
      lines.forEach((line, i) => write(ctx, line, cx, y + 11 + i * 15.5, pale ? 0.35 : 0));
      frontTexture.needsUpdate = true;
    };

    /* The back: the LT monogram in a sienna frame. */
    const paintBack = pal => {
      const ctx = sheetStart(backSheet, backTexture, pal);
      const cx = FACE_W / 2, cy = FACE_H / 2 + 8, box = 76, markW = 52, k = markW / 94;
      ctx.strokeStyle = pal.accent;
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - box / 2 + 0.5, cy - box / 2 + 0.5, box - 1, box - 1);
      ctx.translate(cx - markW / 2, cy - 78 * k / 2);
      ctx.scale(k, k);
      ctx.fillStyle = pal.ink;
      LT.forEach(d => ctx.fill(new Path2D(d), "evenodd"));
      backTexture.needsUpdate = true;
    };

    /* The strap: its colour, a faint rib every few threads, and a stitch
       down each edge. */
    let tileRatio = 2;
    const paintStrap = pal => {
      const color = rgb(pal.band, [0.1, 0.1, 0.09]);
      const across = 192, along = across * 2;
      strapSheet.width = across;
      strapSheet.height = along;
      const ctx = strapSheet.getContext("2d");
      ctx.fillStyle = css(color);
      ctx.fillRect(0, 0, across, along);
      const thread = luminance(color) > 0.5 ? [0, 0, 0] : [1, 1, 1];
      ctx.fillStyle = css(thread, 0.05);
      for (let y = 0; y < along; y += 4) ctx.fillRect(0, y, across, 1);
      ctx.fillStyle = css(thread, 0.2);
      for (let y = 0; y < along; y += 14) {
        ctx.fillRect(across * 0.075, y, 2, 8);
        ctx.fillRect(across * 0.925 - 2, y, 2, 8);
      }
      tileRatio = along / across;
      weave.repeat.set(2, 2 * tileRatio);
      strapTexture.needsUpdate = true;
    };

    function paint() {
      const pal = palette();
      const card = rgb(pal.card, [1, 1, 1]), pale = luminance(card) > 0.5;
      paintFront(pal, pale);
      paintBack(pal);
      paintStrap(pal);
      edgeMaterial.color.setRGB(card[0] * 0.92, card[1] * 0.92, card[2] * 0.92, T.SRGBColorSpace);
      pegMaterial.color.set(pal.accent);
      /* A pale card under this light comes out a touch grey beside the
         paper it hangs over, and the sheen of its sheet greys the type on
         it: a little more exposure, and less of that sheen (the clear coat
         over it, which is where the streaks are, is left alone). */
      renderer.toneMappingExposure = pale ? 1.2 : 1;
      frontMaterial.specularIntensity = backMaterial.specularIntensity = pale ? 0.3 : 1;
      if (!raf) render();
      start();
    }

    /* ---- The rope and the card ---- */
    const vectors = () => Array.from({ length: JOINTS + 1 }, () => new T.Vector3());
    const sim = {
      nodes: vectors(), previous: vectors(), velocities: vectors(),
      lengths: new Float64Array(JOINTS), impulses: new Float64Array(JOINTS),
      rest: ROPE / JOINTS,
      anchor: new T.Vector3(0, ANCHOR_Y, 0),
      body: {
        position: new T.Vector3(), previous: new T.Vector3(), velocity: new T.Vector3(),
        quaternion: new T.Quaternion(), previousQuaternion: new T.Quaternion(), angular: new T.Vector3(),
        mass: 1,
        inverseInertia: (() => {
          const t = THICKNESS + BEVEL * 2;
          return new T.Vector3(12 / (CARD_H * CARD_H + t * t), 12 / (CARD_W * CARD_W + t * t), 12 / (CARD_W * CARD_W + CARD_H * CARD_H));
        })(),
        hang: new T.Vector3(0, HANG_Y, 0)
      },
      grab: null, turn: 0, twist: 0, twistRaw: 0, calm: 0
    };
    const scratch = {
      a: new T.Vector3(), b: new T.Vector3(), c: new T.Vector3(), d: new T.Vector3(), e: new T.Vector3(),
      f: new T.Vector3(), g: new T.Vector3(), pin: new T.Vector3(), q: new T.Quaternion(), r: new T.Quaternion()
    };

    const physics = () => {
      const gravity = 40, weight = 40, springy = 0.5, settle = reduced() ? 1 : 0.5;
      return {
        gravity,
        hold: weight * mix(2.2, 5.5, springy),
        stiffness: weight * 10 * JOINTS,
        spring: weight * mix(0.1, 0.4, springy) * JOINTS,
        bandDamping: weight * mix(0.3, 0.08, springy) * JOINTS,
        linearDrag: 0.25 * Math.pow(16, settle),
        angularDrag: 0.5 * Math.pow(12, settle),
        air: 0.15, broadside: 0.5, spinAir: 0.03, nodeDrag: 2, nodeAir: 0.2,
        twist: 30, twistDamping: 3, grip: 40, gripDamping: 6,
        breeze: reduced() ? 0 : BREEZE
      };
    };

    const applyInverseInertia = (body, vector, out) => {
      scratch.r.copy(body.quaternion).invert();
      out.copy(vector).applyQuaternion(scratch.r);
      out.set(out.x * body.inverseInertia.x, out.y * body.inverseInertia.y, out.z * body.inverseInertia.z);
      return out.applyQuaternion(body.quaternion);
    };
    const rotateBody = (q, w) => {
      const qx = q.x, qy = q.y, qz = q.z, qw = q.w;
      q.x += 0.5 * (w.x * qw + w.y * qz - w.z * qy);
      q.y += 0.5 * (w.y * qw + w.z * qx - w.x * qz);
      q.z += 0.5 * (w.z * qw + w.x * qy - w.y * qx);
      q.w += 0.5 * (-w.x * qx - w.y * qy - w.z * qz);
      q.normalize();
    };
    const bodyWeight = (body, r, normal) => {
      const rn = scratch.c.crossVectors(r, normal);
      return 1 / body.mass + rn.dot(applyInverseInertia(body, rn, scratch.d));
    };
    const pushBody = (body, r, impulse) => {
      body.position.addScaledVector(impulse, 1 / body.mass);
      rotateBody(body.quaternion, applyInverseInertia(body, scratch.e.crossVectors(r, impulse), scratch.f));
    };

    /* One link, pulled back toward its length, but only as hard as the
       strap's tension allows in this step: it gives, then it holds. */
    const solveSegment = (i, h, p) => {
      const nodes = sim.nodes, body = sim.body;
      const a = nodes[i];
      const wa = i === 0 ? 0 : NODE_WEIGHT;
      const last = i === JOINTS - 1;
      const r = scratch.g;
      let b = nodes[i + 1];
      if (last) {
        r.copy(body.hang).applyQuaternion(body.quaternion);
        b = scratch.b.copy(body.position).add(r);
      }
      const delta = scratch.a.subVectors(b, a);
      const length = delta.length();
      const stretch = length - sim.rest;
      if (stretch <= 0 || length < 1e-9) return;
      const normal = delta.divideScalar(length);
      const wb = last ? bodyWeight(body, r, normal) : NODE_WEIGHT;
      const rate = (length - sim.lengths[i]) / h;
      const tension = p.hold * Math.tanh((p.stiffness * stretch) / p.hold) + p.spring * stretch + p.bandDamping * Math.max(0, rate);
      const room = tension * h * h - sim.impulses[i];
      if (room <= 0) return;
      const lambda = Math.min(stretch / (wa + wb), room);
      sim.impulses[i] += lambda;
      if (wa) a.addScaledVector(normal, lambda * wa);
      if (last) pushBody(body, r, normal.multiplyScalar(-lambda));
      else b.addScaledVector(normal, -lambda * wb);
    };

    /* The held point of the card, put under the hand. */
    const solvePin = (body, grab, target) => {
      const r = scratch.g.copy(grab.local).applyQuaternion(body.quaternion);
      const delta = scratch.a.copy(target).sub(body.position).sub(r);
      const distance = delta.length();
      if (distance < 1e-9) return;
      const normal = delta.divideScalar(distance);
      const lambda = distance / bodyWeight(body, r, normal);
      pushBody(body, r, normal.multiplyScalar(lambda));
    };

    /* Hanging straight down and still (as it settled in still(), once that
       has run); or, for the drop, laid out level to the right of the clip
       with the card on its side, about to fall. */
    let pose = null;
    const placeHanging = intro => {
      const nodes = sim.nodes, body = sim.body;
      nodes[0].copy(sim.anchor);
      for (let i = 1; i <= JOINTS; i++) {
        if (!intro && pose) { nodes[i].copy(pose[i]); continue; }
        nodes[i].copy(nodes[i - 1]);
        if (intro) nodes[i].x += sim.rest;
        else nodes[i].y -= ROPE / JOINTS;
      }
      body.quaternion.identity();
      if (intro) body.quaternion.setFromAxisAngle(scratch.a.set(0, 0, 1), Math.PI / 2);
      else if (sim.turn) body.quaternion.setFromAxisAngle(scratch.a.set(0, 1, 0), sim.turn);
      body.position.copy(nodes[JOINTS]).sub(scratch.a.copy(body.hang).applyQuaternion(body.quaternion));
      body.previous.copy(body.position);
      body.previousQuaternion.copy(body.quaternion);
      body.velocity.set(0, 0, 0);
      body.angular.set(0, 0, 0);
      for (let i = 0; i <= JOINTS; i++) {
        sim.previous[i].copy(nodes[i]);
        sim.velocities[i].set(0, 0, 0);
        if (i < JOINTS) sim.lengths[i] = nodes[i].distanceTo(nodes[i + 1]);
      }
      if (intro) sim.turn = 0;
      sim.twist = sim.turn;
      sim.twistRaw = twistNow();
      sim.calm = 0;
    };

    /* How far the card has turned about its own upright, from facing out. */
    function twistNow() {
      const q = sim.body.quaternion;
      const up = scratch.a.set(0, 1, 0).applyQuaternion(q);
      const front = scratch.b.set(-up.x * up.z, -up.y * up.z, 1 - up.z * up.z);
      if (front.lengthSq() <= 1e-3) return sim.twistRaw;
      const facing = scratch.d.set(0, 0, 1).applyQuaternion(q);
      return Math.atan2(scratch.e.crossVectors(front, facing).dot(up), front.dot(facing));
    }

    const stepSimulation = (dt, p, time) => {
      const steps = Math.max(1, Math.ceil(dt / MAX_STEP - 1e-6));
      const h = dt / steps;
      const nodes = sim.nodes, previous = sim.previous, velocities = sim.velocities, body = sim.body;
      const windX = p.breeze * (Math.sin(time * 0.53) * 0.7 + Math.sin(time * 1.31 + 1.7) * 0.3) * 3;
      const windZ = p.breeze * Math.sin(time * 0.37 + 0.6) * 2;
      const grab = sim.grab;
      const pin = scratch.pin;
      const nodeDrag = Math.exp(-p.nodeDrag * h);
      const linearDrag = Math.exp(-p.linearDrag * h);
      const angularDrag = Math.exp(-p.angularDrag * h);

      for (let s = 0; s < steps; s++) {
        for (let i = 1; i < JOINTS; i++) {
          const v = velocities[i];
          v.y -= p.gravity * h;
          v.x += windX * h;
          v.z += windZ * h;
          previous[i].copy(nodes[i]);
          nodes[i].addScaledVector(v, h);
        }

        body.previous.copy(body.position);
        body.previousQuaternion.copy(body.quaternion);
        const q = body.quaternion;
        if (grab) {
          /* Held, the card keeps the attitude it was caught in. */
          const turn = scratch.q.copy(grab.rotation).multiply(scratch.r.copy(q).invert());
          if (turn.w < 0) turn.set(-turn.x, -turn.y, -turn.z, -turn.w);
          const torque = scratch.a.set(turn.x, turn.y, turn.z).multiplyScalar(2 * p.grip);
          torque.addScaledVector(body.angular, -p.gripDamping);
          body.angular.addScaledVector(applyInverseInertia(body, torque, scratch.b), h);
        }
        const raw = twistNow();
        let turned = raw - sim.twistRaw;
        if (turned > Math.PI) turned -= Math.PI * 2;
        else if (turned < -Math.PI) turned += Math.PI * 2;
        sim.twist += turned;
        sim.twistRaw = raw;
        const up = scratch.a.set(0, 1, 0).applyQuaternion(q);
        if (!grab) {
          /* The strap untwists: a spring toward the face that should show. */
          const spin = body.angular.dot(up);
          body.angular.addScaledVector(up, (p.twist * (sim.turn - sim.twist) - p.twistDamping * spin) * h);
        }
        body.velocity.y -= p.gravity * h;
        body.velocity.x += windX * 0.35 * h;
        body.velocity.z += windZ * 0.35 * h;
        body.position.addScaledVector(body.velocity, h);
        rotateBody(body.quaternion, scratch.f.copy(body.angular).multiplyScalar(h));

        sim.impulses.fill(0);
        if (grab) pin.lerpVectors(grab.from, grab.target, (s + 1) / steps);
        for (let iteration = 0; iteration < ITERATIONS; iteration++) {
          for (let i = 0; i < JOINTS; i++) solveSegment(i, h, p);
          if (grab) solvePin(body, grab, pin);
        }

        for (let i = 1; i < JOINTS; i++) {
          const v = velocities[i].subVectors(nodes[i], previous[i]).divideScalar(h).multiplyScalar(nodeDrag);
          v.multiplyScalar(1 / (1 + p.nodeAir * v.length() * h));
        }
        body.velocity.subVectors(body.position, body.previous).divideScalar(h);
        const dq = scratch.q.copy(body.previousQuaternion).invert().premultiply(body.quaternion);
        body.angular.set(dq.x, dq.y, dq.z).multiplyScalar((2 / h) * (dq.w < 0 ? -1 : 1));

        /* Air: the card slips edge-on and is slowed broadside. */
        const normal = scratch.a.set(0, 0, 1).applyQuaternion(body.quaternion);
        const across = body.velocity.dot(normal);
        const along = scratch.b.copy(body.velocity).addScaledVector(normal, -across);
        along.multiplyScalar(1 / (1 + p.air * along.length() * h));
        body.velocity.copy(along).addScaledVector(normal, across / (1 + p.broadside * Math.abs(across) * h)).multiplyScalar(linearDrag);
        body.angular.multiplyScalar(angularDrag / (1 + p.spinAir * body.angular.length() * h));
        if (body.velocity.lengthSq() > 3600) body.velocity.setLength(60);
        if (body.angular.lengthSq() > 1600) body.angular.setLength(40);

        nodes[JOINTS].copy(body.hang).applyQuaternion(body.quaternion).add(body.position);
        for (let i = 0; i < JOINTS; i++) sim.lengths[i] = nodes[i].distanceTo(nodes[i + 1]);
      }

      if (grab) grab.from.copy(grab.target);

      let energy = body.velocity.lengthSq() + body.angular.lengthSq() * 0.3;
      for (let i = 1; i < JOINTS; i++) energy += velocities[i].lengthSq() * 0.05;
      sim.calm = energy < 2e-4 ? sim.calm + dt : 0;
    };

    /* A link gives a little under the card's weight. So, once, before
       anything is drawn: let the card hang until it is still, cut the links
       short by what it sagged, and let it hang again. After that its centre
       at rest is the origin, the spacer in the column is the right height,
       and that still pose is what placeHanging puts back. */
    (() => {
      const quiet = Object.assign(physics(), { breeze: 0, linearDrag: 4, angularDrag: 6 });
      const hang = () => {
        placeHanging(false);
        for (let i = 0; i < 120; i++) stepSimulation(1 / 60, quiet, 0);
      };
      hang();
      sim.rest += sim.body.position.y / JOINTS;
      hang();
      pose = sim.nodes.map(node => node.clone());
      placeHanging(false);
    })();

    /* ---- Drawing ---- */
    const points = Array.from({ length: SAMPLES }, () => new T.Vector3());
    const sides = Array.from({ length: SAMPLES }, () => new T.Vector3());
    const bends = BAND_BEND.map(angle => [Math.cos(angle), Math.sin(angle)]);
    const controls = [], mouth = new T.Vector3(), tuck = new T.Vector3();
    const curve = new T.CatmullRomCurve3(controls, false, "centripetal");
    const work = {
      tangent: new T.Vector3(), toCamera: new T.Vector3(), basis: new T.Matrix4(), up: new T.Vector3(),
      across: new T.Vector3(), facing: new T.Vector3(), end: new T.Vector3(), corner: new T.Vector3()
    };

    /* The strap is a ribbon laid along a curve through the rope's joints,
       down into the clamp. It faces the viewer, turns with the card's twist
       toward its lower end, and narrows a little when it is stretched. */
    const updateBand = () => {
      const hang = sim.nodes[JOINTS];
      const reach = EYELET_R + CLAMP_H + 0.05;
      let guide = JOINTS - 1;
      while (guide > 0 && sim.nodes[guide].distanceTo(hang) < reach * 1.1) guide--;
      const axis = work.up.subVectors(sim.nodes[guide], hang);
      if (axis.lengthSq() < 1e-8) axis.set(0, 1, 0).applyQuaternion(sim.body.quaternion);
      axis.normalize();
      mouth.copy(hang).addScaledVector(axis, reach);
      tuck.copy(hang).addScaledVector(axis, EYELET_R + CLAMP_H * 0.35);
      controls.length = 0;
      for (let i = 0; i <= guide; i++) controls.push(sim.nodes[i]);
      controls.push(mouth, tuck);
      curve.updateArcLengths();
      for (let i = 0; i < SAMPLES; i++) curve.getPointAt(i / (SAMPLES - 1), points[i]);
      const length = curve.getLength();
      const held = 1 - mouth.distanceTo(tuck) / Math.max(length, 0.001);
      const position = bandGeometry.getAttribute("position");
      const normal = bandGeometry.getAttribute("normal");
      const uv = bandGeometry.getAttribute("uv");
      const columns = BAND_COLUMNS.length;
      const repeats = ROPE / (STRAP_W * tileRatio);
      const width = STRAP_W / Math.pow(Math.max(1, length / ROPE), 0.35);
      const tangent = work.tangent, toCamera = work.toCamera, across = work.across, facing = work.facing;
      for (let i = 0; i < SAMPLES; i++) {
        tangent.subVectors(points[Math.min(SAMPLES - 1, i + 1)], points[Math.max(0, i - 1)]);
        if (tangent.lengthSq() < 1e-12) tangent.set(0, -1, 0);
        tangent.normalize();
        toCamera.subVectors(camera.position, points[i]).normalize();
        const side = sides[i].crossVectors(toCamera, tangent);
        if (side.lengthSq() < 1e-10) side.copy(i > 0 ? sides[i - 1] : scratch.a.set(1, 0, 0));
        side.normalize();
        if (i > 0 && side.dot(sides[i - 1]) < 0) side.negate();
        const angle = -sim.twist * Math.pow(Math.min(1, i / (SAMPLES - 1) / held), 1.3);
        facing.crossVectors(tangent, side);
        across.copy(side).multiplyScalar(Math.cos(angle)).addScaledVector(facing, Math.sin(angle));
        facing.crossVectors(tangent, across);
        const p = points[i];
        const v = (1 - i / (SAMPLES - 1)) * repeats;
        for (let c = 0; c < columns; c++) {
          const k = i * columns + c;
          const offset = (BAND_COLUMNS[c] - 0.5) * width;
          position.setXYZ(k, p.x + across.x * offset, p.y + across.y * offset, p.z + across.z * offset);
          normal.setXYZ(k,
            facing.x * bends[c][0] + across.x * bends[c][1],
            facing.y * bends[c][0] + across.y * bends[c][1],
            facing.z * bends[c][0] + across.z * bends[c][1]);
          uv.setXY(k, BAND_COLUMNS[c], v);
        }
      }
      work.end.copy(across);
      position.needsUpdate = true;
      normal.needsUpdate = true;
      uv.needsUpdate = true;

      across.copy(work.end).addScaledVector(axis, -work.end.dot(axis)).normalize();
      facing.crossVectors(across, axis).normalize();
      work.basis.makeBasis(across, axis, facing);
      clampGroup.quaternion.setFromRotationMatrix(work.basis);
      clampGroup.position.copy(hang);
    };

    /* The button keeps to the card's outline on the page, so the hand and
       the focus ring find it wherever it has swung. */
    const box = { x: 0, y: 0, w: 0, h: 0 };
    const followCard = () => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (let i = 0; i < 4; i++) {
        const c = work.corner.set(i & 1 ? CARD_W / 2 : -CARD_W / 2, i & 2 ? CARD_H / 2 : -CARD_H / 2, 0)
          .applyQuaternion(sim.body.quaternion).add(sim.body.position).project(camera);
        const x = (c.x * 0.5 + 0.5) * geo.width, y = (-c.y * 0.5 + 0.5) * geo.height;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
      /* Edge-on it is a sliver: keep enough of it to take hold of. */
      const w = Math.max(x1 - x0, 24), h = Math.max(y1 - y0, 24);
      const x = geo.left + (x0 + x1 - w) / 2, y = geo.top + (y0 + y1 - h) / 2;
      if (Math.abs(x - box.x) + Math.abs(y - box.y) + Math.abs(w - box.w) + Math.abs(h - box.h) < 0.5) return;
      box.x = x; box.y = y; box.w = w; box.h = h;
      handle.style.transform = "translate(" + x.toFixed(1) + "px, " + y.toFixed(1) + "px)";
      handle.style.width = w.toFixed(1) + "px";
      handle.style.height = h.toFixed(1) + "px";
    };

    const render = () => {
      if (!world.visible) return;
      cardGroup.position.copy(sim.body.position);
      cardGroup.quaternion.copy(sim.body.quaternion);
      updateBand();
      followCard();
      renderer.render(scene, camera);
    };

    /* ---- The loop ---- */

    const tick = now => {
      raf = 0;
      const dt = clamp((now - last) / 1000, 1 / 240, 1 / 30);
      last = now;
      time += dt;
      const p = physics();
      stepSimulation(dt, p, time);
      const body = sim.body;
      if (!isFinite(body.position.x + body.position.y + body.position.z + body.quaternion.w)) {
        sim.grab = null;
        placeHanging(false);
      }
      render();
      const resting = sim.calm > 1.2 && !sim.grab && p.breeze === 0;
      if (visible && !document.hidden && !resting) raf = requestAnimationFrame(tick);
    };

    function start() {
      if (raf || !visible || !dropped || document.hidden) return;
      sim.calm = 0;
      last = performance.now();
      raf = requestAnimationFrame(tick);
    }

    /* The first time most of the badge's place is on screen. */
    const drop = () => {
      if (dropped) return;
      dropped = true;
      placeHanging(!reduced());
      world.visible = true;
      handle.hidden = false;
      render();
      start();
    };

    /* ---- The hand ---- */
    const raycaster = new T.Raycaster();
    const pointer = new T.Vector2();
    let press = null;

    const aim = event => {
      const rect = canvas.getBoundingClientRect();
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
    };
    const pick = () => {
      cardGroup.updateMatrixWorld();
      return raycaster.intersectObjects([slabMesh, frontMesh, backMesh], false)[0] || null;
    };

    const flip = point => {
      const body = sim.body;
      const up = scratch.a.set(0, 1, 0).applyQuaternion(body.quaternion);
      let direction = sim.turn > 0 ? -1 : 1;
      if (sim.turn === 0) {
        const away = scratch.c.subVectors(point, camera.position).normalize();
        direction = scratch.b.subVectors(point, body.position).cross(away).dot(up) < 0 ? -1 : 1;
      }
      sim.turn = sim.turn === 0 ? Math.PI * direction : 0;
      handle.setAttribute("aria-pressed", sim.turn === 0 ? "false" : "true");
      if (reduced()) {
        placeHanging(false);
        render();
        return;
      }
      body.angular.addScaledVector(up, FLIP_SPIN * direction);
      start();
    };

    const letGo = event => {
      if (!sim.grab) return;
      sim.grab = null;
      handle.removeAttribute("data-held");
      if (press && event.type === "pointerup" && performance.now() - press.time < 450) flip(press.point);
      press = null;
      start();
    };

    handle.addEventListener("pointerdown", event => {
      if (event.button > 0 || !dropped) return;
      aim(event);
      const hit = pick();
      if (!hit) return;
      sim.grab = {
        local: hit.point.clone().sub(sim.body.position).applyQuaternion(sim.body.quaternion.clone().invert()),
        rotation: sim.body.quaternion.clone(),
        reach: hit.distance,
        from: hit.point.clone(),
        target: hit.point.clone()
      };
      press = { x: event.clientX, y: event.clientY, time: performance.now(), point: hit.point.clone() };
      try { handle.setPointerCapture(event.pointerId); } catch (e) { /* a pointer with nothing to capture */ }
      handle.setAttribute("data-held", "");
      event.preventDefault();
      start();
    });
    handle.addEventListener("pointermove", event => {
      if (!sim.grab) return;
      if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 6) press = null;
      aim(event);
      /* The hand can leave the canvas; the card stays inside it. */
      const target = raycaster.ray.at(sim.grab.reach, sim.grab.target);
      target.x = clamp(target.x, -VIEW_W / 2 + 0.5, VIEW_W / 2 - 0.5);
      target.y = clamp(target.y, -VIEW_H / 2 + 0.5, VIEW_H / 2 - 0.5);
      start();
    });
    handle.addEventListener("pointerup", letGo);
    handle.addEventListener("pointercancel", letGo);
    handle.addEventListener("lostpointercapture", letGo);
    handle.addEventListener("keydown", event => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      if (!event.repeat && dropped) flip(sim.body.position);
    });

    /* ---- The page around it ---- */
    const resize = () => {
      canvas.style.left = geo.left + "px";
      canvas.style.top = geo.top + "px";
      canvas.style.width = geo.width + "px";
      canvas.style.height = geo.height + "px";
      renderer.setPixelRatio(geo.dpr);
      renderer.setSize(geo.width, geo.height, false);
      box.w = 0;                   // the button is placed again
      paint();
      render();
    };

    const onScreen = new IntersectionObserver(seen => {
      visible = seen[seen.length - 1].isIntersecting;
      if (visible) start();
    });
    onScreen.observe(canvas);
    let heard = false;
    const arrival = new IntersectionObserver(seen => {
      heard = true;
      if (seen.some(en => en.isIntersecting)) { arrival.disconnect(); drop(); }
    }, { threshold: 0.5 });
    arrival.observe(space);
    /* A browser always reports once right after observe(); one that has
       said nothing after two seconds never will (some embedded browsers),
       so the badge is hung anyway. As in heart.js. */
    setTimeout(() => { if (!heard) { arrival.disconnect(); visible = true; drop(); } }, 2000);

    document.addEventListener("visibilitychange", () => { if (!document.hidden) start(); });

    /* The theme turning: the toggle sets data-theme, the system flips the
       media query. Either way the faces are painted again. */
    new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    if (dark.addEventListener) dark.addEventListener("change", paint);
    if (motion.addEventListener) motion.addEventListener("change", start);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(paint);

    resize();
    return { resize };
  }

  /* ----------------------------------------------------------- 4. Start -- */
  function sync() {
    if (narrow()) return;
    if (!reserved && !asked) reserve();
    else measure();
  }
  window.addEventListener("resize", sync);
  if (small.addEventListener) small.addEventListener("change", sync);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(measure);
  sync();
})();
