import type {
  ArchColumn,
  ArchDoor,
  ArchSlidingDoor,
  ArchWindow,
  CadVectorUnderlay,
  ClearanceWarning,
  CurvedCabinetItem,
  CustomFloorPatch,
  CustomInkLayer,
  DimensionLineItem,
  FloorMaterial,
  FurnitureItem,
  Point,
  RenderStyle,
  SnapGuide,
  SurfaceMaterial,
  TextAnnotation,
  TextFontFamily,
  TileGridSize,
  TileMaterial,
  UnitPreset,
} from '../types/plan';
import {
  drawCurvedCabinet,
  drawDimensionBadge,
  drawFurnitureLocal,
  noShadow,
  roundRect,
  setShadow,
  strokeBevelRect,
} from './drawFurniture';
import {
  getFloorTextureCanvas,
  getSurfaceTextureCanvas,
  getTileTextureCanvas,
} from './textures';

const Z_ORDER = { rug: 0, chair: 1, furniture: 2, table: 3, decor: 4 };

export function getPatchPoints(patch: CustomFloorPatch): Point[] {
  if (patch.points && patch.points.length >= 3) {
    return patch.points;
  }
  return [
    { x: patch.x, y: patch.y },
    { x: patch.x + patch.w, y: patch.y },
    { x: patch.x + patch.w, y: patch.y + patch.h },
    { x: patch.x, y: patch.y + patch.h },
  ];
}

function drawFloorPatchPolygon(
  ctx: CanvasRenderingContext2D,
  patch: CustomFloorPatch,
  style: RenderStyle,
  tileGridSize: TileGridSize
) {
  const pts = getPatchPoints(patch);
  const tex = getSurfaceTextureCanvas(patch.material, style, tileGridSize);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) {
    ctx.lineTo(pts[i].x, pts[i].y);
  }
  ctx.closePath();
  ctx.fillStyle = ctx.createPattern(tex, 'repeat')!;
  ctx.fill();
  ctx.strokeStyle = 'rgba(108, 92, 74, 0.22)';
  ctx.lineWidth = 0.85;
  ctx.stroke();
  ctx.restore();
}

// Reusable offscreen buffer for pixel-accurate furniture silhouette shadows & modern_luxe filtering
let furnOffCanvas: HTMLCanvasElement | null = null;
function getFurnOffCanvas(w: number, h: number): HTMLCanvasElement {
  if (!furnOffCanvas) {
    furnOffCanvas = document.createElement('canvas');
  }
  if (furnOffCanvas.width !== w) furnOffCanvas.width = w;
  if (furnOffCanvas.height !== h) furnOffCanvas.height = h;
  return furnOffCanvas;
}

export function drawBevelWall(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  style: RenderStyle,
  showShadows = true
) {
  ctx.save();
  if (style === 'modern_luxe') {
    // Reference editorial architectural style: solid refined slate-charcoal walls with crisp drop shadow
    if (showShadows) setShadow(ctx, 16, 6, 9, 0.36, true);
    ctx.fillStyle = '#55585B';
    ctx.fillRect(x, y, w, h);
    noShadow(ctx);
    ctx.strokeStyle = '#3B3E40';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
    return;
  }
  if (showShadows) {
    setShadow(
      ctx,
      style === 'studio3d' ? 18 : 7,
      style === 'studio3d' ? 7 : 3,
      style === 'studio3d' ? 10 : 4,
      style === 'studio3d' ? 0.38 : 0.16
    );
  }
  ctx.fillStyle = style === 'studio3d' ? '#4C443C' : '#3E3731';
  roundRect(ctx, x, y, w, h, 2);
  ctx.fill();
  noShadow(ctx);

  if (style === 'studio3d' && w > 6 && h > 6) {
    const pad = 2.4;
    const cg = ctx.createLinearGradient(x, y, x + w, y + h);
    cg.addColorStop(0, '#72685E');
    cg.addColorStop(1, '#585047');
    ctx.fillStyle = cg;
    roundRect(ctx, x + pad, y + pad, w - pad * 2, h - pad * 2, 1);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 250, 242, 0.45)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x + 1.5, y + h - 1.5);
    ctx.lineTo(x + 1.5, y + 1.5);
    ctx.lineTo(x + w - 1.5, y + 1.5);
    ctx.stroke();
  }
  ctx.restore();
}

/**
 * 輸出／全局預覽專用「無縫一體化牆體渲染」：
 * 1. 相接牆線自動橋接規則：凡兩道牆線相接或間距 <= 3.5 cm（L 型轉角、T 型丁字、共線對接），自動向內延伸橋接無縫隙
 * 2. 採多通道聯集繪製（統一外框 → 統一實心填滿 → 統一內層質感 → 統一外投影），
 *    徹底消除所有相接牆線的塊狀接縫與重疊陰影！
 */
