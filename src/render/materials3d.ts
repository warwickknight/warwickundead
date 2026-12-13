import * as THREE from 'three';

export interface WorldMaterials3D {
  grass: THREE.MeshLambertMaterial;
  asphalt: THREE.MeshLambertMaterial;
  pavement: THREE.MeshLambertMaterial;
  floorWood: THREE.MeshLambertMaterial;
  floorTile: THREE.MeshLambertMaterial;
  rubble: THREE.MeshLambertMaterial;
  railway: THREE.MeshLambertMaterial;

  // Varied British suburban house facades (mapped v: 0..1 ground-to-eaves)
  facadeBrick: THREE.MeshLambertMaterial;
  facadeHalfWhite: THREE.MeshLambertMaterial;
  facadeDarkClad: THREE.MeshLambertMaterial;
  facadeWhiteRender: THREE.MeshLambertMaterial;
  facadeShop: THREE.MeshLambertMaterial;

  brickWall: THREE.MeshLambertMaterial;
  interiorWall: THREE.MeshLambertMaterial;
  fence: THREE.MeshLambertMaterial;
  windowGlass: THREE.MeshLambertMaterial;
  doorWood: THREE.MeshLambertMaterial;
  barricadeWood: THREE.MeshLambertMaterial;
  barricadeScrap: THREE.MeshLambertMaterial;
  carHull: THREE.MeshLambertMaterial;
  border: THREE.MeshLambertMaterial;
  roofResidential: THREE.MeshLambertMaterial;
  roofSlate: THREE.MeshLambertMaterial;
  roofShop: THREE.MeshLambertMaterial;
  solarPanel: THREE.MeshStandardMaterial;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createCanvasMaterial(
  width: number,
  height: number,
  seed: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, rand: () => number) => void,
  opts: { transparent?: boolean; opacity?: number; clampY?: boolean } = {}
): THREE.MeshLambertMaterial {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    draw(ctx, width, height, mulberry32(seed));
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = opts.clampY ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.magFilter = THREE.LinearFilter;
  tex.minFilter = THREE.LinearMipmapLinearFilter;

  return new THREE.MeshLambertMaterial({
    map: tex,
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
  });
}

function drawBrickRegion(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  w: number,
  h: number,
  rand: () => number,
  baseR = 134,
  baseG = 72,
  baseB = 55
): void {
  ctx.fillStyle = '#8b8378';
  ctx.fillRect(x0, y0, w, h);
  const bh = 8;
  const bw = 16;
  const rows = Math.ceil(h / bh);
  const cols = Math.ceil(w / bw) + 1;
  for (let row = 0; row < rows; row++) {
    const y = y0 + row * bh;
    const offset = (row % 2) * (bw / 2);
    for (let col = -1; col < cols; col++) {
      const x = x0 + col * bw + offset;
      const v = Math.floor((rand() - 0.5) * 26);
      ctx.fillStyle = `rgb(${baseR + v}, ${baseG + Math.floor(v * 0.6)}, ${baseB + Math.floor(v * 0.5)})`;
      ctx.fillRect(x + 1, y + 1, bw - 2, bh - 2);
    }
  }
}

