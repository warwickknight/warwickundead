import * as THREE from 'three';

/**
 * High-craft procedural PBR materials (albedo + bump maps + weathering)
 * for The Paddocks & St John's. 100% asset-free (HTML5 Canvas generated).
 */
export interface PaddocksMaterials {
  asphalt: THREE.MeshStandardMaterial;
  driveway: THREE.MeshStandardMaterial;
  pavement: THREE.MeshStandardMaterial;
  kerb: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  brickRed: THREE.MeshStandardMaterial;
  brickWarm: THREE.MeshStandardMaterial;
  whiteRender: THREE.MeshStandardMaterial;
  darkCladding: THREE.MeshStandardMaterial;
  roofBrown: THREE.MeshStandardMaterial;
  roofSlate: THREE.MeshStandardMaterial;
  solarPanel: THREE.MeshStandardMaterial;
  woodFence: THREE.MeshStandardMaterial;
  whiteUpvc: THREE.MeshStandardMaterial;
  windowGlass: THREE.MeshStandardMaterial;
  darkTrim: THREE.MeshStandardMaterial;
  yellowLine: THREE.MeshStandardMaterial;
  bark: THREE.MeshStandardMaterial;
  foliageDark: THREE.MeshStandardMaterial;
  foliageMid: THREE.MeshStandardMaterial;
  foliageWarm: THREE.MeshStandardMaterial;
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

function makeCanvasTex(
  w: number,
  h: number,
  seed: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number, rand: () => number) => void,
  repeatX = 1,
  repeatY = 1,
  isColor = true
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  if (ctx) draw(ctx, w, h, mulberry32(seed));
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 4;
  return tex;
}

function makeBrickPair(
  seed: number,
  rBase: number,
  gBase: number,
  bBase: number
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const map = makeCanvasTex(256, 256, seed, (ctx, w, h, rand) => {
    ctx.fillStyle = '#9c968b'; // mortar
    ctx.fillRect(0, 0, w, h);
    const bh = 12;
    const bw = 28;
    for (let row = 0; row < h / bh; row++) {
      const y = row * bh;
      const off = (row % 2) * (bw / 2);
      for (let col = -1; col <= w / bw + 1; col++) {
        const x = col * bw + off;
        const v = Math.floor((rand() - 0.5) * 32);
        const r = Math.max(20, Math.min(240, rBase + v));
        const g = Math.max(20, Math.min(240, gBase + Math.floor(v * 0.65)));
        const b = Math.max(20, Math.min(240, bBase + Math.floor(v * 0.5)));
        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
        ctx.fillRect(x + 2, y + 2, bw - 3, bh - 3);
        // Subtle highlight along top edge & weathering speck
        ctx.fillStyle = 'rgba(255,255,255,0.06)';
        ctx.fillRect(x + 2, y + 2, bw - 3, 2);
        if (rand() < 0.25) {
          ctx.fillStyle = 'rgba(25, 22, 18, 0.14)';
          ctx.fillRect(x + 4 + rand() * 14, y + 3, 6, bh - 5);
        }
      }
    }
    // Subtle organic grime / damp streaks
    for (let i = 0; i < 14; i++) {
      const gx = rand() * w;
      const gy = rand() * h;
      const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, 26);
      grad.addColorStop(0, 'rgba(32, 36, 26, 0.14)');
      grad.addColorStop(1, 'rgba(32, 36, 26, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(gx - 26, gy - 26, 52, 52);
    }
  });

  const bumpMap = makeCanvasTex(
    256,
    256,
    seed + 50,
    (ctx, w, h, rand) => {
      ctx.fillStyle = '#303030'; // recessed mortar joints
      ctx.fillRect(0, 0, w, h);
      const bh = 12;
      const bw = 28;
      for (let row = 0; row < h / bh; row++) {
        const y = row * bh;
        const off = (row % 2) * (bw / 2);
        for (let col = -1; col <= w / bw + 1; col++) {
          const x = col * bw + off;
          const s = 185 + Math.floor((rand() - 0.5) * 40);
          ctx.fillStyle = `rgb(${s},${s},${s})`;
          ctx.fillRect(x + 2, y + 2, bw - 3, bh - 3);
        }
      }
    },
    1,
    1,
    false
  );

  return { map, bumpMap };
}