function drawSeamlessWallsUnion(
  ctx: CanvasRenderingContext2D,
  walls: { x: number; y: number; w: number; h: number }[],
  style: RenderStyle,
  showShadows: boolean
) {
  if (walls.length === 0) return;

  // Step 1: Clone & auto-bridge touching / near-touching wall joints (<= 3.5 cm tolerance)
  const bridged = walls.map((w) => ({ ...w }));
  const TOL = 3.5;

  for (let i = 0; i < bridged.length; i++) {
    const a = bridged[i];
    const aHoriz = a.w >= a.h;
    for (let j = 0; j < bridged.length; j++) {
      if (i === j) continue;
      const b = bridged[j];
      const bHoriz = b.w >= b.h;

      if (aHoriz && !bHoriz) {
        // Horizontal wall A meeting Vertical wall B (L-corner or T-junction)
        const yOverlap = a.y < b.y + b.h + TOL && a.y + a.h > b.y - TOL;
        if (yOverlap) {
          // A's right end touches B's left side
          if (Math.abs(a.x + a.w - b.x) <= TOL) {
            a.w = Math.max(a.w, b.x + Math.min(b.w, 6) - a.x);
          }
          // A's left end touches B's right side
          if (Math.abs(a.x - (b.x + b.w)) <= TOL) {
            const targetX = b.x + Math.max(0, b.w - 6);
            a.w += a.x - targetX;
            a.x = targetX;
          }
        }
      } else if (!aHoriz && bHoriz) {
        // Vertical wall A meeting Horizontal wall B
        const xOverlap = a.x < b.x + b.w + TOL && a.x + a.w > b.x - TOL;
        if (xOverlap) {
          // A's bottom end touches B's top side
          if (Math.abs(a.y + a.h - b.y) <= TOL) {
            a.h = Math.max(a.h, b.y + Math.min(b.h, 6) - a.y);
          }
          // A's top end touches B's bottom side
          if (Math.abs(a.y - (b.y + b.h)) <= TOL) {
            const targetY = b.y + Math.max(0, b.h - 6);
            a.h += a.y - targetY;
            a.y = targetY;
          }
        }
      } else if (aHoriz && bHoriz) {
        // Collinear horizontal butt-joint
        if (Math.abs(a.y - b.y) <= TOL && Math.abs(a.h - b.h) <= TOL) {
          if (b.x >= a.x + a.w - 1 && b.x - (a.x + a.w) <= TOL) {
            a.w = b.x + 2 - a.x;
          }
        }
      } else {
        // Collinear vertical butt-joint
        if (Math.abs(a.x - b.x) <= TOL && Math.abs(a.w - b.w) <= TOL) {
          if (b.y >= a.y + a.h - 1 && b.y - (a.y + a.h) <= TOL) {
            a.h = b.y + 2 - a.y;
          }
        }
      }
    }
  }

  // Compute tight bounding box for offscreen union compositing
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const w of bridged) {
    if (w.x < minX) minX = w.x;
    if (w.y < minY) minY = w.y;
    if (w.x + w.w > maxX) maxX = w.x + w.w;
    if (w.y + w.h > maxY) maxY = w.y + w.h;
  }

  const m = ctx.getTransform();
  const sx = Math.hypot(m.a, m.b) || 1;
  const res = Math.max(1.5, Math.min(3, sx));
  const pad = 10;
  const boxW = maxX - minX + pad * 2;
  const boxH = maxY - minY + pad * 2;
  const offW = Math.max(16, Math.ceil(boxW * res));
  const offH = Math.max(16, Math.ceil(boxH * res));

  const off = document.createElement('canvas');
  off.width = offW;
  off.height = offH;
  const og = off.getContext('2d')!;
  og.scale(res, res);
  og.translate(-minX + pad, -minY + pad);

  // Pass A: Unified crisp outer outline (drawn expanded BEFORE core fill so all interior junctions vanish!)
  if (style === 'modern_luxe') {
    og.fillStyle = '#3B3E40';
    for (const w of bridged) {
      og.fillRect(w.x - 0.9, w.y - 0.9, w.w + 1.8, w.h + 1.8);
    }
    // Pass B: Unified solid slate-charcoal core fill (100% seamless!)
    og.fillStyle = '#55585B';
    for (const w of bridged) {
      og.fillRect(w.x, w.y, w.w, w.h);
    }
  } else {
    // studio3d / watercolor: unified dark wall outer rim
    og.fillStyle = style === 'studio3d' ? '#4C443C' : '#3E3731';
    for (const w of bridged) {
      og.fillRect(w.x, w.y, w.w, w.h);
    }
    // Pass B (studio3d): Unified warm architectural top bevel seamlessly merged across every touching corner!
    if (style === 'studio3d') {
      const innerPad = 2.2;
      const cg = og.createLinearGradient(minX, minY, maxX, maxY);
      cg.addColorStop(0, '#72685E');
      cg.addColorStop(1, '#585047');
      og.fillStyle = cg;
      for (const w of bridged) {
        if (w.w > 6 && w.h > 6) {
          og.fillRect(
            w.x + innerPad,
            w.y + innerPad,
            Math.max(1, w.w - innerPad * 2),
            Math.max(1, w.h - innerPad * 2)
          );
        }
      }
      // Fill interior bevel bridges wherever two bridged walls overlap
      for (let i = 0; i < bridged.length; i++) {
        for (let j = i + 1; j < bridged.length; j++) {
          const a = bridged[i];
          const b = bridged[j];
          const ix1 = Math.max(a.x, b.x);
          const iy1 = Math.max(a.y, b.y);
          const ix2 = Math.min(a.x + a.w, b.x + b.w);
          const iy2 = Math.min(a.y + a.h, b.y + b.h);
          if (ix2 > ix1 && iy2 > iy1) {
            og.fillRect(
              ix1 + innerPad * 0.5,
              iy1 + innerPad * 0.5,
              Math.max(1, ix2 - ix1 - innerPad),
              Math.max(1, iy2 - iy1 - innerPad)
            );
          }
        }
      }
    }
  }

  // Composite the unified monolithic wall layer onto main canvas with ONE clean outer cast shadow!
  ctx.save();
  if (showShadows) {
    if (style === 'modern_luxe') {
      setShadow(ctx, 16, 6, 9, 0.36, true);
    } else if (style === 'studio3d') {
      setShadow(ctx, 18, 7, 10, 0.38, false);
    } else {
      setShadow(ctx, 7, 3, 4, 0.16, false);
    }
  }
  ctx.drawImage(off, minX - pad, minY - pad, boxW, boxH);
  noShadow(ctx);
  ctx.restore();
}

function drawRCColumn(
  ctx: CanvasRenderingContext2D,
  col: ArchColumn,
  style: RenderStyle,
  showShadows = true
) {
  ctx.save();
  if (showShadows) {
    setShadow(
      ctx,
      style === 'watercolor' ? 7 : 16,
      style === 'watercolor' ? 3 : 6,
      style === 'watercolor' ? 4 : 9,
      style === 'watercolor' ? 0.18 : 0.38,
      style === 'modern_luxe'
    );
  }
  ctx.fillStyle =
    style === 'modern_luxe'
      ? '#434649'
      : style === 'studio3d'
        ? '#36302B'
        : '#2E2925';
  ctx.fillRect(col.x, col.y, col.w, col.h);
  noShadow(ctx);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(col.x + 4, col.y + col.h - 4);
  ctx.lineTo(col.x + col.w - 4, col.y + 4);
  ctx.moveTo(col.x + 4, col.y + 4);
  ctx.lineTo(col.x + col.w - 4, col.y + col.h - 4);
  ctx.stroke();
  ctx.restore();
}

function drawPipeShaft(ctx: CanvasRenderingContext2D, s: ArchColumn) {
  ctx.save();
  ctx.fillStyle = '#E6E1D8';
  ctx.fillRect(s.x, s.y, s.w, s.h);
  ctx.strokeStyle = '#5B534B';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(s.x, s.y, s.w, s.h);
  ctx.beginPath();
  ctx.moveTo(s.x, s.y);
  ctx.lineTo(s.x + s.w, s.y + s.h);
  ctx.moveTo(s.x + s.w, s.y);
  ctx.lineTo(s.x, s.y + s.h);
  ctx.stroke();
  ctx.restore();
}

function drawCNSWindow(ctx: CanvasRenderingContext2D, win: ArchWindow) {
  ctx.save();
  if (win.horiz) {
    const w = win.x2 - win.x1;
    const t = win.t;
    ctx.fillStyle = '#F7F5F0';
    ctx.fillRect(win.x1, win.y1, w, t);
    ctx.strokeStyle = '#4C443C';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(win.x1, win.y1, w, t);
    ctx.fillStyle = '#5E554D';
    ctx.fillRect(win.x1, win.y1, 5, t);
    ctx.fillRect(win.x2 - 5, win.y1, 5, t);
    ctx.fillStyle = 'rgba(182, 218, 232, 0.45)';
    ctx.fillRect(win.x1 + 5, win.y1 + 3.5, w - 10, t - 7);
    ctx.strokeStyle = '#4B6B7A';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(win.x1 + 5, win.y1 + t * 0.36);
    ctx.lineTo(win.x1 + w * 0.54, win.y1 + t * 0.36);
    ctx.moveTo(win.x1 + w * 0.46, win.y1 + t * 0.64);
    ctx.lineTo(win.x2 - 5, win.y1 + t * 0.64);
    ctx.stroke();
  } else {
    const h = win.y2 - win.y1;
    const t = win.t;
    ctx.fillStyle = '#F7F5F0';
    ctx.fillRect(win.x1, win.y1, t, h);
    ctx.strokeStyle = '#4C443C';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(win.x1, win.y1, t, h);
    ctx.fillStyle = '#5E554D';
    ctx.fillRect(win.x1, win.y1, t, 5);
    ctx.fillRect(win.x1, win.y2 - 5, t, 5);
    ctx.fillStyle = 'rgba(182, 218, 232, 0.45)';
    ctx.fillRect(win.x1 + 3.5, win.y1 + 5, t - 7, h - 10);
    ctx.strokeStyle = '#4B6B7A';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(win.x1 + t * 0.36, win.y1 + 5);
    ctx.lineTo(win.x1 + t * 0.36, win.y1 + h * 0.54);
    ctx.moveTo(win.x1 + t * 0.64, win.y1 + h * 0.46);
    ctx.lineTo(win.x1 + t * 0.64, win.y2 - 5);
    ctx.stroke();
  }
  ctx.restore();
}