function drawUpvcWindow(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  panes = 2
): void {
  // Subtle brick/stone lintel & sill
  ctx.fillStyle = '#47433e';
  ctx.fillRect(x - 3, y - 4, w + 6, 4);
  ctx.fillStyle = '#d4d4d8';
  ctx.fillRect(x - 3, y + h, w + 6, 5);

  // White uPVC outer frame
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(x, y, w, h);

  // Dark reflective glass interior
  const pad = 4;
  const gx = x + pad;
  const gy = y + pad;
  const gw = w - pad * 2;
  const gh = h - pad * 2;

  const grad = ctx.createLinearGradient(gx, gy, gx + gw, gy + gh);
  grad.addColorStop(0, '#2a3644');
  grad.addColorStop(0.5, '#1b242f');
  grad.addColorStop(1, '#314152');
  ctx.fillStyle = grad;
  ctx.fillRect(gx, gy, gw, gh);

  // Subtle sky reflection diagonal streak
  ctx.fillStyle = 'rgba(200, 220, 240, 0.14)';
  ctx.beginPath();
  ctx.moveTo(gx + 2, gy + 2);
  ctx.lineTo(gx + gw * 0.55, gy + 2);
  ctx.lineTo(gx + gw * 0.2, gy + gh - 2);
  ctx.lineTo(gx + 2, gy + gh - 2);
  ctx.closePath();
  ctx.fill();

  // White mullions & transom
  ctx.fillStyle = '#f1f5f9';
  for (let i = 1; i < panes; i++) {
    const mx = gx + (gw * i) / panes - 2;
    ctx.fillRect(mx, gy, 4, gh);
  }
  ctx.fillRect(gx, gy + gh * 0.32, gw, 3);
}

function drawRoofFascia(ctx: CanvasRenderingContext2D, w: number): void {
  // Top of Canvas (y = 0) corresponds to v = 1 (eaves)
  ctx.fillStyle = '#1e242b'; // dark gutter
  ctx.fillRect(0, 0, w, 5);
  ctx.fillStyle = '#f1f5f9'; // crisp white fascia board
  ctx.fillRect(0, 5, w, 9);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)'; // eave shadow
  ctx.fillRect(0, 14, w, 6);
}

function drawHouseFacade(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rand: () => number,
  style: 'brick' | 'halfWhite' | 'darkClad' | 'whiteRender'
): void {
  const splitY = Math.floor(h * 0.48);

  // Lower storey (y = splitY .. h)
  if (style === 'whiteRender') {
    ctx.fillStyle = '#e5e7e2';
    ctx.fillRect(0, splitY, w, h - splitY);
    for (let i = 0; i < 600; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)';
      ctx.fillRect(Math.floor(rand() * w), splitY + Math.floor(rand() * (h - splitY)), 2, 2);
    }
    // Low brick plinth at base
    drawBrickRegion(ctx, 0, h - 22, w, 22, rand, 120, 68, 54);
  } else {
    drawBrickRegion(ctx, 0, splitY, w, h - splitY, rand, 134, 72, 55);
  }

  // Upper storey (y = 0 .. splitY)
  if (style === 'brick') {
    drawBrickRegion(ctx, 0, 0, w, splitY, rand, 132, 70, 54);
  } else if (style === 'halfWhite' || style === 'whiteRender') {
    ctx.fillStyle = '#e8eae4';
    ctx.fillRect(0, 0, w, splitY);
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * splitY), 2, 2);
    }
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.fillRect(0, splitY - 3, w, 3);
  } else if (style === 'darkClad') {
    // Dark brown/charcoal horizontal timber weatherboard cladding (signature Paddocks look!)
    ctx.fillStyle = '#2d2724';
    ctx.fillRect(0, 0, w, splitY);
    for (let y = 0; y < splitY; y += 10) {
      const v = Math.floor((rand() - 0.5) * 10);
      ctx.fillStyle = `rgb(${54 + v}, ${45 + v}, ${40 + v})`;
      ctx.fillRect(0, y, w, 8);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(0, y + 8, w, 2);
    }
  }

  // Ground floor: large living room window + front/porch door
  drawUpvcWindow(ctx, 26, splitY + 26, 86, 58, 3);
  // Subtle front door / porch recess on right half
  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(154, splitY + 24, 58, h - splitY - 24);
  ctx.fillStyle = '#334155';
  ctx.fillRect(160, splitY + 30, 46, h - splitY - 30);
  // Door glass upper panel
  ctx.fillStyle = '#475569';
  ctx.fillRect(166, splitY + 38, 34, 32);
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(196, splitY + 78, 5, 10);

  // First floor: two crisp bedroom uPVC windows
  drawUpvcWindow(ctx, 26, 38, 82, 54, 2);
  drawUpvcWindow(ctx, 148, 38, 82, 54, 2);

  // White fascia & dark guttering along top edge
  drawRoofFascia(ctx, w);
}