function makeRoofTilePair(
  seed: number,
  rBase: number,
  gBase: number,
  bBase: number
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const map = makeCanvasTex(256, 256, seed, (ctx, w, h, rand) => {
    ctx.fillStyle = `rgb(${rBase - 20}, ${gBase - 16}, ${bBase - 14})`;
    ctx.fillRect(0, 0, w, h);
    const th = 16;
    const tw = 22;
    for (let row = 0; row < h / th; row++) {
      const y = row * th;
      const off = (row % 2) * (tw / 2);
      for (let col = -1; col <= w / tw + 1; col++) {
        const x = col * tw + off;
        const v = Math.floor((rand() - 0.5) * 22);
        ctx.fillStyle = `rgb(${rBase + v}, ${gBase + v}, ${bBase + v})`;
        ctx.fillRect(x + 1, y + 1, tw - 2, th - 3);
        // Subtle UK roof moss/lichen patch on select tiles
        if (rand() < 0.08) {
          ctx.fillStyle = 'rgba(84, 108, 52, 0.35)';
          ctx.fillRect(x + 3, y + 4, tw - 6, th - 7);
        }
      }
      ctx.fillStyle = 'rgba(0,0,0,0.38)';
      ctx.fillRect(0, y + th - 2, w, 2);
    }
  });

  const bumpMap = makeCanvasTex(
    256,
    256,
    seed + 60,
    (ctx, w, h) => {
      ctx.fillStyle = '#404040';
      ctx.fillRect(0, 0, w, h);
      const th = 16;
      const tw = 22;
      for (let row = 0; row < h / th; row++) {
        const y = row * th;
        const off = (row % 2) * (tw / 2);
        for (let col = -1; col <= w / tw + 1; col++) {
          const x = col * tw + off;
          const grad = ctx.createLinearGradient(0, y, 0, y + th);
          grad.addColorStop(0, '#909090');
          grad.addColorStop(0.8, '#e8e8e8');
          grad.addColorStop(1, '#252525');
          ctx.fillStyle = grad;
          ctx.fillRect(x + 1, y + 1, tw - 2, th - 2);
        }
      }
    },
    1,
    1,
    false
  );

  return { map, bumpMap };
}

