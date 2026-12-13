import { DestructibleManager } from '../gameplay/destruction';
import { CELL_SIZE } from '../world/constants';
import { World } from '../world/World';

/**
 * Folded Paper "Warwick Visitor & Street Map" (St John's & The Paddocks, CV34).
 * Intentionally has NO live GPS player dot or zombie radar — orient yourself
 * using real landmarks, street signs, the railway line, and the compass rose.
 */
export class TouristMap {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private container: HTMLElement | null;
  visible = false;

  // World bounds mapped onto the paper map (meters)
  private readonly minX = 26;
  private readonly maxX = 148;
  private readonly minZ = 16;
  private readonly maxZ = 184;

  constructor() {
    this.container = document.getElementById('minimap-wrap');
    const c = document.getElementById('minimap-canvas') as HTMLCanvasElement | null;
    if (!c) {
      throw new Error('Missing #minimap-canvas');
    }
    this.canvas = c;
    const ctx = c.getContext('2d');
    if (!ctx) {
      throw new Error('Missing map 2D context');
    }
    this.ctx = ctx;
  }

  toggle(): boolean {
    this.visible = !this.visible;
    if (this.container) {
      this.container.classList.toggle('hidden', !this.visible);
    }
    return this.visible;
  }

  close(): void {
    this.visible = false;
    this.container?.classList.add('hidden');
  }

  private toMapX(wx: number): number {
    return ((wx - this.minX) / (this.maxX - this.minX)) * this.canvas.width;
  }

  private toMapY(wz: number): number {
    return ((wz - this.minZ) / (this.maxZ - this.minZ)) * this.canvas.height;
  }

  render(world: World, destructibles: DestructibleManager): void {
    if (!this.visible) return;
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    // 1. Aged cream tourist-map paper background
    ctx.fillStyle = '#efe9d8';
    ctx.fillRect(0, 0, w, h);

    // Subtle green garden / woodland zones (Ordnance Survey sage green)
    ctx.fillStyle = '#cfe0bd';
    ctx.fillRect(0, 0, w, this.toMapY(30));
    ctx.fillRect(0, this.toMapY(30), this.toMapX(46), h);
    ctx.fillRect(this.toMapX(136), this.toMapY(30), w, h);
    ctx.fillRect(0, this.toMapY(105), this.toMapX(90), h);

    // 2. Northern Chiltern Railway Line (classic black/white alternating OS rail track)
    const railY = this.toMapY(21.5);
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, railY);
    ctx.lineTo(w, railY);
    ctx.stroke();

    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(0, railY);
    ctx.lineTo(w, railY);
    ctx.stroke();
    ctx.setLineDash([]);

    // 3. NE Car Park & Rear Service Alley
    ctx.fillStyle = '#d6d3c9';
    ctx.strokeStyle = '#a8a29e';
    ctx.lineWidth = 1;
    const cpX = this.toMapX(106);
    const cpY = this.toMapY(29);
    ctx.fillRect(cpX, cpY, 46, 26);
    ctx.strokeRect(cpX, cpY, 46, 26);

    // Rear service alley behind curving shops
    ctx.strokeStyle = '#d6cfc2';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(this.toMapX(106.5), this.toMapY(91));
    ctx.lineTo(this.toMapX(103.5), this.toMapY(104));
    ctx.lineTo(this.toMapX(94.5), this.toMapY(114));
    ctx.lineTo(this.toMapX(86.0), this.toMapY(118));
    ctx.stroke();

