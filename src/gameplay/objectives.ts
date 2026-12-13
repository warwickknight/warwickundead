import * as THREE from 'three';

export interface SurvivalObjective {
  id: string;
  title: string;
  detail: string;
  completed: boolean;
}

const RADIO_DISPATCHES = [
  'BBC Coventry & Warwickshire: "...all bridges over the Avon are closed. Stay indoors during daylight—wait, correction: the infected burn in direct sunlight. Fortify your home before dusk."',
  'Warwick Civil Defence: "...medical supplies reported at St John\'s Pharmacy and hardware tools along St John\'s Parade. Watch for sleepers inside dark shops..."',
  'Police Channel 4 (Loop): "...unit fallen back to the checkpoint outside St John\'s House by Priory Park. Emergency supplies left in the patrol crate..."',
  'Survivor Broadcast: "...if anyone in The Paddocks is still alive, clear the infected from St John\'s and hold tight. We\'ll signal when the railway line clears..."',
];

export class RadioObjectiveManager {
  readonly objectives: SurvivalObjective[] = [
    {
      id: 'fortify',
      title: 'Fortify Home House',
      detail: 'Board up a window or place a barricade [B]',
      completed: false,
    },
    {
      id: 'arm_up',
      title: 'Scavenge Better Weapons',
      detail: 'Pick up the Hunting Bow, Sledgehammer, or Fire Axe',
      completed: false,
    },
    {
      id: 'raid_shops',
      title: "Raid St John's Parade",
      detail: "Enter St John's shops or search 2 parked car boots [E]",
      completed: false,
    },
    {
      id: 'fire_or_power',
      title: 'Power or Fire',
      detail: 'Refuel the Home Floodlight Generator OR throw a Molotov',
      completed: false,
    },
    {
      id: 'checkpoint',
      title: "Reach St John's House Checkpoint",
      detail: "Push south-west past Subway to the Police Checkpoint by Priory Park",
      completed: false,
    },
    {
      id: 'clear_warwick',
      title: 'Reclaim the Neighbourhood',
      detail: 'Clear all seeded infected across The Paddocks, St John\'s & Priory Park',
      completed: false,
    },
  ];

  radioPosition = new THREE.Vector3();
  private dispatchIdx = 0;

  createRadioMesh(x: number, y: number, z: number, yaw: number, parent: THREE.Object3D): THREE.Group {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.6, metalness: 0.3 });
    const dialMat = new THREE.MeshBasicMaterial({ color: '#fbbf24' });
    const metalMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.8, roughness: 0.25 });

    const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.16), bodyMat);
    box.position.y = 0.1;
    g.add(box);

    const dial = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 0.02), dialMat);
    dial.position.set(0.05, 0.12, 0.085);
    g.add(dial);

    const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.45, 6), metalMat);
    antenna.position.set(-0.12, 0.34, -0.04);
    antenna.rotation.z = 0.18;
    g.add(antenna);

    g.position.set(x, y, z);
    g.rotation.y = yaw;
    parent.add(g);

    this.radioPosition.set(x, y, z);
    return g;
  }

  isNearRadio(px: number, py: number, pz: number, range = 2.4): boolean {
    if (py > 1.2) return false;
    return Math.hypot(this.radioPosition.x - px, this.radioPosition.z - pz) <= range;
  }

  nextDispatch(): string {
    const msg = RADIO_DISPATCHES[this.dispatchIdx % RADIO_DISPATCHES.length];
    this.dispatchIdx++;
    return msg;
  }

  complete(id: string): SurvivalObjective | null {
    const obj = this.objectives.find((o) => o.id === id);
    if (!obj || obj.completed) return null;
    obj.completed = true;
    return obj;
  }

  exportCompletedIds(): string[] {
    return this.objectives.filter((o) => o.completed).map((o) => o.id);
  }

  restoreCompletedIds(ids: string[]): void {
    const set = new Set(ids);
    for (const o of this.objectives) {
      if (set.has(o.id)) o.completed = true;
    }
  }
}
