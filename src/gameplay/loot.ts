import * as THREE from 'three';
import { WeaponId } from './destruction';

export interface LootItem {
  id: number;
  label: string;
  position: THREE.Vector3;
  collected: boolean;
  mesh: THREE.Group;
  wood?: number;
  scrap?: number;
  food?: number;
  bandages?: number;
  arrows?: number;
  shells?: number;
  fuel?: number;
  molotovs?: number;
  gearId?: string;
  weapon?: WeaponId;
}

/**
 * Builds crisp, unified 3D weapon models in local space where every handle,
 * collar, head, blade, grip, and barrel is physically joined as one solid mesh group.
 */
function buildWeaponPickupModel(weapon: WeaponId): THREE.Group {
  const g = new THREE.Group();
  const hickoryMat = new THREE.MeshStandardMaterial({ color: '#b47b44', roughness: 0.78 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: '#5c3820', roughness: 0.68 });
  const rubberMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.9 });
  const ironMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.78, roughness: 0.32 });
  const steelMat = new THREE.MeshStandardMaterial({ color: '#cbd5e1', metalness: 0.85, roughness: 0.22 });
  const redSteelMat = new THREE.MeshStandardMaterial({ color: '#b91c1c', metalness: 0.45, roughness: 0.38 });

  if (weapon === 'sledgehammer') {
    // Vertical hickory shaft centered at x=0, y=-0.42..+0.42
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.03, 0.86, 10), hickoryMat);
    g.add(handle);

    // Rubber lower grip sleeve
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.033, 0.24, 10), rubberMat);
    grip.position.y = -0.3;
    g.add(grip);

    // Steel neck collar physically joining shaft to head
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.034, 0.08, 10), ironMat);
    collar.position.y = 0.36;
    g.add(collar);

    // Heavy twin-face iron sledge head seated flush onto top of handle (y = 0.42)
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.13, 0.13), ironMat);
    head.position.y = 0.43;
    g.add(head);

    // Polished steel strike faces on both ends of head
    for (const sx of [-0.145, 0.145]) {
      const face = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.11, 0.11), steelMat);
      face.position.set(sx, 0.43, 0);
      g.add(face);
    }

    g.rotation.set(0.25, 0, Math.PI * 0.38);
  } else if (weapon === 'axe') {
    // Curved-feel fire axe haft
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.82, 10), hickoryMat);
    g.add(handle);

    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.031, 0.22, 10), rubberMat);
    grip.position.y = -0.29;
    g.add(grip);

    // Eye collar wrapping completely around the top of the handle
    const eye = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.13, 0.068), redSteelMat);
    eye.position.set(0, 0.36, 0);
    g.add(eye);

    // Forward crimson axe cheek joined flush to the eye
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.17, 0.044), redSteelMat);
    cheek.position.set(0.09, 0.36, 0);
    g.add(cheek);

    // Sharp polished steel cutting edge joined to front of cheek
    const edge = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.18, 0.022), steelMat);
    edge.position.set(0.17, 0.36, 0);
    g.add(edge);

    // Rear fire-axe pry spike joined to back of eye
    const spike = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.13, 6), redSteelMat);
    spike.rotation.z = Math.PI / 2;
    spike.position.set(-0.095, 0.38, 0);
    g.add(spike);

    g.rotation.set(0.22, 0, Math.PI * 0.36);
  } else if (weapon === 'bow') {
    const riser = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.24, 0.045), darkWoodMat);
    g.add(riser);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.12, 0.052), rubberMat);
    g.add(grip);

    const topLimb = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.024), hickoryMat);
    topLimb.position.set(0.065, 0.25, 0);
    topLimb.rotation.z = -0.4;
    g.add(topLimb);

    const botLimb = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.024), hickoryMat);
    botLimb.position.set(0.065, -0.25, 0);
    botLimb.rotation.z = 0.4;
    g.add(botLimb);

    const str = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.004, 0.76, 6),
      new THREE.MeshBasicMaterial({ color: '#e2e8f0' })
    );
    str.position.set(0.135, 0, 0);
    g.add(str);

    g.rotation.set(0.35, 0, Math.PI * 0.28);
  } else if (weapon === 'crossbow') {
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.66), darkWoodMat);
    g.add(stock);

    const grip = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.14, 0.06), rubberMat);
    grip.position.set(0, -0.09, -0.08);
    grip.rotation.x = 0.25;
    g.add(grip);

    const prod = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.03, 0.05), ironMat);
    prod.position.set(0, 0.03, 0.28);
    g.add(prod);

    const str = new THREE.Mesh(
      new THREE.CylinderGeometry(0.004, 0.004, 0.54, 6),
      new THREE.MeshBasicMaterial({ color: '#e2e8f0' })
    );
    str.rotation.z = Math.PI / 2;
    str.position.set(0, 0.03, 0.14);
    g.add(str);

    g.rotation.set(0.15, 0.3, 0.12);
  } else if (weapon === 'shotgun') {
    // Classic UK side-by-side 12-gauge hunting shotgun
    const butt = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.11, 0.34), darkWoodMat);
    butt.position.set(0, -0.04, -0.28);
    butt.rotation.x = -0.14;
    g.add(butt);

    const receiver = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.08, 0.14), ironMat);
    receiver.position.set(0, 0, -0.06);
    g.add(receiver);

    const forend = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.055, 0.24), darkWoodMat);
    forend.position.set(0, -0.015, 0.14);
    g.add(forend);

    const barrelGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.64, 10);
    barrelGeo.rotateX(Math.PI / 2);
    for (const bx of [-0.019, 0.019]) {
      const b = new THREE.Mesh(barrelGeo, ironMat);
      b.position.set(bx, 0.025, 0.3);
      g.add(b);
    }

    g.rotation.set(0.18, 0.4, 0.14);
  } else {
    // Crowbar
    const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.64, 0.032), redSteelMat);
    g.add(shaft);
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.034, 0.12, 0.034), steelMat);
    hook.position.set(0.04, 0.33, 0);
    hook.rotation.z = -0.7;
    g.add(hook);
    g.rotation.z = Math.PI * 0.35;
  }

  return g;
}

