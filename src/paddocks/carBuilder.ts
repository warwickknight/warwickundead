import * as THREE from 'three';

export type CarStyle = 'hatchback' | 'saloon' | 'suv';

export interface CarVisualHandles {
  root: THREE.Group;
  paintMat: THREE.MeshStandardMaterial;
  glassMeshes: THREE.Mesh[];
  crackedGlassMat: THREE.MeshStandardMaterial;
  bonnetMesh: THREE.Mesh;
  baseColor: THREE.Color;
  damageStage: 0 | 1 | 2;
}

function createPlateMaterial(isRear: boolean, regText: string): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = isRear ? '#facc15' : '#f8fafc';
    ctx.fillRect(0, 0, 128, 32);
    // Blue UK/EU side band
    ctx.fillStyle = '#1d4ed8';
    ctx.fillRect(0, 0, 14, 32);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(regText, 70, 17);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.45 });
}

function createCrackedGlassMaterial(): THREE.MeshStandardMaterial {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#16202b';
    ctx.fillRect(0, 0, 128, 128);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.85)';
    ctx.lineWidth = 2;
    const cx = 68;
    const cy = 58;
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + (i % 3) * 0.15;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * 65, cy + Math.sin(a) * 65);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.arc(cx, cy, 38, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.35,
    metalness: 0.5,
  });
}

