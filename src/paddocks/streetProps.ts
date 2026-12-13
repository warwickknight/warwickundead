import * as THREE from 'three';

/**
 * Procedural British street furniture & environmental storytelling props:
 * Royal Mail postbox, street name signs, bus shelter, traffic cones, delivery van.
 */
export function createRoyalMailPostbox(x: number, z: number): THREE.Group {
  const box = new THREE.Group();
  const redMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', roughness: 0.38, metalness: 0.25 });
  const blackMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.7 });
  const whiteMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.22, 12), blackMat);
  base.position.y = 0.11;
  box.add(base);

  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.08, 12), redMat);
  pillar.position.y = 0.76;
  pillar.castShadow = true;
  box.add(pillar);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.1, 12), redMat);
  cap.position.y = 1.34;
  cap.castShadow = true;
  box.add(cap);

  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), redMat);
  dome.position.y = 1.38;
  box.add(dome);

  // Mail slot & collection timetable plate
  const slot = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.045, 0.04), blackMat);
  slot.position.set(0, 1.12, 0.21);
  box.add(slot);

  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.02), whiteMat);
  plate.position.set(0, 0.88, 0.22);
  box.add(plate);

  box.position.set(x, 0.08, z);
  return box;
}

export function createStreetNameSign(x: number, z: number, yaw: number, text: string): THREE.Group {
  const sign = new THREE.Group();
  const postMat = new THREE.MeshStandardMaterial({ color: '#27272a', metalness: 0.5, roughness: 0.5 });

  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, 248, 56);
    ctx.fillStyle = '#0f172a';
    ctx.font = '900 24px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.toUpperCase(), 128, 34);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const boardMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5 });

  for (const px of [-0.45, 0.45]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.85, 6), postMat);
    post.position.set(px, 0.425, 0);
    post.castShadow = true;
    sign.add(post);
  }

  const board = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.28, 0.04), boardMat);
  board.position.set(0, 0.72, 0);
  board.castShadow = true;
  sign.add(board);

  sign.position.set(x, 0.05, z);
  sign.rotation.y = yaw;
  return sign;
}

export function createBusShelter(x: number, z: number, yaw: number): THREE.Group {
  const shelter = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: '#1e293b', metalness: 0.6, roughness: 0.4 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#93c5fd',
    roughness: 0.15,
    metalness: 0.5,
    transparent: true,
    opacity: 0.35,
  });
  const benchMat = new THREE.MeshStandardMaterial({ color: '#785a3a', roughness: 0.85 });

  // 4 corner posts
  for (const [px, pz] of [[-1.6, -0.55], [1.6, -0.55], [-1.6, 0.55], [1.6, 0.55]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.35, 0.08), frameMat);
    post.position.set(px, 1.175, pz);
    post.castShadow = true;
    shelter.add(post);
  }

  // Roof canopy
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.45, 0.1, 1.45), frameMat);
  roof.position.set(0, 2.38, 0.05);
  roof.castShadow = true;
  shelter.add(roof);

  // Back & side glass panels
  const backGlass = new THREE.Mesh(new THREE.BoxGeometry(3.12, 2.0, 0.04), glassMat);
  backGlass.position.set(0, 1.2, -0.55);
  shelter.add(backGlass);

  const sideGlass = new THREE.Mesh(new THREE.BoxGeometry(0.04, 2.0, 1.05), glassMat);
  sideGlass.position.set(-1.6, 1.2, 0);
  shelter.add(sideGlass);

  // Bench seat
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.08, 0.42), benchMat);
  seat.position.set(0, 0.52, -0.28);
  shelter.add(seat);

  // Bus Stop Flag Pole
  const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.8, 8), frameMat);
  flagPole.position.set(2.05, 1.4, 0.45);
  shelter.add(flagPole);

  const flag = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.32, 0.04),
    new THREE.MeshStandardMaterial({ color: '#1d4ed8', roughness: 0.4 })
  );
  flag.position.set(2.05, 2.65, 0.45);
  shelter.add(flag);

  shelter.position.set(x, 0.08, z);
  shelter.rotation.y = yaw;
  return shelter;
}

export function createTrafficCone(x: number, z: number): THREE.Group {
  const g = new THREE.Group();
  const orangeMat = new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.6 });
  const whiteMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.05, 0.36), orangeMat);
  base.position.y = 0.025;
  g.add(base);
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.52, 8), orangeMat);
  cone.position.y = 0.28;
  cone.castShadow = true;
  g.add(cone);
  const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.095, 0.12, 8), whiteMat);
  stripe.position.y = 0.31;
  g.add(stripe);
  g.position.set(x, 0.03, z);
  return g;
}

export function createDumpster(x: number, z: number, yaw: number): THREE.Group {
  const d = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: '#1e3a2f', roughness: 0.75, metalness: 0.3 });
  const lidMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.85 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.05, 1.05), bodyMat);
  body.position.y = 0.55;
  body.castShadow = true;
  d.add(body);
  const lid = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.1, 1.1), lidMat);
  lid.position.set(0, 1.1, 0);
  lid.rotation.x = 0.06;
  d.add(lid);
  d.position.set(x, 0.03, z);
  d.rotation.y = yaw;
  return d;
}