function makeFoliageMaterial(seed: number, palette: [string, string, string, string]): THREE.MeshStandardMaterial {
  const map = makeCanvasTex(128, 128, seed, (ctx, w, h, rand) => {
    ctx.fillStyle = palette[0];
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 380; i++) {
      const lx = rand() * w;
      const ly = rand() * h;
      const rx = 4 + rand() * 7;
      const ry = 3 + rand() * 5;
      ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(rand() * Math.PI);
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  });

  const bumpMap = makeCanvasTex(
    128,
    128,
    seed + 30,
    (ctx, w, h, rand) => {
      ctx.fillStyle = '#555';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 320; i++) {
        const shade = 110 + Math.floor(rand() * 130);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.beginPath();
        ctx.arc(rand() * w, rand() * h, 3 + rand() * 5, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    1,
    1,
    false
  );

  return new THREE.MeshStandardMaterial({
    map,
    bumpMap,
    bumpScale: 0.08,
    roughness: 0.9,
    metalness: 0.0,
  });
}

export function createPaddocksMaterials(): PaddocksMaterials {
  // Weathered UK Tarmac with aggregate bump & faint tar cracks
  const asphaltTex = makeCanvasTex(
    256,
    256,
    101,
    (ctx, w, h, rand) => {
      ctx.fillStyle = '#44474b';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 7500; i++) {
        const s = 50 + Math.floor(rand() * 38);
        ctx.fillStyle = `rgb(${s}, ${s + 1}, ${s + 3})`;
        ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 2, 2);
      }
      ctx.fillStyle = 'rgba(22, 24, 28, 0.16)';
      ctx.fillRect(0, 42, w, 46);
      ctx.fillRect(0, 166, w, 46);
      // Faint tarmac crack
      ctx.strokeStyle = 'rgba(18, 20, 24, 0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(20, 10);
      ctx.lineTo(54, 48);
      ctx.lineTo(68, 95);
      ctx.lineTo(95, 130);
      ctx.stroke();
    },
    0.25,
    0.25
  );
  const asphaltBump = makeCanvasTex(
    256,
    256,
    1011,
    (ctx, w, h, rand) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 6000; i++) {
        const s = 60 + Math.floor(rand() * 140);
        ctx.fillStyle = `rgb(${s},${s},${s})`;
        ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 2, 2);
      }
    },
    0.25,
    0.25,
    false
  );

  // Block-paved British driveway with bump relief
  const drivewayTex = makeCanvasTex(
    128,
    128,
    102,
    (ctx, w, h, rand) => {
      ctx.fillStyle = '#5c5752';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) {
        const off = (y / 8) % 2 === 0 ? 0 : 8;
        for (let x = -8; x < w; x += 16) {
          const v = Math.floor((rand() - 0.5) * 24);
          ctx.fillStyle = `rgb(${122 + v}, ${110 + v}, ${100 + v})`;
          ctx.fillRect(x + off + 1, y + 1, 14, 6);
        }
      }
    },
    0.5,
    0.5
  );
  const drivewayBump = makeCanvasTex(
    128,
    128,
    1021,
    (ctx, w, h) => {
      ctx.fillStyle = '#303030';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) {
        const off = (y / 8) % 2 === 0 ? 0 : 8;
        for (let x = -8; x < w; x += 16) {
          ctx.fillStyle = '#d4d4d4';
          ctx.fillRect(x + off + 1, y + 1, 14, 6);
        }
      }
    },
    0.5,
    0.5,
    false
  );

  // Concrete UK paving slabs with joint bump map
  const pavementTex = makeCanvasTex(
    128,
    128,
    103,
    (ctx, w, h, rand) => {
      ctx.fillStyle = '#8e9193';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 1400; i++) {
        ctx.fillStyle = rand() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.08)';
        ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 2, 2);
      }
      ctx.strokeStyle = 'rgba(48, 52, 56, 0.42)';
      ctx.lineWidth = 2;
      for (let p = 0; p < w; p += 32) {
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, h);
        ctx.moveTo(0, p);
        ctx.lineTo(w, p);
        ctx.stroke();
      }
    },
    0.5,
    0.5
  );
  const pavementBump = makeCanvasTex(
    128,
    128,
    1031,
    (ctx, w, h) => {
      ctx.fillStyle = '#d0d0d0';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#303030';
      ctx.lineWidth = 3;
      for (let p = 0; p < w; p += 32) {
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, h);
        ctx.moveTo(0, p);
        ctx.lineTo(w, p);
        ctx.stroke();
      }
    },
    0.5,
    0.5,
    false
  );

  // Lush UK suburban lawn grass
  const grassTex = makeCanvasTex(
    256,
    256,
    104,
    (ctx, w, h, rand) => {
      ctx.fillStyle = '#446030';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 7000; i++) {
        const x = Math.floor(rand() * w);
        const y = Math.floor(rand() * h);
        const r = rand();
        ctx.fillStyle =
          r < 0.35 ? '#354d25' : r < 0.7 ? '#4f6e38' : r < 0.9 ? '#618042' : '#717d3e';
        ctx.fillRect(x, y, 2, 4);
      }
    },
    0.22,
    0.22
  );

  const brickRedPair = makeBrickPair(105, 134, 68, 52);
  const brickWarmPair = makeBrickPair(106, 152, 86, 60);

  const whiteRenderTex = makeCanvasTex(128, 128, 107, (ctx, w, h, rand) => {
    ctx.fillStyle = '#e7e8e3';
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 2000; i++) {
      ctx.fillStyle = rand() > 0.5 ? 'rgba(0,0,0,0.04)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 2, 2);
    }
  });
  const renderBump = makeCanvasTex(
    128,
    128,
    1071,
    (ctx, w, h, rand) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 3000; i++) {
        const s = 90 + Math.floor(rand() * 80);
        ctx.fillStyle = `rgb(${s},${s},${s})`;
        ctx.fillRect(Math.floor(rand() * w), Math.floor(rand() * h), 2, 2);
      }
    },
    1,
    1,
    false
  );

  const darkCladTex = makeCanvasTex(128, 128, 108, (ctx, w, h, rand) => {
    ctx.fillStyle = '#2b2420';
    ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 12) {
      const v = Math.floor((rand() - 0.5) * 12);
      ctx.fillStyle = `rgb(${54 + v}, ${44 + v}, ${38 + v})`;
      ctx.fillRect(0, y, w, 10);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fillRect(0, y + 10, w, 2);
    }
  });
  const cladBump = makeCanvasTex(
    128,
    128,
    1081,
    (ctx, w, h) => {
      ctx.fillStyle = '#202020';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 12) {
        const grad = ctx.createLinearGradient(0, y, 0, y + 12);
        grad.addColorStop(0, '#909090');
        grad.addColorStop(0.8, '#e5e5e5');
        grad.addColorStop(1, '#202020');
        ctx.fillStyle = grad;
        ctx.fillRect(0, y, w, 11);
      }
    },
    1,
    1,
    false
  );

  const roofBrownPair = makeRoofTilePair(109, 104, 68, 54);
  const roofSlatePair = makeRoofTilePair(110, 68, 70, 74);

  const solarTex = makeCanvasTex(128, 128, 111, (ctx, w, h) => {
    ctx.fillStyle = '#14203d';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 1.5;
    for (let i = 0; i <= w; i += 32) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i, h);
      ctx.moveTo(0, i);
      ctx.lineTo(w, i);
      ctx.stroke();
    }
  });

  const woodFenceTex = makeCanvasTex(128, 128, 112, (ctx, w, h, rand) => {
    ctx.fillStyle = '#5e452d';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 16) {
      const v = Math.floor((rand() - 0.5) * 20);
      ctx.fillStyle = `rgb(${124 + v}, ${92 + v}, ${62 + v})`;
      ctx.fillRect(x + 1, 0, 14, h);
    }
    ctx.fillStyle = '#483420';
    ctx.fillRect(0, 22, w, 8);
    ctx.fillRect(0, h - 28, w, 8);
  });
  const fenceBump = makeCanvasTex(
    128,
    128,
    1121,
    (ctx, w, h) => {
      ctx.fillStyle = '#303030';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) {
        ctx.fillStyle = '#d0d0d0';
        ctx.fillRect(x + 1, 0, 14, h);
      }
    },
    1,
    1,
    false
  );

  // Tree bark texture + bump
  const barkTex = makeCanvasTex(128, 128, 113, (ctx, w, h, rand) => {
    ctx.fillStyle = '#473628';
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 6) {
      const v = Math.floor((rand() - 0.5) * 24);
      ctx.fillStyle = `rgb(${72 + v}, ${54 + v}, ${40 + v})`;
      ctx.fillRect(x, 0, 4, h);
    }
    for (let i = 0; i < 40; i++) {
      ctx.fillStyle = 'rgba(20, 14, 10, 0.35)';
      ctx.fillRect(rand() * w, rand() * h, 3, 18 + rand() * 24);
    }
  });

  return {
    asphalt: new THREE.MeshStandardMaterial({
      map: asphaltTex,
      bumpMap: asphaltBump,
      bumpScale: 0.03,
      roughness: 0.9,
      metalness: 0.03,
    }),
    driveway: new THREE.MeshStandardMaterial({
      map: drivewayTex,
      bumpMap: drivewayBump,
      bumpScale: 0.04,
      roughness: 0.88,
      metalness: 0.02,
    }),
    pavement: new THREE.MeshStandardMaterial({
      map: pavementTex,
      bumpMap: pavementBump,
      bumpScale: 0.035,
      roughness: 0.86,
      metalness: 0.02,
    }),
    kerb: new THREE.MeshStandardMaterial({ color: '#9ca0a3', roughness: 0.85, metalness: 0.05 }),
    grass: new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.96, metalness: 0 }),
    brickRed: new THREE.MeshStandardMaterial({
      map: brickRedPair.map,
      bumpMap: brickRedPair.bumpMap,
      bumpScale: 0.06,
      roughness: 0.86,
      metalness: 0.02,
    }),
    brickWarm: new THREE.MeshStandardMaterial({
      map: brickWarmPair.map,
      bumpMap: brickWarmPair.bumpMap,
      bumpScale: 0.06,
      roughness: 0.86,
      metalness: 0.02,
    }),
    whiteRender: new THREE.MeshStandardMaterial({
      map: whiteRenderTex,
      bumpMap: renderBump,
      bumpScale: 0.025,
      roughness: 0.82,
      metalness: 0.02,
    }),
    darkCladding: new THREE.MeshStandardMaterial({
      map: darkCladTex,
      bumpMap: cladBump,
      bumpScale: 0.055,
      roughness: 0.82,
      metalness: 0.05,
    }),
    roofBrown: new THREE.MeshStandardMaterial({
      map: roofBrownPair.map,
      bumpMap: roofBrownPair.bumpMap,
      bumpScale: 0.07,
      roughness: 0.84,
      metalness: 0.05,
    }),
    roofSlate: new THREE.MeshStandardMaterial({
      map: roofSlatePair.map,
      bumpMap: roofSlatePair.bumpMap,
      bumpScale: 0.07,
      roughness: 0.8,
      metalness: 0.08,
    }),
    solarPanel: new THREE.MeshStandardMaterial({ map: solarTex, roughness: 0.18, metalness: 0.58 }),
    woodFence: new THREE.MeshStandardMaterial({
      map: woodFenceTex,
      bumpMap: fenceBump,
      bumpScale: 0.045,
      roughness: 0.88,
      metalness: 0,
    }),
    whiteUpvc: new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.32, metalness: 0.08 }),
    windowGlass: new THREE.MeshStandardMaterial({ color: '#1b2735', roughness: 0.1, metalness: 0.82 }),
    darkTrim: new THREE.MeshStandardMaterial({ color: '#262b30', roughness: 0.65, metalness: 0.2 }),
    yellowLine: new THREE.MeshStandardMaterial({ color: '#e5b822', roughness: 0.75, metalness: 0.05 }),
    bark: new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.94, metalness: 0 }),
    foliageDark: makeFoliageMaterial(210, ['#233e1c', '#2d4e25', '#365c2b', '#1d3317']),
    foliageMid: makeFoliageMaterial(211, ['#315427', '#3f6831', '#4c7739', '#294720']),
    foliageWarm: makeFoliageMaterial(212, ['#4a632b', '#5e7331', '#747a35', '#3d5424']),
  };
}
