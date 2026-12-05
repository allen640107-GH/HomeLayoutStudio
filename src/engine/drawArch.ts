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
  createCadBwContextProxy,
  drawCurvedCabinet,
  drawDimensionBadge,
  drawFurnitureLocal,
  getDiningChairLimits,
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
  if (style === 'cad_bw') {
    // 2D CAD Black-and-White architectural poche walls (純黑白無陰影)
    ctx.fillStyle = '#222222';
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 0.9;
    ctx.strokeRect(x, y, w, h);
    ctx.restore();
    return;
  }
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
  if (style === 'cad_bw') {
    og.fillStyle = '#222222';
    for (const w of bridged) {
      og.fillRect(w.x, w.y, w.w, w.h);
    }
  } else if (style === 'modern_luxe') {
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
  if (showShadows && style !== 'cad_bw') {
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
  if (showShadows && style !== 'cad_bw') {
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
    style === 'cad_bw'
      ? '#1A1A1A'
      : style === 'modern_luxe'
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

function drawPipeShaft(ctx: CanvasRenderingContext2D, s: ArchColumn, style: RenderStyle = 'studio3d') {
  ctx.save();
  ctx.fillStyle = style === 'cad_bw' ? '#FFFFFF' : '#E6E1D8';
  ctx.fillRect(s.x, s.y, s.w, s.h);
  ctx.strokeStyle = style === 'cad_bw' ? '#222222' : '#5B534B';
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

function drawCNSWindow(ctx: CanvasRenderingContext2D, win: ArchWindow, style: RenderStyle = 'studio3d') {
  ctx.save();
  const isBw = style === 'cad_bw';
  const len = Math.max(
    18,
    win.horiz ? Math.abs(win.x2 - win.x1) : Math.abs(win.y2 - win.y1)
  );
  const t = Math.max(8, win.t);

  if (win.horiz) {
    ctx.translate(Math.min(win.x1, win.x2), win.y1);
  } else {
    ctx.translate(win.x1 + t, Math.min(win.y1, win.y2));
    ctx.rotate(Math.PI / 2);
  }

  // 1. Crisp architectural sill / opening cavity
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, len, t);

  // Outer & inner wall-aligned sill lines
  ctx.strokeStyle = isBw ? '#1E1E1E' : '#3E3731';
  ctx.lineWidth = 1.25;
  ctx.strokeRect(0, 0, len, t);

  // 2. Left & right window jamb frames (窗框兩側立料)
  const jambW = Math.min(5, len * 0.12);
  ctx.fillStyle = isBw ? '#1E1E1E' : '#4C443C';
  ctx.fillRect(0, 0, jambW, t);
  ctx.fillRect(len - jambW, 0, jambW, t);

  const winType = win.windowType || 'sliding';
  const innerLen = Math.max(8, len - jambW * 2);

  if (winType === 'fixed') {
    // 單片固定玻璃（無雙扇交疊，單一連續置中玻璃片）
    const paneH = Math.max(3, t * 0.34);
    const paneY = (t - paneH) / 2;
    ctx.fillStyle = isBw ? '#FFFFFF' : 'rgba(170, 214, 232, 0.58)';
    ctx.strokeStyle = isBw ? '#1E1E1E' : '#2F5566';
    ctx.lineWidth = 1.2;
    ctx.fillRect(jambW, paneY, innerLen, paneH);
    ctx.strokeRect(jambW, paneY, innerLen, paneH);
    // Center hairline glazing line
    ctx.strokeStyle = isBw ? '#444444' : 'rgba(47, 85, 102, 0.55)';
    ctx.lineWidth = 0.85;
    ctx.beginPath();
    ctx.moveTo(jambW, t * 0.5);
    ctx.lineTo(len - jambW, t * 0.5);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (winType === 'awning') {
    // 外推窗／外開窗（標準 CNS 類似門片表現：窗框＋鉸鏈側開啟窗扇＋90° 虛線圓弧軌跡）
    const leafT = Math.min(4.2, jambW);
    const hingeLeft = !win.flipHinge;
    const pushUp = !!win.flip; // false=朝下(+Y), true=朝上(-Y)
    const hx = hingeLeft ? jambW / 2 : len - jambW / 2;
    const hy = pushUp ? 0 : t;
    const swingR = Math.max(12, len - jambW);

    // Subtle glass sill centerline inside frame
    ctx.strokeStyle = isBw ? 'rgba(30, 30, 30, 0.35)' : 'rgba(47, 85, 102, 0.38)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(jambW, t * 0.5);
    ctx.lineTo(len - jambW, t * 0.5);
    ctx.stroke();

    // 90° dashed swing arc (exact CNS casement / out-swing arc)
    let startAng = 0;
    let endAng = Math.PI / 2;
    let ccw = false;
    if (hingeLeft && !pushUp) {
      startAng = 0;
      endAng = Math.PI / 2;
      ccw = false;
    } else if (hingeLeft && pushUp) {
      startAng = 0;
      endAng = -Math.PI / 2;
      ccw = true;
    } else if (!hingeLeft && !pushUp) {
      startAng = Math.PI;
      endAng = Math.PI / 2;
      ccw = true;
    } else {
      startAng = Math.PI;
      endAng = -Math.PI / 2;
      ccw = false;
    }

    ctx.strokeStyle = isBw ? 'rgba(30, 30, 30, 0.62)' : 'rgba(47, 85, 102, 0.72)';
    ctx.lineWidth = 1.15;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(hx, hy, swingR, startAng, endAng, ccw);
    ctx.stroke();
    ctx.setLineDash([]);

    // Open glass window sash leaf extending at 90° from the hinge jamb
    ctx.fillStyle = isBw ? '#FFFFFF' : 'rgba(166, 214, 232, 0.78)';
    ctx.strokeStyle = isBw ? '#1E1E1E' : '#24586E';
    ctx.lineWidth = 1.2;
    const leafY = pushUp ? hy - swingR : hy;
    ctx.fillRect(hx - leafT / 2, leafY, leafT, swingR);
    ctx.strokeRect(hx - leafT / 2, leafY, leafT, swingR);

    ctx.restore();
    return;
  }

  // 3. Standard Sliding Window: Continuous longitudinal centerline / track bar (貫穿左右的中間橫向軌道線)
  ctx.strokeStyle = isBw ? '#1E1E1E' : '#4C443C';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(jambW, t * 0.5);
  ctx.lineTo(len - jambW, t * 0.5);
  ctx.stroke();

  // 4. Left & right staggered glass window sashes (左右兩片交錯玻璃窗扇)
  const overlap = Math.min(4, innerLen * 0.06);
  const sashLen = innerLen * 0.5 + overlap;
  const sashH = Math.max(2.6, t * 0.24);
  const topY = t * 0.16;
  const botY = t - topY - sashH;

  ctx.fillStyle = isBw ? '#FFFFFF' : 'rgba(170, 214, 232, 0.58)';
  ctx.strokeStyle = isBw ? '#1E1E1E' : '#2F5566';
  ctx.lineWidth = 1.15;

  // Left glass sash (outer track)
  ctx.fillRect(jambW, topY, sashLen, sashH);
  ctx.strokeRect(jambW, topY, sashLen, sashH);

  // Right glass sash (inner track)
  ctx.fillRect(len - jambW - sashLen, botY, sashLen, sashH);
  ctx.strokeRect(len - jambW - sashLen, botY, sashLen, sashH);

  // Center meeting stile ticks (中央勾疊料小豎線)
  ctx.strokeStyle = isBw ? '#1E1E1E' : '#3E3731';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(len * 0.5, topY);
  ctx.lineTo(len * 0.5, botY + sashH);
  ctx.stroke();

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
  const isBw = style === 'cad_bw';
  const effShadow = showShadows && !isBw;
  const doorType = d.doorType || 'swing';
  const leafT = 5; // Unified thickness for BOTH door jamb & door leaf (門框與門片等寬對齊)
  const jambCol = isSelected ? '#1E82A0' : isBw ? '#1E1E1E' : d.entry ? '#5E4632' : '#7D6650';
  const leafFill = isSelected ? '#2C8EB0' : isBw ? '#FFFFFF' : d.entry ? '#7B5B3E' : '#C9AA85';
  const leafStroke = isSelected ? '#0F5266' : isBw ? '#1E1E1E' : '#4A3A2C';
  const arcStroke = isSelected
    ? '#1E82A0'
    : isBw
      ? 'rgba(30, 30, 30, 0.58)'
      : style === 'studio3d'
        ? 'rgba(92, 76, 60, 0.58)'
        : 'rgba(68, 56, 44, 0.65)';

  // --- 1. SLIDING DOOR (橫／直雙向支援，單片滑門＋透明門洞露地坪＋滑向箭頭) ---
  if (doorType === 'sliding') {
    const isH = d.jambAxis === 'x';
    const sx = isH ? Math.min(d.jamb1, d.jamb2) : d.jambPos;
    const sy = isH ? d.jambPos : Math.min(d.jamb1, d.jamb2);
    const len = Math.max(40, Math.abs(d.jamb2 - d.jamb1));
    const t = Math.max(10, d.wallT);

    // Transform into local horizontal track coords (0..len, 0..t)
    ctx.translate(sx, sy);
    if (!isH) {
      ctx.translate(t, 0);
      ctx.rotate(Math.PI / 2);
    }

    // Transparent opening (no opaque white fill — floor material shows right through!)
    // Left & right jamb blocks (exact same width as leafT)
    ctx.fillStyle = jambCol;
    ctx.fillRect(0, 0, leafT, t);
    ctx.fillRect(len - leafT, 0, leafT, t);

    // Subtle dashed center track guide line across the transparent opening
    ctx.strokeStyle = isSelected
      ? 'rgba(30, 130, 160, 0.72)'
      : isBw
        ? 'rgba(30, 30, 30, 0.45)'
        : 'rgba(92, 76, 60, 0.45)';
    ctx.lineWidth = isSelected ? 1.5 : 1.1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(leafT, t / 2);
    ctx.lineTo(len - leafT, t / 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Single architectural sliding door leaf (slightly ajar to show track & transparent floor)
    const innerW = Math.max(24, len - leafT * 2);
    const leafW = innerW * 0.76;
    const leafX = d.ccw ? len - leafT - leafW : leafT;
    const leafY = t / 2 - leafT / 2;

    if (effShadow) setShadow(ctx, 4, 1, 2, 0.22);
    ctx.fillStyle = leafFill;
    roundRect(ctx, leafX, leafY, leafW, leafT, 1.5);
    ctx.fill();
    noShadow(ctx);
    ctx.strokeStyle = leafStroke;
    ctx.lineWidth = isSelected ? 1.5 : 1.1;
    ctx.stroke();

    // Subtle directional sliding arrow alongside the door
    ctx.strokeStyle = isSelected ? '#1E82A0' : isBw ? '#333333' : 'rgba(72, 60, 48, 0.65)';
    ctx.lineWidth = 1.25;
    const ay = t + 7;
    const a1 = len * 0.24;
    const a2 = len * 0.76;
    const tip = d.ccw ? a1 : a2;
    const dir = d.ccw ? 1 : -1;
    ctx.beginPath();
    ctx.moveTo(a1, ay);
    ctx.lineTo(a2, ay);
    ctx.moveTo(tip + dir * 6.5, ay - 3.2);
    ctx.lineTo(tip, ay);
    ctx.lineTo(tip + dir * 6.5, ay + 3.2);
    ctx.stroke();

    ctx.restore();
    return;
  }

  // --- 2. DOUBLE SWING DOOR (對開雙開門) ---
  if (doorType === 'double_swing') {
    const isH = d.jambAxis === 'x';
    const j1 = Math.min(d.jamb1, d.jamb2);
    const j2 = Math.max(d.jamb1, d.jamb2);
    const halfW = Math.max(20, (j2 - j1 - leafT) / 2);
    const swingOut = d.endDeg === 270 || d.endDeg === 180;

    // Jambs (exact same width as leafT = 5)
    ctx.fillStyle = jambCol;
    if (isH) {
      ctx.fillRect(j1, d.jambPos, leafT, d.wallT);
      ctx.fillRect(j2 - leafT, d.jambPos, leafT, d.wallT);
    } else {
      ctx.fillRect(d.jambPos, j1, d.wallT, leafT);
      ctx.fillRect(d.jambPos, j2 - leafT, d.wallT, leafT);
    }

    const drawLeaf = (hx: number, hy: number, sDeg: number, eDeg: number, ccw: boolean) => {
      const r1 = (sDeg * Math.PI) / 180;
      const r2 = (eDeg * Math.PI) / 180;
      ctx.strokeStyle = arcStroke;
      ctx.lineWidth = isSelected ? 2 : 1.2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(hx, hy, halfW, r1, r2, ccw);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.save();
      ctx.translate(hx, hy);
      ctx.rotate(r2);
      if (effShadow) setShadow(ctx, 4, 1, 2, 0.22);
      ctx.fillStyle = leafFill;
      roundRect(ctx, 0, -leafT / 2, halfW, leafT, 1.5);
      ctx.fill();
      noShadow(ctx);
      ctx.strokeStyle = leafStroke;
      ctx.lineWidth = isSelected ? 1.5 : 1.1;
      ctx.stroke();
      ctx.restore();
    };

    // Align each leaf hinge strictly to the exact center of its jamb (j1 + leafT/2, j2 - leafT/2)
    if (isH) {
      const hy = swingOut ? d.jambPos : d.jambPos + d.wallT;
      drawLeaf(j1 + leafT / 2, hy, 0, swingOut ? 270 : 90, swingOut);
      drawLeaf(j2 - leafT / 2, hy, 180, swingOut ? 270 : 90, !swingOut);
    } else {
      const hx = swingOut ? d.jambPos : d.jambPos + d.wallT;
      drawLeaf(hx, j1 + leafT / 2, 90, swingOut ? 180 : 0, !swingOut);
      drawLeaf(hx, j2 - leafT / 2, 270, swingOut ? 180 : 0, swingOut);
    }
    ctx.restore();
    return;
  }

  // --- 3. STANDARD SINGLE SWING DOOR (單開門) ---
  const isH = d.jambAxis === 'x';
  const j1 = Math.min(d.jamb1, d.jamb2);
  const j2 = Math.max(d.jamb1, d.jamb2);
  ctx.fillStyle = jambCol;
  if (isH) {
    ctx.fillRect(j1, d.jambPos, leafT, d.wallT);
    ctx.fillRect(j2 - leafT, d.jambPos, leafT, d.wallT);
  } else {
    ctx.fillRect(d.jambPos, j1, d.wallT, leafT);
    ctx.fillRect(d.jambPos, j2 - leafT, d.wallT, leafT);
  }

  // Align hinge strictly to the centerline of the hinge-side jamb so leaf & jamb are 100% flush!
  const hingeAtJ1 = isH
    ? Math.abs(d.hx - j1) <= Math.abs(d.hx - j2)
    : Math.abs(d.hy - j1) <= Math.abs(d.hy - j2);
  const renderHx = isH ? (hingeAtJ1 ? j1 + leafT / 2 : j2 - leafT / 2) : d.hx;
  const renderHy = isH ? d.hy : hingeAtJ1 ? j1 + leafT / 2 : j2 - leafT / 2;
  const leafLen = Math.max(16, j2 - j1 - leafT);

  const rad1 = (d.startDeg * Math.PI) / 180;
  const rad2 = (d.endDeg * Math.PI) / 180;
  ctx.strokeStyle = arcStroke;
  ctx.lineWidth = isSelected ? 2 : 1.25;
  ctx.setLineDash([5, 4]);
  ctx.beginPath();
  ctx.arc(renderHx, renderHy, leafLen, rad1, rad2, !!d.ccw);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.save();
  ctx.translate(renderHx, renderHy);
  ctx.rotate(rad2);
  if (effShadow) setShadow(ctx, 4, 1, 2, 0.22);
  ctx.fillStyle = leafFill;
  roundRect(ctx, 0, -leafT / 2, leafLen, leafT, 1.5);
  ctx.fill();
  noShadow(ctx);
  ctx.strokeStyle = leafStroke;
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
    kind: 'wall' | 'window' | 'door';
  } | null;
  measurePts: Point[];
  calibratePts: Point[];
  warnings: ClearanceWarning[];
  showClearance: boolean;
  /** 準備放置的圖塊預覽（跟隨滑鼠顯示 1:1 半透明輪廓，點擊畫布才正式創建） */
  pendingPlacement?: FurnitureItem | null;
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
    pendingPlacement,
  } = p;

  ctx.fillStyle =
    style === 'modern_luxe' || style === 'cad_bw'
      ? '#FFFFFF'
      : style === 'studio3d'
        ? '#F3EFE7'
        : '#FAF6EE';
  ctx.fillRect(0, 0, canvasW, canvasH);

  // Subtle architectural dot grid (omitted on modern_luxe & cad_bw pure gallery/CAD paper)
  if (style !== 'modern_luxe' && style !== 'cad_bw') {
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
        style === 'cad_bw'
          ? '#FFFFFF'
          : style === 'modern_luxe'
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
    if (showShadows && style !== 'cad_bw') {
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

    drawUnitFixedKitchenBath(
      style === 'cad_bw' ? createCadBwContextProxy(ctx) : ctx,
      unit.id,
      style
    );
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
        item.type === 'dining_set_round' ||
        item.type === 'dining_set_rect' ||
        item.type === 'bath_shower_swing'
          ? 76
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
      if (showShadows && style !== 'cad_bw') {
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
  unit.shafts.forEach((s) => drawPipeShaft(ctx, s, style));
  if (unit.slidingDoor)
    drawSlidingDoor(
      style === 'cad_bw' ? createCadBwContextProxy(ctx) : ctx,
      unit.slidingDoor
    );
  unit.windows.forEach((win) => {
    drawCNSWindow(ctx, win, style);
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
    ctx.strokeStyle = style === 'cad_bw' ? '#FFFFFF' : 'rgba(250, 248, 244, 0.88)';
    lines.forEach((line, idx) => {
      const ly = ta.y - totalH / 2 + lineH * (idx + 0.5);
      ctx.strokeText(line, ta.x, ly);
      ctx.fillStyle = style === 'cad_bw' ? '#1A1A1A' : ta.color;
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

  // Pending catalog item 1:1 ghost preview following mouse cursor
  if (pendingPlacement) {
    ctx.save();
    ctx.translate(pendingPlacement.x, pendingPlacement.y);
    ctx.rotate((pendingPlacement.rotation * Math.PI) / 180);
    ctx.globalAlpha = 0.56;
    try {
      drawFurnitureLocal(ctx, pendingPlacement, style, false);
    } catch {
      // guard
    }
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = '#246D8A';
    ctx.lineWidth = 1.8;
    ctx.setLineDash([5, 4]);
    roundRect(
      ctx,
      -pendingPlacement.width / 2 - 4,
      -pendingPlacement.depth / 2 - 4,
      pendingPlacement.width + 8,
      pendingPlacement.depth + 8,
      6
    );
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    drawDimensionBadge(
      ctx,
      pendingPlacement.x,
      pendingPlacement.y - pendingPlacement.depth / 2 - 16,
      `點擊放置：${pendingPlacement.label} (${pendingPlacement.width}×${pendingPlacement.depth})`,
      '#246D8A'
    );
  }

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
        : draftWall.kind === 'door'
          ? 'rgba(201, 170, 133, 0.55)'
          : 'rgba(75, 138, 168, 0.45)';
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeStyle = draftWall.kind === 'door' ? '#246D8A' : '#1E82A0';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.setLineDash([]);
    if (len >= 5) {
      drawDimensionBadge(
        ctx,
        rx + rw / 2,
        ry - 14,
        `${draftWall.kind === 'wall' ? '實牆' : draftWall.kind === 'door' ? '門扇' : '窗戶'} ${len} cm`,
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
        const pts = getPatchPoints(patch);
        g.save();
        g.beginPath();
        g.moveTo(pts[0].x - unit.interior.x, pts[0].y - unit.interior.y);
        for (let i = 1; i < pts.length; i++) {
          g.lineTo(pts[i].x - unit.interior.x, pts[i].y - unit.interior.y);
        }
        g.closePath();
        g.fillStyle = g.createPattern(tex, 'repeat')!;
        g.fill();
        g.restore();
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

  // --- LOW-POLY 2.5D GEOMETRY PRIMITIVES (Supports ANY rotation & all 4 isoQuarter views!) ---
  const shadeHex = (hex: string, factor: number): string => {
    const clean = hex.replace('#', '');
    if (clean.length !== 6) return hex;
    const r = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) * factor)));
    const g = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) * factor)));
    const b = Math.max(0, Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) * factor)));
    return `rgb(${r},${g},${b})`;
  };

  const toWorldLocal = (
    cx0: number,
    cy0: number,
    rotRad: number,
    lx: number,
    ly: number,
    flipX = false,
    flipY = false
  ): [number, number] => {
    const fx = flipX ? -lx : lx;
    const fy = flipY ? -ly : ly;
    const c = Math.cos(rotRad);
    const sn = Math.sin(rotRad);
    return [cx0 + fx * c - fy * sn, cy0 + fx * sn + fy * c];
  };

  /** Draw a rotated 3D Low-Poly box in local furniture coordinates [lx..lx+bw, ly..ly+bd, z0..z1] */
  const drawLocalIsoBox = (
    cx0: number,
    cy0: number,
    rotRad: number,
    lx: number,
    ly: number,
    bw: number,
    bd: number,
    z0: number,
    z1: number,
    topCol: string,
    leftCol: string,
    rightCol: string,
    flipX = false,
    flipY = false
  ) => {
    const cornersLocal: [number, number][] = [
      [lx, ly],
      [lx + bw, ly],
      [lx + bw, ly + bd],
      [lx, ly + bd],
    ];
    const wPts = cornersLocal.map(([px, py]) =>
      toWorldLocal(cx0, cy0, rotRad, px, py, flipX, flipY)
    );
    const bot = wPts.map(([wx, wy]) => iso(wx, wy, z0));
    const top = wPts.map(([wx, wy]) => iso(wx, wy, z1));

    // Draw the 2 front-facing side faces (highest average screen Y)
    const faces = [0, 1, 2, 3].map((i) => {
      const ni = (i + 1) % 4;
      const avgY = (bot[i][1] + bot[ni][1]) / 2;
      const avgX = (bot[i][0] + bot[ni][0]) / 2;
      return { i, ni, avgY, avgX };
    });
    faces.sort((a, b) => b.avgY - a.avgY);
    const frontTwo = faces.slice(0, 2);
    const centerScreenX = (bot[0][0] + bot[1][0] + bot[2][0] + bot[3][0]) / 4;

    frontTwo.forEach((f) => {
      ctx.beginPath();
      ctx.moveTo(bot[f.i][0], bot[f.i][1]);
      ctx.lineTo(bot[f.ni][0], bot[f.ni][1]);
      ctx.lineTo(top[f.ni][0], top[f.ni][1]);
      ctx.lineTo(top[f.i][0], top[f.i][1]);
      ctx.closePath();
      ctx.fillStyle = f.avgX <= centerScreenX ? leftCol : rightCol;
      ctx.fill();
      ctx.strokeStyle = 'rgba(42, 34, 26, 0.24)';
      ctx.lineWidth = 0.75;
      ctx.stroke();
    });

    // Top face
    ctx.beginPath();
    ctx.moveTo(top[0][0], top[0][1]);
    ctx.lineTo(top[1][0], top[1][1]);
    ctx.lineTo(top[2][0], top[2][1]);
    ctx.lineTo(top[3][0], top[3][1]);
    ctx.closePath();
    ctx.fillStyle = topCol;
    ctx.fill();
    ctx.strokeStyle = 'rgba(42, 34, 26, 0.22)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  };

  /** Draw a true faceted Low-Poly elliptical/circular 3D prism (for round/oval tables, lamps, pots, foliage!) */
  const drawLocalIsoCylinder = (
    cx0: number,
    cy0: number,
    rotRad: number,
    offX: number,
    offY: number,
    rxBot: number,
    ryBot: number,
    rxTop: number,
    ryTop: number,
    z0: number,
    z1: number,
    topCol: string,
    baseSideCol: string,
    segs = 14
  ) => {
    const botPts: [number, number][] = [];
    const topPts: [number, number][] = [];
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const [wbx, wby] = toWorldLocal(cx0, cy0, rotRad, offX + Math.cos(a) * rxBot, offY + Math.sin(a) * ryBot);
      const [wtx, wty] = toWorldLocal(cx0, cy0, rotRad, offX + Math.cos(a) * rxTop, offY + Math.sin(a) * ryTop);
      botPts.push(iso(wbx, wby, z0));
      topPts.push(iso(wtx, wty, z1));
    }

    const centerScreenX = botPts.reduce((acc, p) => acc + p[0], 0) / segs;
    const centerScreenY = botPts.reduce((acc, p) => acc + p[1], 0) / segs;

    // Sort side facets back-to-front and render front-facing low-poly facets with directional shading
    const facets = [];
    for (let i = 0; i < segs; i++) {
      const ni = (i + 1) % segs;
      const midY = (botPts[i][1] + botPts[ni][1]) / 2;
      const midX = (botPts[i][0] + botPts[ni][0]) / 2;
      facets.push({ i, ni, midX, midY });
    }
    facets.sort((a, b) => a.midY - b.midY);

    for (const f of facets) {
      if (f.midY < centerScreenY - 1.5) continue; // back face culled
      const lightFactor = f.midX <= centerScreenX ? 0.94 : 0.78;
      ctx.beginPath();
      ctx.moveTo(botPts[f.i][0], botPts[f.i][1]);
      ctx.lineTo(botPts[f.ni][0], botPts[f.ni][1]);
      ctx.lineTo(topPts[f.ni][0], topPts[f.ni][1]);
      ctx.lineTo(topPts[f.i][0], topPts[f.i][1]);
      ctx.closePath();
      ctx.fillStyle = shadeHex(baseSideCol, lightFactor);
      ctx.fill();
      ctx.strokeStyle = 'rgba(42, 34, 26, 0.16)';
      ctx.lineWidth = 0.65;
      ctx.stroke();
    }

    // Top polygonal cap
    ctx.beginPath();
    ctx.moveTo(topPts[0][0], topPts[0][1]);
    for (let i = 1; i < segs; i++) ctx.lineTo(topPts[i][0], topPts[i][1]);
    ctx.closePath();
    ctx.fillStyle = topCol;
    ctx.fill();
    ctx.strokeStyle = 'rgba(42, 34, 26, 0.24)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  };

  /** Soft elliptical contact shadow projected on floor Z=0 */
  const drawIsoGroundShadow = (
    cx0: number,
    cy0: number,
    rotRad: number,
    rx: number,
    ry: number
  ) => {
    const segs = 12;
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const [wx, wy] = toWorldLocal(cx0, cy0, rotRad, Math.cos(a) * rx, Math.sin(a) * ry);
      const [sx, sy] = iso(wx + 4, wy + 5, 0.5);
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(34, 26, 18, 0.16)';
    ctx.fill();
    ctx.restore();
  };

  /** Draw a 3D Low-Poly Chair at local (ox, oy) rotated by chairAngleRad */
  const drawLowPolyChair = (
    cx0: number,
    cy0: number,
    rotRad: number,
    ox: number,
    oy: number,
    chairAng: number,
    seatCol: string,
    backCol: string
  ) => {
    const [wx, wy] = toWorldLocal(cx0, cy0, rotRad, ox, oy);
    const totalRot = rotRad + chairAng;
    const legCol = '#6E553C';
    // 4 slim legs
    [
      [-12, -10],
      [9, -10],
      [-12, 7],
      [9, 7],
    ].forEach(([lx, ly]) => {
      drawLocalIsoBox(wx, wy, totalRot, lx, ly, 3.2, 3.2, 0, 14, legCol, '#5A4430', '#483524');
    });
    // Seat cushion
    drawLocalIsoBox(wx, wy, totalRot, -15, -13, 30, 26, 14, 18.5, seatCol, shadeHex(seatCol, 0.86), shadeHex(seatCol, 0.74));
    // Upright backrest
    drawLocalIsoBox(wx, wy, totalRot, -15, -13, 30, 5.5, 18.5, 35, backCol, shadeHex(backCol, 0.85), shadeHex(backCol, 0.72));
  };

  /** Shape-Matched Low-Poly 2.5D Furniture Renderer! */
  const drawLowPolyFurniture = (f: FurnitureItem) => {
    const rotRad = (f.rotation * Math.PI) / 180;
    const w = Math.max(10, f.width);
    const d = Math.max(10, f.depth);
    const h = Math.max(8, f.height3d || 24);
    const col = f.color;
    const sh = f.shadeColor;
    const sideL = shadeHex(sh, 0.92);
    const sideR = shadeHex(sh, 0.76);
    const fx = !!f.flipX;
    const fy = !!f.flipY;

    drawIsoGroundShadow(f.x, f.y, rotRad, w * 0.52, d * 0.52);

    switch (f.type) {
      case 'sofa_l': {
        const defaultChaiseW = Math.round(Math.min(125, Math.max(72, w * 0.38)));
        const chaiseW = Math.max(55, Math.min(w - 36, f.chaiseWidth ?? defaultChaiseW));
        // True L-shaped Low-Poly 3D Sofa: seat base + adjustable L-chaise + raised backrest + armrests + throw pillows
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -d / 2, w, d * 0.54, 3, 18, col, sideL, sideR, fx, fy);
        drawLocalIsoBox(f.x, f.y, rotRad, w / 2 - chaiseW, -d / 2, chaiseW, d, 3, 18, col, sideL, sideR, fx, fy);
        // Raised backrest along rear
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -d / 2, w, 16, 18, 34, sh, shadeHex(sh, 0.88), shadeHex(sh, 0.72), fx, fy);
        // Raised left & right armrests
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -d / 2, 14, d * 0.54, 16, 26, sh, shadeHex(sh, 0.88), shadeHex(sh, 0.72), fx, fy);
        drawLocalIsoBox(f.x, f.y, rotRad, w / 2 - 14, -d / 2, 14, d, 16, 26, sh, shadeHex(sh, 0.88), shadeHex(sh, 0.72), fx, fy);
        // 2 accent throw pillows
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2 + 20, -d / 2 + 16, 20, 12, 18, 25, '#C2956E', '#A47A56', '#8A6343', fx, fy);
        drawLocalIsoBox(f.x, f.y, rotRad, w * 0.16, -d / 2 + 16, 20, 12, 18, 25, '#7E9682', '#657D69', '#526856', fx, fy);
        return;
      }

      case 'sofa_i': {
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -d / 2, w, d, 3, 18, col, sideL, sideR, fx, fy);
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -d / 2, w, 16, 18, 34, sh, shadeHex(sh, 0.88), shadeHex(sh, 0.72), fx, fy);
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -d / 2, 14, d, 16, 26, sh, shadeHex(sh, 0.88), shadeHex(sh, 0.72), fx, fy);
        drawLocalIsoBox(f.x, f.y, rotRad, w / 2 - 14, -d / 2, 14, d, 16, 26, sh, shadeHex(sh, 0.88), shadeHex(sh, 0.72), fx, fy);
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2 + 20, -d / 2 + 16, 18, 12, 18, 25, '#C2956E', '#A47A56', '#8A6343', fx, fy);
        drawLocalIsoBox(f.x, f.y, rotRad, w / 2 - 38, -d / 2 + 16, 18, 12, 18, 25, '#7E9682', '#657D69', '#526856', fx, fy);
        return;
      }

      case 'bed_double':
      case 'bed_single': {
        const single = f.type === 'bed_single';
        // Wooden bed frame base
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -d / 2, w, d, 0, 11, '#CBBAA4', '#AE9B84', '#94826C', fx, fy);
        // Mattress + crisp white sheet
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2 + 3, -d / 2 + 11, w - 6, d - 14, 11, 20, '#F7F4EE', '#E2DDD4', '#CEC8BE', fx, fy);
        // Lower colored comforter
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2 + 2, -d / 2 + d * 0.36, w - 4, d * 0.62, 19.5, 22.5, col, sideL, sideR, fx, fy);
        // Upper folded white duvet
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2 + 1.5, -d / 2 + d * 0.28, w - 3, d * 0.44, 22, 24.5, '#FBF9F5', '#E8E4DC', '#D8D3C9', fx, fy);
        // Tall upholstered architectural headboard
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -d / 2, w, 11, 0, 44, '#8C7A68', '#726150', '#5C4D3F', fx, fy);
        // Plump 3D pillows
        const pCnt = single ? 1 : 2;
        const pw = (w - 24 - (pCnt - 1) * 10) / pCnt;
        for (let i = 0; i < pCnt; i++) {
          const px = -w / 2 + 12 + i * (pw + 10);
          drawLocalIsoBox(f.x, f.y, rotRad, px, -d / 2 + 13, pw, 22, 20, 27, '#FFFFFF', '#E6E2DA', '#D4CFC5', fx, fy);
        }
        return;
      }

      case 'coffee_table_stone_round':
      case 'coffee_table_oval': {
        const rx = w / 2;
        const ry = d / 2;
        // Central cylindrical/oval pedestal
        drawLocalIsoCylinder(f.x, f.y, rotRad, 0, 0, rx * 0.44, ry * 0.44, rx * 0.36, ry * 0.36, 0, 15, sh, sh, 12);
        // Extruded round/oval tabletop slab
        drawLocalIsoCylinder(f.x, f.y, rotRad, 0, 0, rx, ry, rx, ry, 15, 20, col, sh, 16);
        return;
      }

      case 'coffee_table':
      case 'coffee_table_stone_rect':
      case 'desk': {
        const legH = Math.max(12, h - 5);
        const legCol = '#6E553C';
        [
          [-w / 2 + 6, -d / 2 + 6],
          [w / 2 - 11, -d / 2 + 6],
          [-w / 2 + 6, d / 2 - 11],
          [w / 2 - 11, d / 2 - 11],
        ].forEach(([lx, ly]) => {
          drawLocalIsoBox(f.x, f.y, rotRad, lx, ly, 5, 5, 0, legH, legCol, '#5A4430', '#483524', fx, fy);
        });
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -d / 2, w, d, legH, legH + 5, col, sideL, sideR, fx, fy);
        return;
      }

      case 'dining_set_round': {
        const r = Math.min(w, d) / 2;
        const limits = getDiningChairLimits('dining_set_round', w, d);
        const count = Math.max(0, Math.min(limits.maxCount, f.chairCount ?? limits.autoCount));
        const seatCol = f.chairSeatColor || '#DDD3C4';
        const backCol = f.chairColorMode === 'dual' ? f.chairBackColor || '#8E6D4B' : seatCol;

        // Draw back chairs, then pedestal + circular tabletop, then front chairs
        const chairList = Array.from({ length: count }, (_, idx) => {
          const ang = (idx / Math.max(1, count)) * Math.PI * 2 - Math.PI / 2;
          const ox = Math.cos(ang) * (r + 14);
          const oy = Math.sin(ang) * (r + 14);
          const [wx, wy] = toWorldLocal(f.x, f.y, rotRad, ox, oy);
          return { ox, oy, chairAng: ang + Math.PI / 2, depthY: iso(wx, wy, 0)[1] };
        });
        const tableDepthY = iso(f.x, f.y, 0)[1];
        chairList
          .filter((c) => c.depthY < tableDepthY)
          .sort((a, b) => a.depthY - b.depthY)
          .forEach((c) => drawLowPolyChair(f.x, f.y, rotRad, c.ox, c.oy, c.chairAng, seatCol, backCol));

        drawLocalIsoCylinder(f.x, f.y, rotRad, 0, 0, r * 0.28, r * 0.28, r * 0.22, r * 0.22, 0, 24, '#7A5B3E', '#624830', 12);
        drawLocalIsoCylinder(f.x, f.y, rotRad, 0, 0, r, r, r, r, 24, 29, col, sh, 16);

        chairList
          .filter((c) => c.depthY >= tableDepthY)
          .sort((a, b) => a.depthY - b.depthY)
          .forEach((c) => drawLowPolyChair(f.x, f.y, rotRad, c.ox, c.oy, c.chairAng, seatCol, backCol));
        return;
      }

      case 'dining_set_rect': {
        const limits = getDiningChairLimits('dining_set_rect', w, d);
        const total = Math.max(0, Math.min(limits.maxCount, f.chairCount ?? limits.autoCount));
        const seatCol = f.chairSeatColor || '#DDD3C4';
        const backCol = f.chairColorMode === 'dual' ? f.chairBackColor || '#8E6D4B' : seatCol;

        const chairs: { ox: number; oy: number; chairAng: number; depthY: number }[] = [];
        const addChair = (ox: number, oy: number, chairAng: number) => {
          const [wx, wy] = toWorldLocal(f.x, f.y, rotRad, ox, oy);
          chairs.push({ ox, oy, chairAng, depthY: iso(wx, wy, 0)[1] });
        };

        const endCap = d >= 76 && total >= 4 ? Math.min(2, total % 2 === 1 ? 1 : total > limits.maxPerLongSide * 2 ? 2 : 0) : 0;
        const sideTotal = total - endCap;
        const topCnt = Math.ceil(sideTotal / 2);
        const botCnt = Math.floor(sideTotal / 2);

        for (let i = 0; i < topCnt; i++) {
          const ox = -w / 2 + (w / (topCnt + 1)) * (i + 1);
          addChair(ox, -d / 2 - 14, 0);
        }
        for (let i = 0; i < botCnt; i++) {
          const ox = -w / 2 + (w / (botCnt + 1)) * (i + 1);
          addChair(ox, d / 2 + 14, Math.PI);
        }
        if (endCap >= 1) addChair(-w / 2 - 14, 0, -Math.PI / 2);
        if (endCap >= 2) addChair(w / 2 + 14, 0, Math.PI / 2);

        const tableDepthY = iso(f.x, f.y, 0)[1];
        chairs
          .filter((c) => c.depthY < tableDepthY)
          .sort((a, b) => a.depthY - b.depthY)
          .forEach((c) => drawLowPolyChair(f.x, f.y, rotRad, c.ox, c.oy, c.chairAng, seatCol, backCol));

        // 4 slim legs + elevated rectangular tabletop
        [
          [-w / 2 + 7, -d / 2 + 7],
          [w / 2 - 12, -d / 2 + 7],
          [-w / 2 + 7, d / 2 - 12],
          [w / 2 - 12, d / 2 - 12],
        ].forEach(([lx, ly]) => {
          drawLocalIsoBox(f.x, f.y, rotRad, lx, ly, 5, 5, 0, 24, '#6E553C', '#5A4430', '#483524');
        });
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -d / 2, w, d, 24, 29, col, sideL, sideR);

        chairs
          .filter((c) => c.depthY >= tableDepthY)
          .sort((a, b) => a.depthY - b.depthY)
          .forEach((c) => drawLowPolyChair(f.x, f.y, rotRad, c.ox, c.oy, c.chairAng, seatCol, backCol));
        return;
      }

      case 'chair': {
        const backCol = f.chairColorMode === 'dual' ? f.chairBackColor || '#8E6D4B' : col;
        drawLowPolyChair(f.x, f.y, rotRad, 0, 0, 0, col, backCol);
        return;
      }

      case 'floor_lamp':
      case 'table_lamp': {
        const isFloor = f.type === 'floor_lamp';
        const r = Math.min(w, d) / 2;
        const baseZ = isFloor ? 0 : 18;
        const postTop = isFloor ? 48 : 28;
        const shadeTop = isFloor ? 68 : 40;
        // Circular base
        drawLocalIsoCylinder(f.x, f.y, rotRad, 0, 0, r * 0.48, r * 0.48, r * 0.44, r * 0.44, baseZ, baseZ + 2.5, '#C99F54', '#9A783A', 12);
        // Slender vertical pole
        drawLocalIsoCylinder(f.x, f.y, rotRad, 0, 0, 2.2, 2.2, 1.8, 1.8, baseZ + 2.5, postTop, '#C99F54', '#8B6D32', 8);
        // Tapered glowing low-poly lampshade
        drawLocalIsoCylinder(f.x, f.y, rotRad, 0, 0, r * 0.88, r * 0.88, r * 0.62, r * 0.62, postTop, shadeTop, '#FFF9E8', col, 14);
        return;
      }

      case 'tv_wall_mount': {
        // Slim elevated wall-mounted flat-screen TV floating at z = 34..68!
        drawLocalIsoBox(f.x, f.y, rotRad, -w * 0.22, -d / 2, w * 0.44, d * 0.45, 44, 58, '#555A60', '#3E4247', '#2D3034', fx, fy);
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -d / 2 + d * 0.35, w, Math.max(4, d * 0.65), 34, 70, col, '#1F2328', '#121518', fx, fy);
        return;
      }

      case 'plant_fiddle':
      case 'plant_monstera':
      case 'plant_olive':
      case 'plant_palm':
      case 'plant_cactus': {
        const r = Math.min(w, d) / 2;
        // Tapered terracotta / ceramic pot
        drawLocalIsoCylinder(f.x, f.y, rotRad, 0, 0, r * 0.42, r * 0.42, r * 0.56, r * 0.56, 0, 18, '#B89B7D', '#D2B99E', 10);
        // Soil cap
        drawLocalIsoCylinder(f.x, f.y, rotRad, 0, 0, r * 0.48, r * 0.48, r * 0.48, r * 0.48, 17.5, 19, '#6C533D', '#543F2D', 10);
        // Multi-tier Low-Poly faceted green foliage crown!
        if (f.type === 'plant_cactus') {
          drawLocalIsoCylinder(f.x, f.y, rotRad, 0, 0, r * 0.32, r * 0.32, r * 0.28, r * 0.28, 19, 46, '#7DA86B', '#5E8A4D', 8);
        } else {
          drawLocalIsoCylinder(f.x, f.y, rotRad, 0, 0, 3, 3, 2.5, 2.5, 19, 28, '#6D523A', '#563F2B', 6);
          drawLocalIsoCylinder(f.x, f.y, rotRad, -r * 0.15, r * 0.1, r * 0.68, r * 0.62, r * 0.48, r * 0.44, 24, 39, '#6FA05B', '#4F7E3F', 8);
          drawLocalIsoCylinder(f.x, f.y, rotRad, r * 0.16, -r * 0.12, r * 0.58, r * 0.54, r * 0.32, r * 0.3, 35, 50, '#85B66E', '#5F8F4D', 7);
          drawLocalIsoCylinder(f.x, f.y, rotRad, 0, 0, r * 0.36, r * 0.34, r * 0.12, r * 0.12, 46, 56, '#99C780', '#73A25E', 6);
        }
        return;
      }

      case 'car': {
        // True 2-tier Low-Poly Sedan (lower chassis + raised cabin roof)
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -d / 2, w, d, 5, 23, col, sideL, sideR, fx, fy);
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2 + 12, -d / 2 + d * 0.22, w - 24, d * 0.48, 23, 40, shadeHex(col, 1.06), '#495866', '#333F4A', fx, fy);
        return;
      }

      case 'wardrobe_l':
      case 'cabinet_l': {
        const armD = Math.min(w * 0.38, d * 0.38, 60);
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -d / 2, w, armD, 0, h, col, sideL, sideR, fx, fy);
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -d / 2 + armD, armD, d - armD, 0, h, col, sideL, sideR, fx, fy);
        return;
      }

      case 'bath_vanity':
      case 'bath_vanity_double': {
        // Floating vanity cabinet + crisp white countertop + recessed basin
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -d / 2, w, d, 10, 32, '#CFC5B7', '#B2A695', '#968A79', fx, fy);
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2 - 1, -d / 2 - 1, w + 2, d + 2, 32, 36, col, sideL, sideR, fx, fy);
        if (f.type === 'bath_vanity_double') {
          drawLocalIsoBox(f.x, f.y, rotRad, -w * 0.38, -d * 0.28, w * 0.28, d * 0.56, 36, 37.5, '#E4EAEE', '#C7D0D6', '#AEB8BF', fx, fy);
          drawLocalIsoBox(f.x, f.y, rotRad, w * 0.1, -d * 0.28, w * 0.28, d * 0.56, 36, 37.5, '#E4EAEE', '#C7D0D6', '#AEB8BF', fx, fy);
        } else {
          drawLocalIsoBox(f.x, f.y, rotRad, -w * 0.3, -d * 0.28, w * 0.6, d * 0.56, 36, 37.5, '#E4EAEE', '#C7D0D6', '#AEB8BF', fx, fy);
        }
        return;
      }

      case 'bath_toilet': {
        // Back ceramic tank + oval seat bowl
        const tankH = Math.min(20, d * 0.3);
        drawLocalIsoBox(f.x, f.y, rotRad, -w * 0.46, -d / 2, w * 0.92, tankH, 0, 34, col, sideL, sideR, fx, fy);
        drawLocalIsoCylinder(f.x, f.y, rotRad, 0, tankH * 0.45, w * 0.44, (d - tankH) * 0.52, w * 0.46, (d - tankH) * 0.54, 0, 19, '#FFFFFF', '#DCE1E5', 14);
        return;
      }

      case 'bath_urinal': {
        drawLocalIsoCylinder(f.x, f.y, rotRad, 0, 0, w * 0.44, d * 0.45, w * 0.46, d * 0.45, 16, 46, '#FFFFFF', '#D7DDE2', 12);
        return;
      }

      case 'bath_shower_head': {
        drawLocalIsoCylinder(f.x, f.y, rotRad, 0, -d * 0.25, 2.2, 2.2, 2.2, 2.2, 16, 68, '#B8C2CA', '#7F8B94', 8);
        drawLocalIsoCylinder(f.x, f.y, rotRad, 0, d * 0.12, w * 0.34, d * 0.34, w * 0.34, d * 0.34, 66, 68.5, '#E8EEF2', '#95A1AB', 12);
        return;
      }

      case 'bath_shower_swing':
      case 'bath_shower_sliding':
      case 'bath_glass_screen': {
        // Single linear frameless tempered glass partition strip in 2.5D
        ctx.save();
        ctx.globalAlpha = 0.48;
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -2, w, 4, 0, 76, '#D4EEF8', '#9CCCE0', '#7AB4CC', fx, fy);
        ctx.restore();
        // Slim vertical chrome/dark edge mullions
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -2.5, 3, 5, 0, 76, '#4B555E', '#363E45', '#252B30', fx, fy);
        if (f.type !== 'bath_glass_screen') {
          drawLocalIsoBox(f.x, f.y, rotRad, w / 2 - 3, -2.5, 3, 5, 0, 76, '#4B555E', '#363E45', '#252B30', fx, fy);
          drawLocalIsoBox(f.x, f.y, rotRad, -1.5, -2.5, 3, 5, 0, 76, '#4B555E', '#363E45', '#252B30', fx, fy);
        }
        return;
      }

      case 'bath_tub_rect': {
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2, -d / 2, w, d, 0, 24, col, sideL, sideR, fx, fy);
        drawLocalIsoBox(f.x, f.y, rotRad, -w / 2 + 8, -d / 2 + 8, Math.max(10, w - 16), Math.max(10, d - 16), 24, 24.8, '#DDE7EE', '#C4D3DC', '#AEC0CB', fx, fy);
        return;
      }

      case 'bath_tub_oval': {
        drawLocalIsoCylinder(f.x, f.y, rotRad, 0, 0, w * 0.44, d * 0.44, w * 0.49, d * 0.49, 0, 26, '#FFFFFF', '#D5DCE2', 18);
        drawLocalIsoCylinder(f.x, f.y, rotRad, 0, 0, w * 0.41, d * 0.41, w * 0.41, d * 0.41, 25.6, 26.2, '#DDE7EE', '#C4D3DC', 18);
        return;
      }

      default: {
        // Cabinets, kitchen counters/islands, TV console, fridge, washer, nightstand:
        // Crisp 3D prism with full 2D architectural top detail projection!
        const isRot90 = Math.abs(Math.sin(rotRad)) > 0.7;
        const bw = isRot90 ? d : w;
        const bd = isRot90 ? w : d;
        drawBox(
          f.x - bw / 2,
          f.y - bd / 2,
          bw,
          bd,
          h,
          col,
          sideL,
          sideR,
          (g, boxW, boxD) => {
            g.save();
            g.translate(boxW / 2, boxD / 2);
            g.rotate(rotRad);
            try {
              drawFurnitureLocal(g, f, 'studio3d', false);
            } catch {
              // ignore
            }
            g.restore();
          }
        );
      }
    }
  };

  type IsoRenderItem = {
    depth: number;
    draw: () => void;
  };

  const renderQueue: IsoRenderItem[] = [
    ...unit.walls.map((w) => ({
      depth: iso(w.x + w.w / 2, w.y + w.h / 2, 0)[1],
      draw: () =>
        drawBox(w.x, w.y, w.w, w.h, w.h3d, '#F5F1E9', '#DCD4C7', '#C7BDB0'),
    })),
    ...unit.windows.map((win) => {
      const wx = win.horiz ? win.x1 : win.x1;
      const wy = win.horiz ? win.y1 : win.y1;
      const ww = win.horiz ? Math.max(10, win.x2 - win.x1) : win.t;
      const wd = win.horiz ? win.t : Math.max(10, win.y2 - win.y1);
      return {
        depth: iso(wx + ww / 2, wy + wd / 2, 0)[1] + 0.5,
        draw: () =>
          drawBox(
            wx,
            wy,
            ww,
            wd,
            56,
            'rgba(182, 222, 238, 0.78)',
            'rgba(142, 194, 214, 0.72)',
            'rgba(116, 170, 192, 0.72)'
          ),
      };
    }),
    ...unit.columns.map((c) => ({
      depth: iso(c.x + c.w / 2, c.y + c.h / 2, 0)[1],
      draw: () =>
        drawBox(c.x, c.y, c.w, c.h, 74, '#5E564E', '#4C453E', '#3E3832'),
    })),
    ...furniture
      .filter((f) => f.zLayer !== 'rug')
      .map((f) => ({
        depth: iso(f.x, f.y, 0)[1],
        draw: () => drawLowPolyFurniture(f),
      })),
  ];

  renderQueue.sort((a, b) => a.depth - b.depth).forEach((item) => item.draw());
}