export function createSkyDomeTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Rich British overcast sky gradient with bright silver-blue horizon haze
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0.0, '#4e5d6e');
    grad.addColorStop(0.24, '#6d7f92');
    grad.addColorStop(0.45, '#99a8b8');
    grad.addColorStop(0.54, '#bac5d0');
    grad.addColorStop(0.65, '#8c99a6');
    grad.addColorStop(1.0, '#4a535d');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Multi-layered stratocumulus British clouds with sunlit tops and shaded undersides
    const rand = mulberry32(4242);
    for (let i = 0; i < 210; i++) {
      const cx = rand() * w;
      const cy = 24 + rand() * (h * 0.43);
      const rx = 40 + rand() * 125;
      const ry = 10 + rand() * 28;
      const bright = rand() > 0.42;
      const cGrad = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx);
      if (bright) {
        cGrad.addColorStop(0, 'rgba(242, 246, 250, 0.32)');
        cGrad.addColorStop(0.55, 'rgba(218, 226, 236, 0.16)');
        cGrad.addColorStop(1, 'rgba(218, 226, 236, 0)');
      } else {
        cGrad.addColorStop(0, 'rgba(58, 68, 82, 0.3)');
        cGrad.addColorStop(0.6, 'rgba(72, 82, 96, 0.14)');
        cGrad.addColorStop(1, 'rgba(72, 82, 96, 0)');
      }
      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(1, ry / rx);
      ctx.fillStyle = cGrad;
      ctx.beginPath();
      ctx.arc(0, 0, rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createGlowSpriteTexture(colorHex = '#ffae42'): THREE.CanvasTexture {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
    grad.addColorStop(0, '#fff7d6');
    grad.addColorStop(0.22, colorHex);
    grad.addColorStop(0.55, 'rgba(255, 160, 50, 0.18)');
    grad.addColorStop(1, 'rgba(255, 160, 50, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, s, s);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createWorldMaterials3D(): WorldMaterials3D {
  const grass = createCanvasMaterial(128, 128, 101, (ctx, s, _h, rand) => {
    ctx.fillStyle = '#435e34';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1000; i++) {
      const x = Math.floor(rand() * s);
      const y = Math.floor(rand() * s);
      const v = rand();
      ctx.fillStyle = v < 0.4 ? '#354d28' : v < 0.8 ? '#4f6d3c' : '#5e7e46';
      ctx.fillRect(x, y, 2, 3);
    }
  });

  const asphalt = createCanvasMaterial(128, 128, 202, (ctx, s, _h, rand) => {
    ctx.fillStyle = '#3a3e43';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 1400; i++) {
      const x = Math.floor(rand() * s);
      const y = Math.floor(rand() * s);
      const shade = 48 + Math.floor(rand() * 26);
      ctx.fillStyle = `rgb(${shade}, ${shade + 1}, ${shade + 3})`;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = 'rgba(22, 24, 28, 0.35)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(12, 20);
    ctx.lineTo(50, 34);
    ctx.lineTo(72, 66);
    ctx.stroke();
  });

  const pavement = createCanvasMaterial(128, 128, 303, (ctx, s, _h, rand) => {
    ctx.fillStyle = '#8b9094';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 650; i++) {
      const x = Math.floor(rand() * s);
      const y = Math.floor(rand() * s);
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.07)';
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.strokeStyle = 'rgba(52, 56, 62, 0.4)';
    ctx.lineWidth = 2;
    for (let p = 0; p < s; p += 32) {
      ctx.beginPath();
      ctx.moveTo(p + 0.5, 0);
      ctx.lineTo(p + 0.5, s);
      ctx.moveTo(0, p + 0.5);
      ctx.lineTo(s, p + 0.5);
      ctx.stroke();
    }
  });

  const floorWood = createCanvasMaterial(128, 128, 404, (ctx, s, _h, rand) => {
    ctx.fillStyle = '#825f41';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 16) {
      const tone = Math.floor((rand() - 0.5) * 16);
      ctx.fillStyle = `rgb(${130 + tone}, ${95 + tone}, ${65 + tone})`;
      ctx.fillRect(0, y, s, 15);
      ctx.fillStyle = 'rgba(40, 24, 12, 0.45)';
      ctx.fillRect(0, y + 15, s, 1);
    }
  });

  const floorTile = createCanvasMaterial(64, 64, 505, (ctx, s) => {
    ctx.fillStyle = '#8e98a2';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 32) {
      for (let x = 0; x < s; x += 32) {
        const alt = ((x + y) / 32) % 2 === 0;
        ctx.fillStyle = alt ? '#99a3ad' : '#858f99';
        ctx.fillRect(x + 1, y + 1, 30, 30);
      }
    }
  });

  const rubble = createCanvasMaterial(128, 128, 606, (ctx, s, _h, rand) => {
    ctx.fillStyle = '#524b44';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 320; i++) {
      const x = Math.floor(rand() * s);
      const y = Math.floor(rand() * s);
      const w = 3 + Math.floor(rand() * 7);
      const h = 3 + Math.floor(rand() * 6);
      const pick = rand();
      ctx.fillStyle = pick < 0.35 ? '#845546' : pick < 0.7 ? '#75706a' : '#3a342f';
      ctx.fillRect(x, y, w, h);
    }
  });

  const railway = createCanvasMaterial(64, 64, 707, (ctx, s, _h, rand) => {
    ctx.fillStyle = '#4c4844';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 350; i++) {
      const x = Math.floor(rand() * s);
      const y = Math.floor(rand() * s);
      ctx.fillStyle = rand() > 0.5 ? '#615d58' : '#373430';
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.fillStyle = '#362519';
    for (let x = 4; x < s; x += 16) {
      ctx.fillRect(x, 2, 5, s - 4);
    }
    ctx.fillStyle = '#9aa3ad';
    ctx.fillRect(0, 14, s, 4);
    ctx.fillRect(0, 44, s, 4);
  });

  // 4 distinct British suburban facades (256x256, v clamped 0..1)
  const facadeBrick = createCanvasMaterial(
    256,
    256,
    801,
    (ctx, w, h, rand) => drawHouseFacade(ctx, w, h, rand, 'brick'),
    { clampY: true }
  );
  const facadeHalfWhite = createCanvasMaterial(
    256,
    256,
    802,
    (ctx, w, h, rand) => drawHouseFacade(ctx, w, h, rand, 'halfWhite'),
    { clampY: true }
  );
  const facadeDarkClad = createCanvasMaterial(
    256,
    256,
    803,
    (ctx, w, h, rand) => drawHouseFacade(ctx, w, h, rand, 'darkClad'),
    { clampY: true }
  );
  const facadeWhiteRender = createCanvasMaterial(
    256,
    256,
    804,
    (ctx, w, h, rand) => drawHouseFacade(ctx, w, h, rand, 'whiteRender'),
    { clampY: true }
  );

  // St John's high-street retail shopfront (ground shop window + fascia sign + brick flats above)
  const facadeShop = createCanvasMaterial(
    256,
    256,
    805,
    (ctx, w, h, rand) => {
      const fasciaY = Math.floor(h * 0.44);
      // Upper flats in red brick
      drawBrickRegion(ctx, 0, 0, w, fasciaY, rand, 128, 72, 58);
      drawUpvcWindow(ctx, 28, 34, 76, 52, 2);
      drawUpvcWindow(ctx, 152, 34, 76, 52, 2);
      drawRoofFascia(ctx, w);

      // Shop fascia signboard
      ctx.fillStyle = '#1e3a5f';
      ctx.fillRect(0, fasciaY, w, 26);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, fasciaY + 24, w, 3);
      ctx.fillStyle = 'rgba(248, 250, 252, 0.65)';
      ctx.fillRect(24, fasciaY + 9, 130, 6);

      // Ground shopfront surround + large display window
      ctx.fillStyle = '#272c33';
      ctx.fillRect(0, fasciaY + 27, w, h - fasciaY - 27);
      drawUpvcWindow(ctx, 16, fasciaY + 36, 146, 86, 3);
      // Shop entrance door
      ctx.fillStyle = '#e2e8f0';
      ctx.fillRect(178, fasciaY + 36, 58, h - fasciaY - 36);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(184, fasciaY + 42, 46, h - fasciaY - 46);
    },
    { clampY: true }
  );

  const brickWall = createCanvasMaterial(128, 128, 808, (ctx, w, h, rand) => {
    drawBrickRegion(ctx, 0, 0, w, h, rand, 132, 70, 56);
  });

  const interiorWall = createCanvasMaterial(64, 64, 818, (ctx, s, _h, rand) => {
    ctx.fillStyle = '#cfc9be';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.03)' : 'rgba(255,255,255,0.04)';
      ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 3, 3);
    }
  });

  const fence = createCanvasMaterial(128, 128, 828, (ctx, s, _h, rand) => {
    ctx.fillStyle = '#5a4129';
    ctx.fillRect(0, 0, s, s);
    for (let x = 0; x < s; x += 16) {
      const v = Math.floor((rand() - 0.5) * 18);
      ctx.fillStyle = `rgb(${120 + v}, ${88 + v}, ${58 + v})`;
      ctx.fillRect(x + 1, 0, 14, s);
    }
    ctx.fillStyle = '#4a3520';
    ctx.fillRect(0, 22, s, 8);
    ctx.fillRect(0, s - 30, s, 8);
  });

  const windowGlass = createCanvasMaterial(
    64,
    64,
    838,
    (ctx, s) => {
      ctx.fillStyle = '#8ecae6';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, s - 4, s - 4);
    },
    { transparent: true, opacity: 0.55 }
  );

  const doorWood = createCanvasMaterial(64, 64, 848, (ctx, s) => {
    ctx.fillStyle = '#6f4726';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#4a2e16';
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, s - 12, s / 2 - 10);
    ctx.strokeRect(6, s / 2 + 4, s - 12, s / 2 - 10);
    ctx.fillStyle = '#e2c044';
    ctx.beginPath();
    ctx.arc(s - 12, s / 2, 3, 0, Math.PI * 2);
    ctx.fill();
  });

  const barricadeWood = createCanvasMaterial(64, 64, 858, (ctx, s, _h, rand) => {
    ctx.fillStyle = '#9b6b3e';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 16) {
      const v = Math.floor((rand() - 0.5) * 18);
      ctx.fillStyle = `rgb(${164 + v}, ${114 + v}, ${68 + v})`;
      ctx.fillRect(0, y + 1, s, 13);
    }
  });

  const barricadeScrap = createCanvasMaterial(64, 64, 868, (ctx, s, _h, rand) => {
    ctx.fillStyle = '#5c6672';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 6; i++) {
      ctx.fillStyle = i % 2 === 0 ? '#6e7985' : '#4a535e';
      ctx.fillRect(0, i * 11, s, 9);
    }
    for (let i = 0; i < 60; i++) {
      ctx.fillStyle = 'rgba(130, 68, 35, 0.35)';
      ctx.fillRect(Math.floor(rand() * s), Math.floor(rand() * s), 4, 4);
    }
  });

  const carHull = createCanvasMaterial(64, 64, 878, (ctx, s) => {
    ctx.fillStyle = '#4b5c6e';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#2d3748';
    ctx.lineWidth = 3;
    ctx.strokeRect(2, 2, s - 4, s - 4);
  });

  const border = createCanvasMaterial(64, 64, 888, (ctx, s) => {
    ctx.fillStyle = '#24292f';
    ctx.fillRect(0, 0, s, s);
    ctx.strokeStyle = '#b4831e';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(-16, s);
    ctx.lineTo(s, -16);
    ctx.moveTo(0, s + 16);
    ctx.lineTo(s + 16, 0);
    ctx.stroke();
  });

  const roofResidential = createCanvasMaterial(128, 128, 909, (ctx, s, _h, rand) => {
    ctx.fillStyle = '#5e3c30';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 12) {
      const shift = (y / 12) % 2 === 0 ? 0 : 10;
      for (let x = -10; x < s; x += 20) {
        const v = Math.floor((rand() - 0.5) * 18);
        ctx.fillStyle = `rgb(${102 + v}, ${66 + v}, ${54 + v})`;
        ctx.fillRect(x + shift, y, 18, 10);
      }
      ctx.fillStyle = 'rgba(20, 10, 8, 0.32)';
      ctx.fillRect(0, y + 10, s, 2);
    }
  });

  const roofSlate = createCanvasMaterial(128, 128, 919, (ctx, s, _h, rand) => {
    ctx.fillStyle = '#3b3e42';
    ctx.fillRect(0, 0, s, s);
    for (let y = 0; y < s; y += 12) {
      const shift = (y / 12) % 2 === 0 ? 0 : 10;
      for (let x = -10; x < s; x += 20) {
        const v = Math.floor((rand() - 0.5) * 14);
        ctx.fillStyle = `rgb(${68 + v}, ${70 + v}, ${74 + v})`;
        ctx.fillRect(x + shift, y, 18, 10);
      }
      ctx.fillStyle = 'rgba(12, 14, 16, 0.35)';
      ctx.fillRect(0, y + 10, s, 2);
    }
  });

  const roofShop = createCanvasMaterial(128, 128, 1010, (ctx, s, _h, rand) => {
    ctx.fillStyle = '#404751';
    ctx.fillRect(0, 0, s, s);
    for (let i = 0; i < 400; i++) {
      const x = Math.floor(rand() * s);
      const y = Math.floor(rand() * s);
      ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.1)';
      ctx.fillRect(x, y, 2, 2);
    }
  });

  // Solar panel array material (visible on several Paddocks roofs in the aerial photos!)
  const solarCanvas = document.createElement('canvas');
  solarCanvas.width = 64;
  solarCanvas.height = 64;
  const sCtx = solarCanvas.getContext('2d');
  if (sCtx) {
    sCtx.fillStyle = '#172554';
    sCtx.fillRect(0, 0, 64, 64);
    sCtx.strokeStyle = '#60a5fa';
    sCtx.lineWidth = 1;
    for (let i = 0; i <= 64; i += 16) {
      sCtx.beginPath();
      sCtx.moveTo(i, 0);
      sCtx.lineTo(i, 64);
      sCtx.moveTo(0, i);
      sCtx.lineTo(64, i);
      sCtx.stroke();
    }
  }
  const solarTex = new THREE.CanvasTexture(solarCanvas);
  solarTex.wrapS = THREE.RepeatWrapping;
  solarTex.wrapT = THREE.RepeatWrapping;
  solarTex.colorSpace = THREE.SRGBColorSpace;
  const solarPanel = new THREE.MeshStandardMaterial({
    map: solarTex,
    roughness: 0.22,
    metalness: 0.45,
  });

  return {
    grass,
    asphalt,
    pavement,
    floorWood,
    floorTile,
    rubble,
    railway,
    facadeBrick,
    facadeHalfWhite,
    facadeDarkClad,
    facadeWhiteRender,
    facadeShop,
    brickWall,
    interiorWall,
    fence,
    windowGlass,
    doorWood,
    barricadeWood,
    barricadeScrap,
    carHull,
    border,
    roofResidential,
    roofSlate,
    roofShop,
    solarPanel,
  };
}