export function createDetailedCar(
  x: number,
  z: number,
  yaw: number,
  colorHex: string,
  style: CarStyle,
  regPlate = 'CV68 WDK'
): CarVisualHandles {
  const car = new THREE.Group();
  const baseColor = new THREE.Color(colorHex);

  const paintMat = new THREE.MeshStandardMaterial({
    color: baseColor.clone(),
    roughness: 0.24,
    metalness: 0.55,
  });
  const bumperMat = new THREE.MeshStandardMaterial({
    color: '#1e2228',
    roughness: 0.72,
    metalness: 0.15,
  });
  const grilleMat = new THREE.MeshStandardMaterial({
    color: '#111418',
    roughness: 0.6,
    metalness: 0.4,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: '#121c28',
    roughness: 0.08,
    metalness: 0.85,
  });
  const crackedGlassMat = createCrackedGlassMaterial();
  const tyreMat = new THREE.MeshStandardMaterial({ color: '#141619', roughness: 0.92 });
  const alloyMat = new THREE.MeshStandardMaterial({
    color: '#d8e0e8',
    metalness: 0.82,
    roughness: 0.22,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: '#fefce8',
    emissive: '#fef9c3',
    emissiveIntensity: 0.35,
    roughness: 0.2,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: '#b91c1c',
    emissive: '#991b1b',
    emissiveIntensity: 0.4,
    roughness: 0.25,
  });

  const isSuv = style === 'suv';
  const isSaloon = style === 'saloon';
  const length = isSaloon ? 4.45 : isSuv ? 4.35 : 4.05;
  const width = isSuv ? 1.86 : 1.78;
  const chassisH = isSuv ? 0.66 : 0.56;
  const rideY = isSuv ? 0.38 : 0.31;

  // Lower rocker/undercarriage skirt
  const under = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.06, 0.16, length - 0.16),
    bumperMat
  );
  under.position.y = rideY;
  car.add(under);

  // Main sculpted lower body
  const body = new THREE.Mesh(
    new THREE.BoxGeometry(width, chassisH, length - 0.22),
    paintMat
  );
  body.position.y = rideY + chassisH * 0.5 + 0.02;
  body.castShadow = true;
  body.receiveShadow = true;
  car.add(body);

  // Slightly sloped front bonnet (hood)
  const bonnetLen = isSaloon ? 1.28 : 1.12;
  const bonnetMesh = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.08, 0.12, bonnetLen),
    paintMat
  );
  bonnetMesh.position.set(0, rideY + chassisH + 0.03, length * 0.5 - bonnetLen * 0.5 - 0.14);
  bonnetMesh.rotation.x = 0.07;
  bonnetMesh.castShadow = true;
  car.add(bonnetMesh);

  // Front & rear dark bumpers
  const frontBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, 0.24, 0.18), bumperMat);
  frontBumper.position.set(0, rideY + 0.14, length * 0.5 - 0.05);
  car.add(frontBumper);

  const rearBumper = new THREE.Mesh(new THREE.BoxGeometry(width + 0.03, 0.24, 0.18), bumperMat);
  rearBumper.position.set(0, rideY + 0.14, -length * 0.5 + 0.05);
  car.add(rearBumper);

  // Front radiator grille + chrome bar
  const grille = new THREE.Mesh(new THREE.BoxGeometry(width * 0.48, 0.22, 0.06), grilleMat);
  grille.position.set(0, rideY + 0.38, length * 0.5 - 0.08);
  car.add(grille);

  const grilleTrim = new THREE.Mesh(new THREE.BoxGeometry(width * 0.44, 0.03, 0.07), alloyMat);
  grilleTrim.position.set(0, rideY + 0.4, length * 0.5 - 0.075);
  car.add(grilleTrim);

  // UK white front & yellow rear registration plates!
  const frontPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.11),
    createPlateMaterial(false, regPlate)
  );
  frontPlate.position.set(0, rideY + 0.16, length * 0.5 + 0.045);
  car.add(frontPlate);

  const rearPlate = new THREE.Mesh(
    new THREE.PlaneGeometry(0.46, 0.11),
    createPlateMaterial(true, regPlate)
  );
  rearPlate.position.set(0, rideY + 0.2, -length * 0.5 - 0.045);
  rearPlate.rotation.y = Math.PI;
  car.add(rearPlate);

  // Cabin / roof section
  const cabinLen = isSuv ? 2.35 : isSaloon ? 1.85 : 2.05;
  const cabinH = isSuv ? 0.58 : 0.48;
  const cabinZ = isSaloon ? -0.22 : -0.45;
  const cabinTopY = rideY + chassisH + cabinH;

  // Roof panel
  const roof = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.28, 0.08, cabinLen - 0.4),
    paintMat
  );
  roof.position.set(0, cabinTopY, cabinZ);
  roof.castShadow = true;
  car.add(roof);

  // Side pillars + tinted side windows
  const glassMeshes: THREE.Mesh[] = [];
  const sideGlass = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.22, cabinH - 0.06, cabinLen - 0.35),
    glassMat
  );
  sideGlass.position.set(0, rideY + chassisH + cabinH * 0.5, cabinZ);
  car.add(sideGlass);
  glassMeshes.push(sideGlass);

  // B-pillars & C-pillars for crisp realism
  for (const pz of [cabinZ + 0.12, cabinZ - cabinLen * 0.5 + 0.22]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(width - 0.2, cabinH - 0.02, 0.1), paintMat);
    pillar.position.set(0, rideY + chassisH + cabinH * 0.5, pz);
    car.add(pillar);
  }

  // Angled Front Windscreen!
  const frontGlass = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.28, cabinH + 0.14, 0.06),
    glassMat
  );
  frontGlass.position.set(0, rideY + chassisH + cabinH * 0.48, cabinZ + cabinLen * 0.5 - 0.02);
  frontGlass.rotation.x = -0.58;
  car.add(frontGlass);
  glassMeshes.push(frontGlass);

  // Angled Rear Windscreen!
  const rearGlass = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.28, cabinH + 0.1, 0.06),
    glassMat
  );
  rearGlass.position.set(0, rideY + chassisH + cabinH * 0.48, cabinZ - cabinLen * 0.5 + 0.02);
  rearGlass.rotation.x = isSuv ? 0.28 : 0.52;
  car.add(rearGlass);
  glassMeshes.push(rearGlass);

  // Wing mirrors
  for (const side of [-1, 1]) {
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.12), paintMat);
    mirror.position.set(side * (width * 0.5 + 0.06), rideY + chassisH + 0.1, cabinZ + cabinLen * 0.5 - 0.12);
    mirror.castShadow = true;
    car.add(mirror);
  }

  // Subtle roof rails on SUVs / hatchbacks
  if (isSuv) {
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, cabinLen - 0.5), bumperMat);
      rail.position.set(side * (width * 0.34), cabinTopY + 0.06, cabinZ);
      car.add(rail);
    }
  }

  // Headlights & Taillights
  for (const side of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.08), headlightMat);
    hl.position.set(side * (width * 0.36), rideY + chassisH - 0.12, length * 0.5 - 0.1);
    car.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.15, 0.08), taillightMat);
    tl.position.set(side * (width * 0.36), rideY + chassisH - 0.1, -length * 0.5 + 0.1);
    car.add(tl);
  }

  // 4 Detailed Wheels (tyres + recessed alloy hubs)
  const wheelR = isSuv ? 0.36 : 0.32;
  const wheelGeo = new THREE.CylinderGeometry(wheelR, wheelR, 0.23, 16);
  wheelGeo.rotateZ(Math.PI / 2);
  const alloyGeo = new THREE.CylinderGeometry(wheelR * 0.62, wheelR * 0.62, 0.245, 10);
  alloyGeo.rotateZ(Math.PI / 2);
  const hubGeo = new THREE.CylinderGeometry(wheelR * 0.22, wheelR * 0.22, 0.26, 8);
  hubGeo.rotateZ(Math.PI / 2);

  const axleZ = length * 0.31;
  const wheelX = width * 0.5 - 0.02;
  for (const [wx, wz] of [
    [-wheelX, axleZ],
    [wheelX, axleZ],
    [-wheelX, -axleZ],
    [wheelX, -axleZ],
  ]) {
    const tyre = new THREE.Mesh(wheelGeo, tyreMat);
    tyre.position.set(wx, wheelR, wz);
    tyre.castShadow = true;
    car.add(tyre);

    const alloy = new THREE.Mesh(alloyGeo, alloyMat);
    alloy.position.set(wx, wheelR, wz);
    car.add(alloy);

    const hub = new THREE.Mesh(hubGeo, bumperMat);
    hub.position.set(wx, wheelR, wz);
    car.add(hub);
  }

  car.position.set(x, 0.03, z);
  car.rotation.y = yaw;

  return {
    root: car,
    paintMat,
    glassMeshes,
    crackedGlassMat,
    bonnetMesh,
    baseColor,
    damageStage: 0,
  };
}

export function updateCarDamageVisuals(car: CarVisualHandles, hpRatio: number): boolean {
  if (hpRatio <= 0.35 && car.damageStage < 2) {
    car.damageStage = 2;
    car.paintMat.color.copy(car.baseColor).multiplyScalar(0.55);
    car.paintMat.roughness = 0.85;
    car.bonnetMesh.rotation.x = 0.24; // Popped / buckled smoking bonnet!
    car.bonnetMesh.position.y += 0.06;
    for (const g of car.glassMeshes) {
      g.material = car.crackedGlassMat;
    }
    return true;
  }
  if (hpRatio <= 0.72 && car.damageStage < 1) {
    car.damageStage = 1;
    car.paintMat.color.copy(car.baseColor).multiplyScalar(0.8);
    car.paintMat.roughness = 0.55;
    for (const g of car.glassMeshes) {
      g.material = car.crackedGlassMat;
    }
    return true;
  }
  return false;
}