export class LootManager {
  private items: LootItem[] = [];
  private nextId = 1;
  private group = new THREE.Group();
  private animTime = 0;

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
  }

  spawnLoot(opts: {
    label: string;
    x: number;
    y?: number;
    z: number;
    wood?: number;
    scrap?: number;
    food?: number;
    bandages?: number;
    arrows?: number;
    shells?: number;
    fuel?: number;
    molotovs?: number;
    gearId?: string;
    weapon?: WeaponId;
  }): LootItem {
    const id = this.nextId++;
    const root = new THREE.Group();
    const baseY = opts.y ?? 0.38;

    if (opts.weapon) {
      root.add(buildWeaponPickupModel(opts.weapon));
    } else if (opts.gearId) {
      const bundle = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.22, 0.36),
        new THREE.MeshStandardMaterial({ color: '#1e3a5f', roughness: 0.82 })
      );
      root.add(bundle);
      const strap = new THREE.Mesh(
        new THREE.BoxGeometry(0.48, 0.06, 0.1),
        new THREE.MeshStandardMaterial({ color: '#f59e0b', roughness: 0.6 })
      );
      strap.position.y = 0.09;
      root.add(strap);
    } else if (opts.arrows) {
      const quiver = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.07, 0.44, 8),
        new THREE.MeshStandardMaterial({ color: '#784824', roughness: 0.85 })
      );
      quiver.rotation.z = 0.32;
      root.add(quiver);
      for (const ox of [-0.025, 0, 0.025]) {
        const fletch = new THREE.Mesh(
          new THREE.BoxGeometry(0.02, 0.14, 0.02),
          new THREE.MeshBasicMaterial({ color: '#ef4444' })
        );
        fletch.position.set(ox - 0.08, 0.24, 0);
        fletch.rotation.z = 0.32;
        root.add(fletch);
      }
    } else if (opts.fuel) {
      // Red steel UK petrol jerrycan with top handle & yellow spout
      const can = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.36, 0.14),
        new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.45, metalness: 0.25 })
      );
      root.add(can);
      const handle = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.045, 0.045),
        new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.5 })
      );
      handle.position.set(-0.02, 0.21, 0);
      root.add(handle);
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.028, 0.028, 0.06, 8),
        new THREE.MeshStandardMaterial({ color: '#facc15', roughness: 0.4 })
      );
      cap.position.set(0.09, 0.21, 0);
      root.add(cap);
    } else if (opts.molotovs) {
      const bottle = new THREE.Mesh(
        new THREE.CylinderGeometry(0.055, 0.065, 0.24, 10),
        new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.2, metalness: 0.15 })
      );
      root.add(bottle);
      const rag = new THREE.Mesh(
        new THREE.BoxGeometry(0.04, 0.12, 0.04),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.9 })
      );
      rag.position.set(0.02, 0.15, 0);
      rag.rotation.z = -0.35;
      root.add(rag);
    } else if (opts.shells) {
      const box = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.14, 0.18),
        new THREE.MeshStandardMaterial({ color: '#991b1b', roughness: 0.55 })
      );
      root.add(box);
      const brassBand = new THREE.Mesh(
        new THREE.BoxGeometry(0.245, 0.035, 0.185),
        new THREE.MeshStandardMaterial({ color: '#eab308', metalness: 0.8, roughness: 0.25 })
      );
      brassBand.position.y = -0.03;
      root.add(brassBand);
    } else if (opts.wood) {
      const plankMat = new THREE.MeshStandardMaterial({ color: '#b47b44', roughness: 0.85 });
      for (let i = 0; i < 3; i++) {
        const plank = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.06, 0.16), plankMat);
        plank.position.set(0, i * 0.065, (i - 1) * 0.08);
        plank.rotation.y = (i - 1) * 0.18;
        root.add(plank);
      }
    } else if (opts.scrap) {
      const scrapMat = new THREE.MeshStandardMaterial({
        color: '#94a3b8',
        metalness: 0.7,
        roughness: 0.4,
      });
      const plate = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.06, 0.35), scrapMat);
      root.add(plate);
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.55, 8), scrapMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.y = 0.07;
      root.add(pipe);
    } else if (opts.bandages) {
      const kit = new THREE.Mesh(
        new THREE.BoxGeometry(0.32, 0.18, 0.24),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.5 })
      );
      root.add(kit);
      const crossMat = new THREE.MeshBasicMaterial({ color: '#dc2626' });
      const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.04), crossMat);
      c1.position.y = 0.095;
      root.add(c1);
      const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.14), crossMat);
      c2.position.y = 0.095;
      root.add(c2);
    } else {
      const can = new THREE.Mesh(
        new THREE.CylinderGeometry(0.1, 0.1, 0.22, 10),
        new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.4, metalness: 0.3 })
      );
      root.add(can);
    }

    const ringColor = opts.weapon
      ? '#fbbf24'
      : opts.gearId
        ? '#a78bfa'
        : opts.fuel || opts.molotovs
          ? '#ef4444'
          : opts.shells || opts.arrows
            ? '#fb923c'
            : '#60a5fa';
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.28, 0.36, 18),
      new THREE.MeshBasicMaterial({
        color: ringColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.65,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = -baseY + 0.1;
    root.add(ring);

    root.position.set(opts.x, baseY, opts.z);
    this.group.add(root);

    const item: LootItem = {
      id,
      label: opts.label,
      position: new THREE.Vector3(opts.x, baseY, opts.z),
      collected: false,
      mesh: root,
      wood: opts.wood,
      scrap: opts.scrap,
      food: opts.food,
      bandages: opts.bandages,
      arrows: opts.arrows,
      shells: opts.shells,
      fuel: opts.fuel,
      molotovs: opts.molotovs,
      gearId: opts.gearId,
      weapon: opts.weapon,
    };
    this.items.push(item);
    return item;
  }

  findNearest(x: number, z: number, maxRange = 2.6): LootItem | null {
    let best: LootItem | null = null;
    let bestDistSq = maxRange * maxRange;
    for (const item of this.items) {
      if (item.collected) continue;
      const dx = item.position.x - x;
      const dz = item.position.z - z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        best = item;
      }
    }
    return best;
  }

  collect(item: LootItem): void {
    if (item.collected) return;
    item.collected = true;
    item.mesh.visible = false;
  }

  update(dt: number): void {
    this.animTime += dt;
    for (const item of this.items) {
      if (item.collected) continue;
      item.mesh.rotation.y = this.animTime * 1.1 + item.id;
    }
  }
}