    // 4. Roads (British Tourist Map style: dark casing + warm yellow/cream infill)
    const drawRoadPath = (strokeStyle: string, mainW: number, sideW: number) => {
      ctx.strokeStyle = strokeStyle;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // St John's curving main road extending SW past Subway to St John's House & Priory Park
      ctx.lineWidth = mainW;
      ctx.beginPath();
      ctx.moveTo(this.toMapX(130), this.toMapY(26));
      ctx.lineTo(this.toMapX(130), this.toMapY(100));
      ctx.lineTo(this.toMapX(122), this.toMapY(117));
      ctx.lineTo(this.toMapX(108), this.toMapY(131));
      ctx.lineTo(this.toMapX(92), this.toMapY(137));
      ctx.lineTo(this.toMapX(74), this.toMapY(153));
      ctx.lineTo(this.toMapX(52), this.toMapY(163));
      ctx.stroke();

      // The Paddocks cul-de-sac
      ctx.lineWidth = sideW;
      ctx.beginPath();
      ctx.moveTo(this.toMapX(130), this.toMapY(66));
      ctx.lineTo(this.toMapX(70), this.toMapY(67));
      ctx.moveTo(this.toMapX(60), this.toMapY(68));
      ctx.lineTo(this.toMapX(60), this.toMapY(90));
      ctx.moveTo(this.toMapX(60), this.toMapY(67));
      ctx.lineTo(this.toMapX(45), this.toMapY(66));
      ctx.moveTo(this.toMapX(81), this.toMapY(57));
      ctx.lineTo(this.toMapX(80), this.toMapY(43));
      ctx.stroke();
    };

    // Road casing + infill
    drawRoadPath('#9ca3af', 18, 12);
    drawRoadPath('#fde68a', 14, 0); // St John's main road yellow tint
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(this.toMapX(128), this.toMapY(66));
    ctx.lineTo(this.toMapX(70), this.toMapY(67));
    ctx.moveTo(this.toMapX(60), this.toMapY(68));
    ctx.lineTo(this.toMapX(60), this.toMapY(90));
    ctx.moveTo(this.toMapX(60), this.toMapY(67));
    ctx.lineTo(this.toMapX(45), this.toMapY(66));
    ctx.moveTo(this.toMapX(81), this.toMapY(57));
    ctx.lineTo(this.toMapX(80), this.toMapY(43));
    ctx.stroke();