function drawSlidingDoor(ctx: CanvasRenderingContext2D, sd: ArchSlidingDoor) {
  ctx.save();
  ctx.fillStyle = '#F5F2EB';
  ctx.fillRect(sd.x, sd.y, sd.w, sd.t);
  ctx.strokeStyle = '#4C443C';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(sd.x, sd.y);
  ctx.lineTo(sd.x + sd.w, sd.y);
  ctx.moveTo(sd.x, sd.y + sd.t);
  ctx.lineTo(sd.x + sd.w, sd.y + sd.t);
  ctx.stroke();
  ctx.fillStyle = '#4C443C';
  ctx.fillRect(sd.x, sd.y, 6, sd.t);
  ctx.fillRect(sd.x + sd.w - 6, sd.y, 6, sd.t);
  const pw = sd.w * 0.52;
  ctx.fillStyle = 'rgba(176, 216, 232, 0.52)';
  ctx.fillRect(sd.x + 6, sd.y + 2.5, pw, 4.5);
  ctx.strokeStyle = '#3E5E6E';
  ctx.lineWidth = 1.3;
  ctx.strokeRect(sd.x + 6, sd.y + 2.5, pw, 4.5);
  ctx.fillRect(sd.x + sd.w - 6 - pw, sd.y + 8, pw, 4.5);
  ctx.strokeRect(sd.x + sd.w - 6 - pw, sd.y + 8, pw, 4.5);

  ctx.strokeStyle = 'rgba(72, 96, 108, 0.55)';
  ctx.lineWidth = 1.2;
  const ay = sd.y + sd.t + 10;
  ctx.beginPath();
  ctx.moveTo(sd.x + 40, ay);
  ctx.lineTo(sd.x + 95, ay);
  ctx.moveTo(sd.x + 87, ay - 4);
  ctx.lineTo(sd.x + 95, ay);
  ctx.lineTo(sd.x + 87, ay + 4);
  ctx.stroke();
  ctx.restore();
}

function drawCNSDoor(
  ctx: CanvasRenderingContext2D,
  d: ArchDoor,
  style: RenderStyle,
  isSelected = false,
  showShadows = true
) {
  ctx.save();
  ctx.fillStyle = isSelected ? '#1E82A0' : d.entry ? '#5E4632' : '#7D6650';
  if (d.jambAxis === 'x') {
    ctx.fillRect(d.jamb1, d.jambPos, 4, d.wallT);
    ctx.fillRect(d.jamb2 - 4, d.jambPos, 4, d.wallT);
  } else {
    ctx.fillRect(d.jambPos, d.jamb1, d.wallT, 4);
    ctx.fillRect(d.jambPos, d.jamb2 - 4, d.wallT, 4);
  }
  const rad1 = (d.startDeg * Math.PI) / 180;
  const rad2 = (d.endDeg * Math.PI) / 180;
  ctx.strokeStyle = isSelected
    ? '#1E82A0'
    : style === 'studio3d'
      ? 'rgba(92, 76, 60, 0.58)'
      : 'rgba(68, 56, 44, 0.65)';
  ctx.lineWidth = isSelected ? 2 : 1.25;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(d.hx, d.hy, d.w - 4, rad1, rad2, !!d.ccw);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.save();
  ctx.translate(d.hx, d.hy);
  ctx.rotate(rad2);
  if (showShadows) setShadow(ctx, 4, 1, 2, 0.22);
  ctx.fillStyle = isSelected ? '#2C8EB0' : d.entry ? '#7B5B3E' : '#C9AA85';
  roundRect(ctx, 0, -2.5, d.w - 4, 5, 1.5);
  ctx.fill();
  noShadow(ctx);
  ctx.strokeStyle = isSelected ? '#0F5266' : '#4A3A2C';
  ctx.lineWidth = isSelected ? 1.5 : 1.1;
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function drawEditableDimLine(
  ctx: CanvasRenderingContext2D,
  dim: DimensionLineItem,
  isSelected = false
) {
  ctx.save();
  const dx = dim.x2 - dim.x1;
  const dy = dim.y2 - dim.y1;
  const dist = Math.hypot(dx, dy);
  if (dist < 2) {
    ctx.restore();
    return;
  }
  const ux = dx / dist;
  const uy = dy / dist;
  // Normal perpendicular vector
  const nx = -uy;
  const ny = ux;
  const off = dim.offset;

  const ax = dim.x1 + nx * off;
  const ay = dim.y1 + ny * off;
  const bx = dim.x2 + nx * off;
  const by = dim.y2 + ny * off;

  const strokeCol = isSelected ? '#1E82A0' : '#6C6054';
  ctx.strokeStyle = strokeCol;
  ctx.lineWidth = isSelected ? 1.8 : 1.1;

  // Extension lines from object endpoints to dimension line
  const extDir = off >= 0 ? 1 : -1;
  ctx.beginPath();
  ctx.moveTo(dim.x1 + nx * extDir * 3, dim.y1 + ny * extDir * 3);
  ctx.lineTo(ax + nx * extDir * 6, ay + ny * extDir * 6);
  ctx.moveTo(dim.x2 + nx * extDir * 3, dim.y2 + ny * extDir * 3);
  ctx.lineTo(bx + nx * extDir * 6, by + ny * extDir * 6);
  // Main dimension line
  ctx.moveTo(ax - ux * 4, ay - uy * 4);
  ctx.lineTo(bx + ux * 4, by + uy * 4);
  ctx.stroke();

  // 45-degree architectural ticks at both ends
  const tickAngle = Math.atan2(dy, dx) + Math.PI / 4;
  const tx = Math.cos(tickAngle) * 5;
  const ty = Math.sin(tickAngle) * 5;
  ctx.lineWidth = isSelected ? 2.2 : 1.5;
  ctx.beginPath();
  ctx.moveTo(ax - tx, ay - ty);
  ctx.lineTo(ax + tx, ay + ty);
  ctx.moveTo(bx - tx, by - ty);
  ctx.lineTo(bx + tx, by + ty);
  ctx.stroke();

  // Label text
  const label = dim.customLabel?.trim() || `${Math.round(dist)} cm`;
  const mx = (ax + bx) / 2;
  const my = (ay + by) / 2;
  let angle = Math.atan2(dy, dx);
  if (angle > Math.PI / 2 || angle < -Math.PI / 2) {
    angle += Math.PI;
  }

  ctx.translate(mx, my);
  ctx.rotate(angle);
  ctx.font = '600 12px "Plus Jakarta Sans", "Noto Sans TC", sans-serif';
  const tw = ctx.measureText(label).width + 12;
  ctx.fillStyle = isSelected ? '#1E82A0' : '#F3EFE7';
  roundRect(ctx, -tw / 2, -9, tw, 18, 5);
  ctx.fill();
  ctx.fillStyle = isSelected ? '#FFFFFF' : '#3E352D';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 0.5);
  ctx.restore();

  // Draggable Endpoint Grips when selected (change anchor points & live-sync length!)
  if (isSelected) {
    ctx.save();
    [
      { x: dim.x1, y: dim.y1 },
      { x: dim.x2, y: dim.y2 },
    ].forEach((pt) => {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#1E82A0';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });
    ctx.restore();
  }
}

function drawWatercolorTree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  [
    { x: -r * 0.25, y: -r * 0.2, rad: r * 0.72, c: 'rgba(134, 174, 126, 0.34)' },
    { x: r * 0.24, y: -r * 0.12, rad: r * 0.66, c: 'rgba(105, 148, 102, 0.32)' },
    { x: 0, y: r * 0.22, rad: r * 0.68, c: 'rgba(156, 190, 138, 0.30)' },
  ].forEach((b) => {
    ctx.fillStyle = b.c;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.rad, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.strokeStyle = 'rgba(68, 92, 64, 0.55)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const rr = r * (0.76 + (i % 3) * 0.08);
    const px = Math.cos(a) * rr;
    const py = Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawUnitFixedKitchenBath(
  ctx: CanvasRenderingContext2D,
  unitId: string,
  style: RenderStyle
) {
  if (unitId === 'A1') {
    // Bath Fixtures (Kitchen counter is now an editable furniture block!)
    ctx.save();
    ctx.fillStyle = 'rgba(182, 218, 232, 0.28)';
    ctx.fillRect(458, 592, 100, 72);
    ctx.strokeStyle = '#5D7F8E';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(458, 592);
    ctx.lineTo(558, 592);
    ctx.lineTo(558, 664);
    ctx.stroke();
    setShadow(ctx, 6, 2, 3, 0.16);
    ctx.fillStyle = '#F7F5F0';
    roundRect(ctx, 545, 509, 49, 60, 3);
    ctx.fill();
    noShadow(ctx);
    strokeBevelRect(ctx, 545, 509, 49, 60, 3, style);
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, 552, 518, 32, 42, 8);
    ctx.fill();
    ctx.strokeStyle = '#9E968C';
    ctx.lineWidth = 1;
    ctx.stroke();
    setShadow(ctx, 6, 2, 3, 0.18);
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, 576, 578, 17, 36, 4);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(558, 596, 20, 14, 0, 0, Math.PI * 2);
    ctx.fill();
    noShadow(ctx);
    ctx.strokeStyle = '#8E8880';
    ctx.stroke();
    ctx.restore();
  } else if (unitId === 'B2') {
    ctx.save();
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, 550, 414, 135, 58, 8);
    ctx.fill();
    ctx.strokeStyle = '#8E8880';
    ctx.stroke();
    ctx.fillStyle = 'rgba(182, 218, 232, 0.28)';
    ctx.fillRect(546, 622, 146, 70);
    ctx.restore();
  }
}

export interface Render2DParams {
  ctx: CanvasRenderingContext2D;
  canvasW: number;
  canvasH: number;
  unit: UnitPreset;
  style: RenderStyle;
  floorMat: FloorMaterial;
  tileMat: TileMaterial;
  floorGridSize?: TileGridSize;
  tileGridSize?: TileGridSize;
  roomMaterials: Record<string, SurfaceMaterial>;
  customPatches: CustomFloorPatch[];
  draftPatch: { x: number; y: number; w: number; h: number } | null;
  furniture: FurnitureItem[];
  curvedCabinets: CurvedCabinetItem[];
  textAnnotations: TextAnnotation[];
  dimLines: DimensionLineItem[];
  doors: ArchDoor[];
  snapGuides: SnapGuide[];
  osnapPoint: Point | null;
  hoverWorldPt: Point | null;
  selectedId: string | null;
  showDims: boolean;
  showShadows?: boolean;
  /** 輸出／全局預覽模式：將所有牆線聯集融合為無縫一體牆體（消除塊狀接縫） */
  seamlessWalls?: boolean;
  zoom: number;
  panX: number;
  panY: number;
  customInk: CustomInkLayer | null;
  vectorUnderlay?: CadVectorUnderlay | null;
  inkImageCache: Map<string, HTMLImageElement>;
  draftPolyline: Point[];
  draftWall?: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    thick: number;
    kind: 'wall' | 'window';
  } | null;
  measurePts: Point[];
  calibratePts: Point[];
  warnings: ClearanceWarning[];
  showClearance: boolean;
}