    // Central Teardrop Grass Island
    ctx.fillStyle = '#b9d49d';
    ctx.strokeStyle = '#7c8b6f';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(this.toMapX(73), this.toMapY(63), 9, 5.5, -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Priory Park gravel footpath (dashed brown Ordnance Survey footpath)
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(this.toMapX(66), this.toMapY(153));
    ctx.lineTo(this.toMapX(50), this.toMapY(147));
    ctx.lineTo(this.toMapX(44), this.toMapY(159));
    ctx.stroke();
    ctx.setLineDash([]);

    // 5. Building Footprints (Residential terracotta-tan, Retail Parade slate-blue, Heritage Museum gold)
    let homeCx = 0;
    let homeCy = 0;
    for (const b of world.buildings.values()) {
      const x0 = this.toMapX(b.minCx * CELL_SIZE);
      const y0 = this.toMapY(b.minCy * CELL_SIZE);
      const bw = Math.max(6, this.toMapX((b.maxCx + 1) * CELL_SIZE) - x0);
      const bh = Math.max(6, this.toMapY((b.maxCy + 1) * CELL_SIZE) - y0);

      if (b.shop === 'museum') {
        ctx.fillStyle = '#fde68a';
        ctx.strokeStyle = '#b45309';
      } else if (b.kind === 'shop') {
        ctx.fillStyle = '#bfdbfe';
        ctx.strokeStyle = '#3b82f6';
      } else {
        ctx.fillStyle = '#e2c9b3';
        ctx.strokeStyle = '#a17c63';
      }
      ctx.lineWidth = 1;
      ctx.fillRect(x0, y0, bw, bh);
      ctx.strokeRect(x0, y0, bw, bh);

      if (b.id === world.homeBuildingId) {
        homeCx = x0 + bw * 0.5;
        homeCy = y0 + bh * 0.5;
      }
    }

    // Hand-pencilled red marker circle around your Home House!
    if (homeCx > 0) {
      ctx.strokeStyle = '#b91c1c';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(homeCx, homeCy, 15, 11, -0.15, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#991b1b';
      ctx.font = 'italic 700 9px Georgia, serif';
      ctx.fillText('HOME', homeCx - 14, homeCy - 12);
    }

    // 6. Hand-jotted pencil X marks where you've built barricades
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.6;
    for (const bPos of destructibles.getActiveBarricadePositions()) {
      const bx = this.toMapX(bPos.x);
      const by = this.toMapY(bPos.z);
      ctx.beginPath();
      ctx.moveTo(bx - 3, by - 3);
      ctx.lineTo(bx + 3, by + 3);
      ctx.moveTo(bx + 3, by - 3);
      ctx.lineTo(bx - 3, by + 3);
      ctx.stroke();
    }

    // 7. Tourist Parking Icons ("P") & Landmark Labels
    const drawParkingBadge = (wx: number, wz: number) => {
      const px = this.toMapX(wx);
      const py = this.toMapY(wz);
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(px - 6, py - 6, 12, 12);
      ctx.fillStyle = '#ffffff';
      ctx.font = '800 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('P', px, py + 0.5);
    };
    drawParkingBadge(115, 34);
    drawParkingBadge(136, 92);

    // Wrecked Police Checkpoint small blue triangle/badge
    const pcx = this.toMapX(78);
    const pcy = this.toMapY(150);
    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.arc(pcx, pcy, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = '#334155';
    ctx.font = '700 9px Georgia, serif';
    ctx.fillText('CHILTERN RAILWAY LINE', 10, railY - 5);

    ctx.fillStyle = '#1e293b';
    ctx.font = '800 9px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('THE PADDOCKS', this.toMapX(44), this.toMapY(99));
    ctx.fillText("ST JOHN'S PARADE", this.toMapX(88), this.toMapY(143));

    ctx.fillStyle = '#14532d';
    ctx.font = 'italic 700 9px Georgia, serif';
    ctx.fillText('PRIORY PARK', this.toMapX(32), this.toMapY(142));

    ctx.fillStyle = '#92400e';
    ctx.font = '800 8px Georgia, serif';
    ctx.fillText("ST JOHN'S HOUSE", this.toMapX(54), this.toMapY(179));

    ctx.fillStyle = '#1d4ed8';
    ctx.font = '700 7.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Police Checkpoint', pcx + 7, pcy + 3);

    ctx.fillStyle = '#1e3a8a';
    ctx.font = '700 7.5px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Shops · Fish Bar', this.toMapX(90), this.toMapY(105));
    ctx.fillText('Hardware · Pharmacy', this.toMapX(72), this.toMapY(118));
    ctx.fillText('Subway', this.toMapX(78), this.toMapY(130));

    // 8. Classic Compass Rose in top-right corner
    const rx = w - 26;
    const ry = 28;
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(rx, ry, 13, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.moveTo(rx, ry - 11);
    ctx.lineTo(rx - 3.5, ry);
    ctx.lineTo(rx + 3.5, ry);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.moveTo(rx, ry + 11);
    ctx.lineTo(rx - 3.5, ry);
    ctx.lineTo(rx + 3.5, ry);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0f172a';
    ctx.font = '800 8px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('N', rx, ry - 14);
    ctx.textAlign = 'left';

    // 9. Subtle paper-fold creases (3-panel folded tourist leaflet feel!)
    ctx.strokeStyle = 'rgba(100, 88, 70, 0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(w / 3, 0);
    ctx.lineTo(w / 3, h);
    ctx.moveTo((w * 2) / 3, 0);
    ctx.lineTo((w * 2) / 3, h);
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.stroke();

    // Subtle paper vignette border
    ctx.strokeStyle = 'rgba(71, 61, 47, 0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(2, 2, w - 4, h - 4);
  }
}