export function getViewportTransform(
  canvasW: number,
  canvasH: number,
  unit: UnitPreset,
  showDims: boolean,
  zoom: number,
  panX: number,
  panY: number
) {
  const padX = showDims ? 95 : 44;
  const padY = showDims ? 85 : 44;
  const baseScale = Math.min(
    (canvasW - padX * 2) / unit.W,
    (canvasH - padY * 2) / unit.H
  );
  const scale = baseScale * zoom;
  const ox = canvasW / 2 - (unit.W / 2) * scale + panX;
  const oy = canvasH / 2 - (unit.H / 2) * scale + panY;
  return { scale, ox, oy };
}

export function render2DScene(p: Render2DParams) {
  const {
    ctx,
    canvasW,
    canvasH,
    unit,
    style,
    floorMat,
    tileMat,
    floorGridSize = 90,
    tileGridSize = 60,
    roomMaterials,
    customPatches,
    draftPatch,
    furniture,
    curvedCabinets,
    textAnnotations,
    dimLines,
    doors,
    snapGuides,
    osnapPoint,
    hoverWorldPt,
    selectedId,
    showDims,
    showShadows = true,
    seamlessWalls = false,
    zoom,
    panX,
    panY,
    customInk,
    vectorUnderlay,
    inkImageCache,
    draftPolyline,
    draftWall,
    measurePts,
    calibratePts,
    warnings,
    showClearance,
  } = p;

  ctx.fillStyle =
    style === 'modern_luxe'
      ? '#FFFFFF'
      : style === 'studio3d'
        ? '#F3EFE7'
        : '#FAF6EE';
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Subtle architectural dot grid (omitted on modern_luxe pure gallery paper)
  if (style !== 'modern_luxe') {
    ctx.fillStyle = 'rgba(130, 118, 102, 0.13)';
    for (let gx = 18; gx < canvasW; gx += 24) {
      for (let gy = 18; gy < canvasH; gy += 24) {
        ctx.fillRect(gx, gy, 1.2, 1.2);
      }
    }
  }

  const { scale, ox, oy } = getViewportTransform(
    canvasW,
    canvasH,
    unit,
    showDims,
    zoom,
    panX,
    panY
  );

  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);

  const woodCanvas = getFloorTextureCanvas(floorMat, style, floorGridSize);
  const tileCanvas = getTileTextureCanvas(tileMat, style, tileGridSize);
  const woodPat = ctx.createPattern(woodCanvas, 'repeat')!;

  const isCustomBlankUnit =
    unit.id === 'CUSTOM' || unit.projectId === 'proj-custom';

  if (!isCustomBlankUnit) {
    if (style === 'watercolor') {
      drawWatercolorTree(ctx, 25, 40, 44);
      drawWatercolorTree(ctx, unit.W - 22, 65, 48);
      drawWatercolorTree(ctx, unit.W - 18, unit.H - 45, 42);
    }

    setShadow(ctx, 32, 0, 16, 0.16);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(
      unit.interior.x + 5,
      unit.interior.y + 5,
      unit.interior.w - 10,
      unit.interior.h - 10
    );
    noShadow(ctx);

    ctx.fillStyle = woodPat;
    ctx.fillRect(
      unit.interior.x + 8,
      unit.interior.y + 8,
      unit.interior.w - 16,
      unit.interior.h - 16
    );
    if (unit.balcony) {
      ctx.fillStyle =
        style === 'modern_luxe'
          ? '#D5D8DA'
          : style === 'studio3d'
            ? '#D6C4A8'
            : '#E5D8C3';
      ctx.fillRect(
        unit.balcony.x + 8,
        unit.balcony.y + 8,
        unit.balcony.w - 16,
        unit.balcony.h - 4
      );
    }

    // Per-room individual floor/tile/stone materials (Main rooms use floorGridSize; Kitchen/Bath use tileGridSize!)
    unit.roomZones.forEach((rz) => {
      const overrideMat = roomMaterials[rz.id];
      const isTileRoom =
        rz.defaultMaterial === 'marble' ||
        rz.defaultMaterial === 'slate' ||
        rz.defaultMaterial === 'travertine';
      const mat: SurfaceMaterial =
        overrideMat || (isTileRoom ? tileMat : floorMat);
      const tex = getSurfaceTextureCanvas(
        mat,
        style,
        isTileRoom ? tileGridSize : floorGridSize
      );
      ctx.fillStyle = ctx.createPattern(tex, 'repeat')!;
      ctx.fillRect(rz.x, rz.y, rz.w, rz.h);
    });

    // User-drawn / magic-wand floor material patches (ALWAYS bottom Z-layer, under all other items!)
    customPatches.forEach((patch) =>
      drawFloorPatchPolygon(
        ctx,
        patch,
        style,
        patch.zoneKind === 'tile' ? tileGridSize : floorGridSize
      )
    );

    if (draftPatch) {
      ctx.save();
      ctx.fillStyle = 'rgba(30, 130, 160, 0.16)';
      ctx.fillRect(draftPatch.x, draftPatch.y, draftPatch.w, draftPatch.h);
      ctx.strokeStyle = '#1E82A0';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(draftPatch.x, draftPatch.y, draftPatch.w, draftPatch.h);
      ctx.setLineDash([]);
      ctx.restore();
    }

    // Wall AO shadows cast onto floor
    if (showShadows) {
      ctx.fillStyle =
        style === 'modern_luxe'
          ? 'rgba(30, 34, 38, 0.14)'
          : style === 'studio3d'
            ? 'rgba(48, 36, 24, 0.14)'
            : 'rgba(72, 60, 48, 0.09)';
      ctx.fillRect(unit.interior.x + 15, unit.interior.y + 15, unit.interior.w - 30, 14);
      ctx.fillRect(unit.interior.x + 15, unit.interior.y + 15, 14, unit.interior.h - 30);
    }

    // Note: Room labels are now loaded into editable/deletable textAnnotations!

    drawUnitFixedKitchenBath(ctx, unit.id, style);
  } else {
    // CUSTOM INK LAYER WORKSPACE: Paper sheet + Magic Zone Masked Floors + Transparent Extracted Ink!
    setShadow(ctx, 24, 0, 12, 0.12);
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, unit.W, unit.H);
    noShadow(ctx);

    if (customInk) {
      const iwCm = customInk.naturalWidth / customInk.pxPerCm;
      const ihCm = customInk.naturalHeight / customInk.pxPerCm;

      // 1. Magic-Wand Floor/Tile Zone Masks (editable material layers!)
      customInk.zoneMasks.forEach((zm) => {
        const maskImg = inkImageCache.get(zm.maskDataUrl);
        if (!maskImg) return;
        const off = document.createElement('canvas');
        off.width = maskImg.naturalWidth;
        off.height = maskImg.naturalHeight;
        const og = off.getContext('2d')!;
        og.drawImage(maskImg, 0, 0);
        og.globalCompositeOperation = 'source-in';
        og.fillStyle =
          zm.surface === 'wood'
            ? og.createPattern(woodCanvas, 'repeat')!
            : og.createPattern(tileCanvas, 'repeat')!;
        og.fillRect(0, 0, off.width, off.height);
        ctx.drawImage(off, customInk.offsetX, customInk.offsetY, iwCm, ihCm);
      });

      // User-drawn / magic-wand polygon floor patches (ALWAYS strictly below ink, walls, rugs & furniture!)
      customPatches.forEach((patch) =>
        drawFloorPatchPolygon(
          ctx,
          patch,
          style,
          patch.zoneKind === 'tile' ? tileGridSize : floorGridSize
        )
      );

      // 2. Transparent Extracted Ink Line Layer above floor materials!
      const inkImg = inkImageCache.get(customInk.transparentInkDataUrl);
      if (inkImg && customInk.opacity > 0.01) {
        ctx.save();
        ctx.globalAlpha = customInk.opacity;
        if (showShadows && (style === 'studio3d' || style === 'modern_luxe')) {
          setShadow(ctx, 10, 4, 6, 0.32, style === 'modern_luxe');
        }
        ctx.drawImage(inkImg, customInk.offsetX, customInk.offsetY, iwCm, ihCm);
        noShadow(ctx);
        ctx.restore();
      }
    } else if (vectorUnderlay || unit.walls.length > 0 || customPatches.length > 0) {
      // CAD (.dxf) / Vector PDF / Manual Wall Workspace: pure white canvas + bottom-layer floor patches + crisp vector underlay!
      customPatches.forEach((patch) =>
        drawFloorPatchPolygon(
          ctx,
          patch,
          style,
          patch.zoneKind === 'tile' ? tileGridSize : floorGridSize
        )
      );

      if (vectorUnderlay && vectorUnderlay.visible && vectorUnderlay.opacity > 0.01) {
        const hidden = new Set(vectorUnderlay.hiddenLayers);
        ctx.save();
        ctx.globalAlpha = vectorUnderlay.opacity;
        ctx.strokeStyle = style === 'modern_luxe' ? '#3B3F42' : '#4E443A';
        ctx.lineWidth = 1.05;
        ctx.beginPath();
        for (const s of vectorUnderlay.segments) {
          if (s.layer && hidden.has(s.layer)) continue;
          ctx.moveTo(s.x1, s.y1);
          ctx.lineTo(s.x2, s.y2);
        }
        ctx.stroke();
        ctx.restore();
      }
    } else {
      // Friendly placeholder prompt
      ctx.fillStyle = '#8C7E70';
      ctx.textAlign = 'center';
      ctx.font = '700 20px "Noto Sans TC", sans-serif';
      ctx.fillText('點左側「匯入圖面 (DXF / PDF / 圖檔)」匯入平面圖', unit.W / 2, unit.H / 2 - 14);
      ctx.font = '500 13px "Noto Sans TC", sans-serif';
      ctx.fillText(
        '支援 AutoCAD (.dxf)、向量 PDF 與黑白圖片，自動辨識實牆／門扇與 1:1 精準鎖點！',
        unit.W / 2,
        unit.H / 2 + 18
      );
      ctx.textAlign = 'left';
    }

    if (draftPatch) {
      ctx.save();
      ctx.fillStyle = 'rgba(30, 130, 160, 0.16)';
      ctx.fillRect(draftPatch.x, draftPatch.y, draftPatch.w, draftPatch.h);
      ctx.strokeStyle = '#1E82A0';
      ctx.lineWidth = 1.8;
      ctx.setLineDash([5, 4]);
      ctx.strokeRect(draftPatch.x, draftPatch.y, draftPatch.w, draftPatch.h);
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  // Curved Cabinets
  curvedCabinets.forEach((cab) =>
    drawCurvedCabinet(ctx, cab, style, cab.id === selectedId, showShadows)
  );

  // Furniture sorted by Z-layer (rug -> chair -> furniture -> table -> decor)
  // Chairs naturally tuck UNDER tables!
  const sortedFurn = [...furniture].sort(
    (a, b) => Z_ORDER[a.zLayer] - Z_ORDER[b.zLayer]
  );

  const mainTransform = ctx.getTransform();
  const mainScale = Math.hypot(mainTransform.a, mainTransform.b) || 1;
  const offRes = Math.max(1.5, Math.min(3, mainScale));

  sortedFurn.forEach((item) => {
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.rotate((item.rotation * Math.PI) / 180);

    const isRug = item.zLayer === 'rug';
    const isGlass = item.tableMaterial === 'glass';
    const isTall =
      item.type === 'wardrobe' ||
      item.type === 'wardrobe_l' ||
      item.type === 'fridge' ||
      item.type === 'car' ||
      item.height3d >= 52;

    if (isRug) {
      if (style === 'modern_luxe') {
        ctx.filter = 'saturate(0.42) contrast(1.08) brightness(0.95)';
      }
      drawFurnitureLocal(ctx, item, style, false);
      ctx.filter = 'none';
    } else {
      // Render crisp silhouette onto offscreen buffer first so ctx.clip() & modern_luxe ctx.filter NEVER suppress cast shadows!
      const pad =
        item.type === 'dining_set_round' || item.type === 'dining_set_rect'
          ? 70
          : 28;
      const boxW = item.width + pad * 2;
      const boxH = item.depth + pad * 2;
      const offW = Math.max(16, Math.ceil(boxW * offRes));
      const offH = Math.max(16, Math.ceil(boxH * offRes));
      const off = getFurnOffCanvas(offW, offH);
      const og = off.getContext('2d')!;
      og.setTransform(1, 0, 0, 1, 0, 0);
      og.clearRect(0, 0, offW, offH);
      og.save();
      og.scale(offRes, offRes);
      og.translate(boxW / 2, boxH / 2);
      if (style === 'modern_luxe') {
        og.filter = 'saturate(0.42) contrast(1.08) brightness(0.95)';
      }
      try {
        drawFurnitureLocal(og, item, style, false);
      } catch {
        // Guard against extreme transient dimensions
      }
      og.filter = 'none';
      og.restore();

      // Cast real architectural directional drop shadow on main canvas (world-scaled, unclipped!)
      if (showShadows) {
        if (style === 'studio3d' || style === 'modern_luxe') {
          const blur = isTall ? 18 : 14;
          const ox = isTall ? 7 : 5.5;
          const oy = isTall ? 10 : 8;
          const alpha = isGlass ? 0.2 : isTall ? 0.36 : 0.32;
          setShadow(ctx, blur, ox, oy, alpha, style === 'modern_luxe');
        } else {
          setShadow(ctx, 7, 3, 4, isGlass ? 0.1 : 0.16, false);
        }
      }
      ctx.drawImage(off, -boxW / 2, -boxH / 2, boxW, boxH);
      noShadow(ctx);
    }

    if (item.id === selectedId) {
      ctx.strokeStyle = '#1E82A0';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      roundRect(
        ctx,
        -item.width / 2 - 5,
        -item.depth / 2 - 5,
        item.width + 10,
        item.depth + 10,
        8
      );
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();

    if (item.id === selectedId) {
      drawDimensionBadge(
        ctx,
        item.x,
        item.y - Math.max(item.width, item.depth) / 2 - 18,
        `${Math.round(item.width)} × ${Math.round(item.depth)} cm`
      );
    }
  });

  // Architectural Walls, Columns, Shafts, Windows & Interactive Doors
  if (seamlessWalls) {
    drawSeamlessWallsUnion(ctx, unit.walls, style, showShadows);
  } else {
    unit.walls.forEach((w) => {
      drawBevelWall(ctx, w.x, w.y, w.w, w.h, style, showShadows);
      if (w.id && w.id === selectedId) {
        ctx.save();
        ctx.strokeStyle = '#1E82A0';
        ctx.lineWidth = 2.2;
        ctx.setLineDash([5, 3]);
        ctx.strokeRect(w.x - 3, w.y - 3, w.w + 6, w.h + 6);
        ctx.setLineDash([]);
        // Draggable endpoint handles to stretch/shorten wall right onto underlay ink!
        const horiz = w.w >= w.h;
        const pts = horiz
          ? [
              { x: w.x, y: w.y + w.h / 2 },
              { x: w.x + w.w, y: w.y + w.h / 2 },
            ]
          : [
              { x: w.x + w.w / 2, y: w.y },
              { x: w.x + w.w / 2, y: w.y + w.h },
            ];
        pts.forEach((pt) => {
          ctx.fillStyle = '#FFFFFF';
          ctx.strokeStyle = '#1E82A0';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
        ctx.restore();
      }
    });
  }
  unit.columns.forEach((c) => drawRCColumn(ctx, c, style, showShadows));
  unit.shafts.forEach((s) => drawPipeShaft(ctx, s));
  if (unit.slidingDoor) drawSlidingDoor(ctx, unit.slidingDoor);
  unit.windows.forEach((win) => {
    drawCNSWindow(ctx, win);
    if (win.id && win.id === selectedId) {
      ctx.save();
      ctx.strokeStyle = '#1E82A0';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      if (win.horiz) {
        ctx.strokeRect(win.x1 - 3, win.y1 - 3, win.x2 - win.x1 + 6, win.t + 6);
      } else {
        ctx.strokeRect(win.x1 - 3, win.y1 - 3, win.t + 6, win.y2 - win.y1 + 6);
      }
      ctx.setLineDash([]);
      // Draggable endpoint handles to resize window cleanly on wall!
      const wPts = win.horiz
        ? [
            { x: win.x1, y: win.y1 + win.t / 2 },
            { x: win.x2, y: win.y1 + win.t / 2 },
          ]
        : [
            { x: win.x1 + win.t / 2, y: win.y1 },
            { x: win.x1 + win.t / 2, y: win.y2 },
          ];
      wPts.forEach((pt) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#1E82A0';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      ctx.restore();
    }
  });
  doors.forEach((d, idx) =>
    drawCNSDoor(ctx, d, style, (d.id || `door-${idx}`) === selectedId, showShadows)
  );

  if (showDims) {
    dimLines.forEach((dim) =>
      drawEditableDimLine(ctx, dim, dim.id === selectedId)
    );
  }

  // Wall Auto-Snap Visual Guide Lines
  if (snapGuides.length > 0) {
    ctx.save();
    ctx.strokeStyle = '#10A37F';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    snapGuides.forEach((g) => {
      ctx.beginPath();
      if (g.axis === 'x') {
        ctx.moveTo(g.pos, g.from);
        ctx.lineTo(g.pos, g.to);
      } else {
        ctx.moveTo(g.from, g.pos);
        ctx.lineTo(g.to, g.pos);
      }
      ctx.stroke();
    });
    ctx.setLineDash([]);
    ctx.restore();
  }

  // User Text Annotations (Fine Gothic / Noto Sans TC 300 default + boldable + selectable font)
  const resolveFontCss = (ff: TextFontFamily) => {
    switch (ff) {
      case 'noto_serif':
        return '"Noto Serif TC", Georgia, serif';
      case 'rounded':
        return '"Microsoft JhengHei", "PingFang TC", "Noto Sans TC", sans-serif';
      case 'mono':
        return '"Plus Jakarta Sans", ui-monospace, "Noto Sans TC", monospace';
      case 'noto_sans':
      default:
        return '"Noto Sans TC", "PingFang TC", sans-serif';
    }
  };

  textAnnotations.forEach((ta) => {
    ctx.save();
    ctx.font = `${ta.fontWeight} ${ta.fontSize}px ${resolveFontCss(ta.fontFamily)}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    const lines = ta.text.split('\n');
    const lineH = ta.fontSize * 1.32;
    const maxW = Math.max(...lines.map((l) => ctx.measureText(l).width), 28);
    const totalH = lines.length * lineH;

    // Subtle soft paper halo so thin gothic text remains super crisp over wood/tile textures
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(250, 248, 244, 0.88)';
    lines.forEach((line, idx) => {
      const ly = ta.y - totalH / 2 + lineH * (idx + 0.5);
      ctx.strokeText(line, ta.x, ly);
      ctx.fillStyle = ta.color;
      ctx.fillText(line, ta.x, ly);
    });

    if (ta.id === selectedId) {
      ctx.strokeStyle = '#1E82A0';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 3]);
      roundRect(
        ctx,
        ta.x - maxW / 2 - 10,
        ta.y - totalH / 2 - 6,
        maxW + 20,
        totalH + 12,
        6
      );
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.restore();
  });

  // Draft Wall / Window live rubber-band preview
  if (draftWall) {
    const horiz = Math.abs(draftWall.x2 - draftWall.x1) >= Math.abs(draftWall.y2 - draftWall.y1);
    const len = Math.round(
      horiz
        ? Math.abs(draftWall.x2 - draftWall.x1)
        : Math.abs(draftWall.y2 - draftWall.y1)
    );
    ctx.save();
    const rx = horiz
      ? Math.min(draftWall.x1, draftWall.x2)
      : draftWall.x1 - draftWall.thick / 2;
    const ry = horiz
      ? draftWall.y1 - draftWall.thick / 2
      : Math.min(draftWall.y1, draftWall.y2);
    const rw = horiz ? Math.max(8, len) : draftWall.thick;
    const rh = horiz ? draftWall.thick : Math.max(8, len);
    ctx.fillStyle =
      draftWall.kind === 'wall'
        ? 'rgba(42, 36, 31, 0.55)'
        : 'rgba(75, 138, 168, 0.45)';
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = '#1E82A0';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.setLineDash([]);
    if (len >= 5) {
      drawDimensionBadge(
        ctx,
        rx + rw / 2,
        ry - 14,
        `${draftWall.kind === 'wall' ? '實牆' : '窗戶'} ${len} cm`,
        '#1E82A0'
      );
    }
    ctx.restore();
  }

  // Draft Polyline preview (with live rubber-band to hovered/osnapped point!)
  if (draftPolyline.length > 0) {
    ctx.save();
    ctx.strokeStyle = '#1E82A0';
    ctx.lineWidth = 3;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(draftPolyline[0].x, draftPolyline[0].y);
    for (let i = 1; i < draftPolyline.length; i++) {
      ctx.lineTo(draftPolyline[i].x, draftPolyline[i].y);
    }
    const targetPt = osnapPoint || hoverWorldPt;
    if (targetPt) {
      ctx.lineTo(targetPt.x, targetPt.y);
      const last = draftPolyline[draftPolyline.length - 1];
      const segLen = Math.round(Math.hypot(targetPt.x - last.x, targetPt.y - last.y));
      if (segLen > 5) {
        drawDimensionBadge(
          ctx,
          (last.x + targetPt.x) / 2,
          (last.y + targetPt.y) / 2 - 14,
          `${segLen} cm`,
          '#1E82A0'
        );
      }
    }
    ctx.stroke();
    ctx.setLineDash([]);
    draftPolyline.forEach((pt) => {
      ctx.fillStyle = '#1E82A0';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 5, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  // Selected Unlocked Floor Patch Editing Overlay (Polygon boundary + Draggable Vertex Nodes + '+' Edge Midpoint Adders!)
  if (selectedId) {
    const selPatch = customPatches.find(
      (cp) => cp.id === selectedId && !cp.locked
    );
    if (selPatch) {
      const pts = getPatchPoints(selPatch);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.closePath();
      ctx.strokeStyle = '#1E82A0';
      ctx.lineWidth = 2.2;
      ctx.setLineDash([6, 4]);
      ctx.stroke();
      ctx.setLineDash([]);

      // '+' Midpoint handles along every edge to insert new polygon nodes!
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        if (Math.hypot(b.x - a.x, b.y - a.y) < 28) continue;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        ctx.fillStyle = '#10A37F';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(mx, my, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Tiny '+' icon inside midpoint circle
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(mx - 2.6, my);
        ctx.lineTo(mx + 2.6, my);
        ctx.moveTo(mx, my - 2.6);
        ctx.lineTo(mx, my + 2.6);
        ctx.stroke();
      }

      // Draggable Vertex Nodes
      pts.forEach((pt) => {
        ctx.fillStyle = '#FFFFFF';
        ctx.strokeStyle = '#1E82A0';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      });
      ctx.restore();
    }
  }

  // Live CAD Measure Preview (rubber-band from point 1 to osnapped/hovered point!)
  if (measurePts.length === 1) {
    const a = measurePts[0];
    const b = osnapPoint || hoverWorldPt;
    if (b) {
      ctx.save();
      ctx.strokeStyle = '#C95B2B';
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#C95B2B';
      ctx.beginPath();
      ctx.arc(a.x, a.y, 4.5, 0, Math.PI * 2);
      ctx.fill();
      const dist = Math.round(Math.hypot(b.x - a.x, b.y - a.y));
      if (dist > 3) {
        drawDimensionBadge(
          ctx,
          (a.x + b.x) / 2,
          (a.y + b.y) / 2 - 14,
          `${dist} cm`,
          '#C95B2B'
        );
      }
      ctx.restore();
    }
  }

  // CAD Endpoint OSNAP Marker (Orange-Gold Square!)
  if (osnapPoint) {
    ctx.save();
    ctx.strokeStyle = '#E67E22';
    ctx.fillStyle = 'rgba(230, 126, 34, 0.18)';
    ctx.lineWidth = 2;
    ctx.fillRect(osnapPoint.x - 6, osnapPoint.y - 6, 12, 12);
    ctx.strokeRect(osnapPoint.x - 6, osnapPoint.y - 6, 12, 12);
    ctx.restore();
  }

  // Calibration Points
  if (calibratePts.length > 0) {
    ctx.save();
    ctx.strokeStyle = '#B84A24';
    ctx.lineWidth = 2.5;
    if (calibratePts.length === 2) {
      ctx.beginPath();
      ctx.moveTo(calibratePts[0].x, calibratePts[0].y);
      ctx.lineTo(calibratePts[1].x, calibratePts[1].y);
      ctx.stroke();
    }
    calibratePts.forEach((pt, idx) => {
      ctx.fillStyle = '#B84A24';
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
      ctx.fill();
      drawDimensionBadge(ctx, pt.x, pt.y - 16, `校準點 ${idx + 1}`, '#B84A24');
    });
    ctx.restore();
  }

  // Smart Clearance Warnings (< 60cm)
  if (showClearance && warnings.length > 0) {
    warnings.forEach((w) => {
      ctx.save();
      ctx.strokeStyle = '#D96B27';
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(w.x1, w.y1);
      ctx.lineTo(w.x2, w.y2);
      ctx.stroke();
      ctx.setLineDash([]);
      drawDimensionBadge(
        ctx,
        (w.x1 + w.x2) / 2,
        (w.y1 + w.y2) / 2,
        `⚠ ${w.distanceCm} cm`,
        '#D96B27'
      );
      ctx.restore();
    });
  }

  ctx.restore();
}

/**
 * 2.5D 貼圖模型屋渲染引擎：
 * 地坪投影真實木地板／磁磚材質，所有動態擺放的家具頂面皆投影高精度平面圖塊！
 */
export function renderIsoScene(params: {
  ctx: CanvasRenderingContext2D;
  canvasW: number;
  canvasH: number;
  unit: UnitPreset;
  floorMat: FloorMaterial;
  tileMat: TileMaterial;
  floorGridSize?: TileGridSize;
  tileGridSize?: TileGridSize;
  roomMaterials: Record<string, SurfaceMaterial>;
  customPatches: CustomFloorPatch[];
  furniture: FurnitureItem[];
  isoQuarter: number;
  zoom: number;
  panX: number;
  panY: number;
}) {
  const {
    ctx,
    canvasW,
    canvasH,
    unit,
    floorMat,
    tileMat,
    floorGridSize = 90,
    tileGridSize = 60,
    roomMaterials,
    customPatches,
    furniture,
    isoQuarter,
    zoom,
    panX,
    panY,
  } = params;

  ctx.fillStyle = '#EAE5DC';
  ctx.fillRect(0, 0, canvasW, canvasH);

  const cx = canvasW / 2 + panX;
  const cy = canvasH / 2 + 20 + panY;
  const baseS = Math.min(canvasW / (unit.W * 1.28), canvasH / (unit.H * 0.98)) * 0.92;
  const s = baseS * zoom;

  const midX = unit.W / 2;
  const midY = unit.H / 2;

  function rotPt(x: number, y: number): [number, number] {
    const nx = x - midX;
    const ny = y - midY;
    if (isoQuarter === 0) return [nx, ny];
    if (isoQuarter === 1) return [-ny, nx];
    if (isoQuarter === 2) return [-nx, -ny];
    return [ny, -nx];
  }

  function iso(x: number, y: number, z = 0): [number, number] {
    const [rx, ry] = rotPt(x, y);
    return [(rx - ry) * 0.866 * s + cx, (rx + ry) * 0.44 * s - z * s + cy];
  }

  function applyTopTransform(
    x: number,
    y: number,
    w: number,
    d: number,
    z: number
  ) {
    const p0 = iso(x, y, z);
    const px = iso(x + w, y, z);
    const py = iso(x, y + d, z);
    ctx.transform(
      (px[0] - p0[0]) / w,
      (px[1] - p0[1]) / w,
      (py[0] - p0[0]) / d,
      (py[1] - p0[1]) / d,
      p0[0],
      p0[1]
    );
  }

  function drawBox(
    x: number,
    y: number,
    w: number,
    d: number,
    h: number,
    topCol: string,
    leftCol: string,
    rightCol: string,
    topFn?: (g: CanvasRenderingContext2D, bw: number, bd: number) => void
  ) {
    const p0 = iso(x, y, 0);
    const p1 = iso(x + w, y, 0);
    const p2 = iso(x + w, y + d, 0);
    const p3 = iso(x, y + d, 0);
    const t0 = iso(x, y, h);
    const t1 = iso(x + w, y, h);
    const t2 = iso(x + w, y + d, h);
    const t3 = iso(x, y + d, h);

    const faces = [
      { pts: [p0, p1, t1, t0], col: leftCol, depth: (p0[1] + p1[1]) / 2 },
      { pts: [p1, p2, t2, t1], col: rightCol, depth: (p1[1] + p2[1]) / 2 },
      { pts: [p2, p3, t3, t2], col: leftCol, depth: (p2[1] + p3[1]) / 2 },
      { pts: [p3, p0, t0, t3], col: rightCol, depth: (p3[1] + p0[1]) / 2 },
    ].sort((a, b) => a.depth - b.depth);

    faces.slice(2).forEach((f) => {
      ctx.beginPath();
      ctx.moveTo(f.pts[0][0], f.pts[0][1]);
      for (let i = 1; i < 4; i++) ctx.lineTo(f.pts[i][0], f.pts[i][1]);
      ctx.closePath();
      ctx.fillStyle = f.col;
      ctx.fill();
      ctx.strokeStyle = 'rgba(55, 42, 28, 0.20)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
    });

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(t0[0], t0[1]);
    ctx.lineTo(t1[0], t1[1]);
    ctx.lineTo(t2[0], t2[1]);
    ctx.lineTo(t3[0], t3[1]);
    ctx.closePath();
    ctx.fillStyle = topCol;
    ctx.fill();
    if (topFn) {
      ctx.save();
      ctx.clip();
      applyTopTransform(x, y, w, d, h);
      topFn(ctx, w, d);
      ctx.restore();
    }
    ctx.strokeStyle = 'rgba(55, 42, 28, 0.24)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.restore();
  }

  const woodTex = getFloorTextureCanvas(floorMat, 'studio3d', floorGridSize);

  // 1. Floor slab with projected wood + tile + rugs!
  const rugs = furniture.filter((f) => f.zLayer === 'rug');
  drawBox(
    unit.interior.x,
    unit.interior.y,
    unit.interior.w,
    unit.interior.h,
    14,
    '#E5D2B5',
    '#C2AF95',
    '#AE9B81',
    (g, w, d) => {
      g.fillStyle = g.createPattern(woodTex, 'repeat')!;
      g.fillRect(0, 0, w, d);
      unit.roomZones.forEach((rz) => {
        if (rz.y < unit.interior.y) return;
        const overrideMat = roomMaterials[rz.id];
        const isTileRoom =
          rz.defaultMaterial === 'marble' ||
          rz.defaultMaterial === 'slate' ||
          rz.defaultMaterial === 'travertine';
        const mat: SurfaceMaterial =
          overrideMat || (isTileRoom ? tileMat : floorMat);
        const tex = getSurfaceTextureCanvas(
          mat,
          'studio3d',
          isTileRoom ? tileGridSize : floorGridSize
        );
        g.fillStyle = g.createPattern(tex, 'repeat')!;
        g.fillRect(rz.x - unit.interior.x, rz.y - unit.interior.y, rz.w, rz.h);
      });
      customPatches.forEach((patch) => {
        const tex = getSurfaceTextureCanvas(
          patch.material,
          'studio3d',
          patch.zoneKind === 'tile' ? tileGridSize : floorGridSize
        );
        g.fillStyle = g.createPattern(tex, 'repeat')!;
        g.fillRect(
          patch.x - unit.interior.x,
          patch.y - unit.interior.y,
          patch.w,
          patch.h
        );
      });
      rugs.forEach((r) => {
        g.save();
        g.translate(r.x - unit.interior.x, r.y - unit.interior.y);
        g.rotate((r.rotation * Math.PI) / 180);
        drawFurnitureLocal(g, r, 'studio3d', false);
        g.restore();
      });
    }
  );

  if (unit.balcony) {
    drawBox(
      unit.balcony.x,
      unit.balcony.y,
      unit.balcony.w,
      unit.balcony.h,
      12,
      '#D6C4A8',
      '#B8A58B',
      '#A59277'
    );
  }

  type IsoBlock = {
    x: number;
    y: number;
    w: number;
    d: number;
    h: number;
    t: string;
    l: string;
    r: string;
    topFn?: (g: CanvasRenderingContext2D, bw: number, bd: number) => void;
  };

  const furnBlocks: IsoBlock[] = furniture
    .filter((f) => f.zLayer !== 'rug')
    .map((f) => {
      const isRot90 = Math.abs(Math.sin((f.rotation * Math.PI) / 180)) > 0.7;
      const bw = isRot90 ? f.depth : f.width;
      const bd = isRot90 ? f.width : f.depth;
      return {
        x: f.x - bw / 2,
        y: f.y - bd / 2,
        w: bw,
        d: bd,
        h: f.height3d || 24,
        t: f.color,
        l: f.shadeColor,
        r: '#948370',
        topFn: (g, boxW, boxD) => {
          g.save();
          g.translate(boxW / 2, boxD / 2);
          g.rotate((f.rotation * Math.PI) / 180);
          drawFurnitureLocal(g, f, 'studio3d', false);
          g.restore();
        },
      };
    });

  const allBlocks: IsoBlock[] = [
    ...unit.walls.map((w) => ({
      x: w.x,
      y: w.y,
      w: w.w,
      d: w.h,
      h: w.h3d,
      t: '#F5F1E9',
      l: '#DCD4C7',
      r: '#C7BDB0',
    })),
    ...unit.columns.map((c) => ({
      x: c.x,
      y: c.y,
      w: c.w,
      d: c.h,
      h: 74,
      t: '#5E564E',
      l: '#4C453E',
      r: '#3E3832',
    })),
    ...furnBlocks,
  ];

  allBlocks
    .map((b) => ({ ...b, depth: iso(b.x + b.w / 2, b.y + b.d / 2, 0)[1] }))
    .sort((a, b) => a.depth - b.depth)
    .forEach((b) => drawBox(b.x, b.y, b.w, b.d, b.h, b.t, b.l, b.r, b.topFn));
}
