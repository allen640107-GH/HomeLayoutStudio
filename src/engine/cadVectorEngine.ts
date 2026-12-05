import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import type {
  ArchDoor,
  ArchWall,
  CadVectorSegment,
  CadVectorUnderlay,
  Point,
  TextAnnotation,
} from '../types/plan';

if (typeof window !== 'undefined' && pdfjsLib.GlobalWorkerOptions) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

export type DxfUnitChoice = 'auto' | 'mm' | 'cm' | 'm';

export interface RawArc {
  cx: number;
  cy: number;
  r: number;
  startDeg: number; // screen-space degrees (CW from +X)
  endDeg: number;
  ccw?: boolean;
  layer?: string;
}

export interface RawText {
  text: string;
  x: number;
  y: number;
  height?: number;
  layer?: string;
}

export interface RawVectorData {
  segments: CadVectorSegment[];
  arcs: RawArc[];
  texts: RawText[];
  layers: string[];
  detectedUnit?: 'mm' | 'cm' | 'm';
}

export interface ConvertedVectorPlan {
  W: number;
  H: number;
  interior: { x: number; y: number; w: number; h: number };
  walls: ArchWall[];
  doors: ArchDoor[];
  texts: TextAnnotation[];
  underlay: CadVectorUnderlay;
  stats: {
    segmentCount: number;
    wallCount: number;
    doorCount: number;
    textCount: number;
    snapCount: number;
  };
}

function cleanMText(raw: string): string {
  return raw
    .replace(/\\P/gi, '\n')
    .replace(/\{\\[^;]*;([^}]*)\}/g, '$1')
    .replace(/\\[A-Za-z][^;]*;/g, '')
    .replace(/[{}]/g, '')
    .trim();
}

function normalizeAngle360(deg: number): number {
  const m = deg % 360;
  return m < 0 ? m + 360 : m;
}

/**
 * 純前端 AutoCAD DXF 解析器（支援 LINE, LWPOLYLINE, POLYLINE/VERTEX, ARC, TEXT, MTEXT 與 $INSUNITS）
 */
export function parseDxfText(
  rawText: string,
  unitChoice: DxfUnitChoice = 'auto'
): RawVectorData {
  const lines = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const pairs: { code: number; val: string }[] = [];
  for (let i = 0; i + 1 < lines.length; i += 2) {
    const code = Number.parseInt(lines[i].trim(), 10);
    if (Number.isNaN(code)) continue;
    pairs.push({ code, val: lines[i + 1].trim() });
  }

  // 1. Detect $INSUNITS in HEADER
  let insUnits = 4; // Default mm (Taiwan / Asia architectural CAD standard)
  for (let i = 0; i < pairs.length - 1; i++) {
    if (pairs[i].code === 9 && pairs[i].val === '$INSUNITS') {
      if (pairs[i + 1].code === 70) {
        insUnits = Number.parseInt(pairs[i + 1].val, 10) || 4;
      }
      break;
    }
  }

  let detectedUnit: 'mm' | 'cm' | 'm' = 'mm';
  if (insUnits === 5) detectedUnit = 'cm';
  else if (insUnits === 6) detectedUnit = 'm';
  else detectedUnit = 'mm';

  const effectiveUnit = unitChoice === 'auto' ? detectedUnit : unitChoice;
  const scaleToCm =
    effectiveUnit === 'mm' ? 0.1 : effectiveUnit === 'm' ? 100 : 1;

  // 2. Locate ENTITIES section
  const rawSegments: CadVectorSegment[] = [];
  const rawArcs: RawArc[] = [];
  const rawTexts: RawText[] = [];
  const layerSet = new Set<string>();

  let inEntities = false;
  let i = 0;
  while (i < pairs.length) {
    const { code, val } = pairs[i];
    if (code === 2 && val === 'ENTITIES') {
      inEntities = true;
      i++;
      continue;
    }
    if (inEntities && code === 0 && val === 'ENDSEC') {
      break;
    }
    if (!inEntities || code !== 0) {
      i++;
      continue;
    }

    const entityType = val;
    i++;
    const props: { code: number; val: string }[] = [];
    while (i < pairs.length && pairs[i].code !== 0) {
      props.push(pairs[i]);
      i++;
    }

    const getNum = (c: number, def = 0) => {
      const f = props.find((p) => p.code === c);
      return f ? Number.parseFloat(f.val) || def : def;
    };
    const getStr = (c: number, def = '') => {
      const f = props.find((p) => p.code === c);
      return f ? f.val : def;
    };

    const layer = getStr(8, '0') || '0';
    layerSet.add(layer);

    if (entityType === 'LINE') {
      const x1 = getNum(10) * scaleToCm;
      const y1 = -getNum(20) * scaleToCm;
      const x2 = getNum(11) * scaleToCm;
      const y2 = -getNum(21) * scaleToCm;
      if (Math.hypot(x2 - x1, y2 - y1) >= 1) {
        rawSegments.push({ x1, y1, x2, y2, layer });
      }
    } else if (entityType === 'LWPOLYLINE') {
      const pts: Point[] = [];
      let curX: number | null = null;
      let closed = (getNum(70, 0) & 1) === 1;
      for (const p of props) {
        if (p.code === 10) {
          curX = Number.parseFloat(p.val) * scaleToCm;
        } else if (p.code === 20 && curX !== null) {
          pts.push({ x: curX, y: -Number.parseFloat(p.val) * scaleToCm });
          curX = null;
        } else if (p.code === 70) {
          closed = (Number.parseInt(p.val, 10) & 1) === 1;
        }
      }
      for (let k = 0; k < pts.length - 1; k++) {
        if (Math.hypot(pts[k + 1].x - pts[k].x, pts[k + 1].y - pts[k].y) >= 1) {
          rawSegments.push({
            x1: pts[k].x,
            y1: pts[k].y,
            x2: pts[k + 1].x,
            y2: pts[k + 1].y,
            layer,
          });
        }
      }
      if (closed && pts.length >= 3) {
        const first = pts[0];
        const last = pts[pts.length - 1];
        if (Math.hypot(first.x - last.x, first.y - last.y) >= 1) {
          rawSegments.push({
            x1: last.x,
            y1: last.y,
            x2: first.x,
            y2: first.y,
            layer,
          });
        }
      }
    } else if (entityType === 'POLYLINE') {
      const closed = (getNum(70, 0) & 1) === 1;
      const pts: Point[] = [];
      while (i < pairs.length) {
        if (pairs[i].code === 0 && pairs[i].val === 'VERTEX') {
          i++;
          let vx = 0;
          let vy = 0;
          while (i < pairs.length && pairs[i].code !== 0) {
            if (pairs[i].code === 10) vx = Number.parseFloat(pairs[i].val) * scaleToCm;
            if (pairs[i].code === 20) vy = -Number.parseFloat(pairs[i].val) * scaleToCm;
            i++;
          }
          pts.push({ x: vx, y: vy });
        } else if (pairs[i].code === 0 && pairs[i].val === 'SEQEND') {
          i++;
          while (i < pairs.length && pairs[i].code !== 0) i++;
          break;
        } else {
          break;
        }
      }
      for (let k = 0; k < pts.length - 1; k++) {
        rawSegments.push({
          x1: pts[k].x,
          y1: pts[k].y,
          x2: pts[k + 1].x,
          y2: pts[k + 1].y,
          layer,
        });
      }
      if (closed && pts.length >= 3) {
        rawSegments.push({
          x1: pts[pts.length - 1].x,
          y1: pts[pts.length - 1].y,
          x2: pts[0].x,
          y2: pts[0].y,
          layer,
        });
      }
    } else if (entityType === 'ARC') {
      const cx = getNum(10) * scaleToCm;
      const cy = -getNum(20) * scaleToCm;
      const r = getNum(40) * scaleToCm;
      // DXF ARC angles are CCW in Y-up. Flipping Y makes them CW in screen-space Y-down!
      const dxfStart = getNum(50);
      const dxfEnd = getNum(51);
      const startDeg = normalizeAngle360(-dxfStart);
      const endDeg = normalizeAngle360(-dxfEnd);
      if (r >= 5) {
        rawArcs.push({ cx, cy, r, startDeg, endDeg, ccw: true, layer });
      }
    } else if (entityType === 'TEXT' || entityType === 'MTEXT') {
      const rawT =
        props
          .filter((p) => p.code === 1 || p.code === 3)
          .map((p) => p.val)
          .join('') || '';
      const cleaned = cleanMText(rawT);
      if (cleaned && cleaned.length <= 40) {
        rawTexts.push({
          text: cleaned,
          x: getNum(10) * scaleToCm,
          y: -getNum(20) * scaleToCm,
          height: getNum(40, 16) * scaleToCm,
          layer,
        });
      }
    }
  }

  return {
    segments: rawSegments,
    arcs: rawArcs,
    texts: rawTexts,
    layers: Array.from(layerSet),
    detectedUnit,
  };
}

/**
 * 向量 PDF 解析器：使用 pdfjs-dist 萃取真實向量路徑與文字；
 * 若偵測為掃描檔（無足夠向量線段），自動渲染高解析 PNG 回傳供點陣墨線去背流程無縫銜接！
 */
export async function parseVectorPdf(
  arrayBuffer: ArrayBuffer,
  scaleRatio = 50
): Promise<
  | { isRasterFallback: false; raw: RawVectorData }
  | { isRasterFallback: true; rasterDataUrl: string }
> {
  const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(arrayBuffer) });
  const pdf = await loadingTask.promise;
  const page = await pdf.getPage(1);
  const viewport = page.getViewport({ scale: 1 });
  const pageH = viewport.height;

  // 1 PDF pt = 2.54 / 72 cm on paper; multiplied by architectural drawing scale (e.g. 1:50 -> * 50)
  const ptToCm = (2.54 / 72) * scaleRatio;

  const opList = await page.getOperatorList();
  const OPS = pdfjsLib.OPS;

  const rawSegments: CadVectorSegment[] = [];
  const rawArcs: RawArc[] = [];

  // 2D affine matrix [a, b, c, d, e, f]
  type Mat = [number, number, number, number, number, number];
  const mulMat = (m1: Mat, m2: Mat): Mat => [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
  const applyMat = (m: Mat, px: number, py: number): Point => {
    const tx = m[0] * px + m[2] * py + m[4];
    const ty = m[1] * px + m[3] * py + m[5];
    return { x: tx * ptToCm, y: (pageH - ty) * ptToCm };
  };

  let ctm: Mat = [1, 0, 0, 1, 0, 0];
  const stack: Mat[] = [];

  const handlePathOps = (ops: number[], args: number[]) => {
    let idx = 0;
    let cur: Point | null = null;
    let subStart: Point | null = null;
    for (const op of ops) {
      if (op === OPS.moveTo) {
        cur = applyMat(ctm, args[idx], args[idx + 1]);
        subStart = cur;
        idx += 2;
      } else if (op === OPS.lineTo) {
        const next = applyMat(ctm, args[idx], args[idx + 1]);
        if (cur && Math.hypot(next.x - cur.x, next.y - cur.y) >= 1) {
          rawSegments.push({ x1: cur.x, y1: cur.y, x2: next.x, y2: next.y, layer: 'PDF' });
        }
        cur = next;
        idx += 2;
      } else if (op === OPS.curveTo) {
        const p1 = applyMat(ctm, args[idx], args[idx + 1]);
        const p2 = applyMat(ctm, args[idx + 2], args[idx + 3]);
        const p3 = applyMat(ctm, args[idx + 4], args[idx + 5]);
        if (cur) {
          // Check if cubic bezier approximates a ~90 deg door arc
          const chord = Math.hypot(p3.x - cur.x, p3.y - cur.y);
          const estR = chord / Math.SQRT2;
          if (estR >= 55 && estR <= 135) {
            const mx = (cur.x + p3.x) / 2;
            const my = (cur.y + p3.y) / 2;
            const bmx = (cur.x + 3 * p1.x + 3 * p2.x + p3.x) / 8;
            const bmy = (cur.y + 3 * p1.y + 3 * p2.y + p3.y) / 8;
            const sagitta = Math.hypot(bmx - mx, bmy - my);
            const expectedSagitta = estR * (1 - Math.SQRT1_2);
            if (Math.abs(sagitta - expectedSagitta) < estR * 0.18) {
              // Infer arc center opposite to sagitta vector
              const vx = mx - bmx;
              const vy = my - bmy;
              const vl = Math.hypot(vx, vy) || 1;
              const cx = mx + (vx / vl) * (estR * Math.SQRT1_2);
              const cy = my + (vy / vl) * (estR * Math.SQRT1_2);
              const startDeg = normalizeAngle360((Math.atan2(cur.y - cy, cur.x - cx) * 180) / Math.PI);
              const endDeg = normalizeAngle360((Math.atan2(p3.y - cy, p3.x - cx) * 180) / Math.PI);
              rawArcs.push({ cx, cy, r: estR, startDeg, endDeg, layer: 'PDF' });
            }
          }
          // Sample curve into short reference segments
          let prev = cur;
          for (let s = 1; s <= 6; s++) {
            const t = s / 6;
            const mt = 1 - t;
            const qx =
              mt * mt * mt * cur.x +
              3 * mt * mt * t * p1.x +
              3 * mt * t * t * p2.x +
              t * t * t * p3.x;
            const qy =
              mt * mt * mt * cur.y +
              3 * mt * mt * t * p1.y +
              3 * mt * t * t * p2.y +
              t * t * t * p3.y;
            rawSegments.push({ x1: prev.x, y1: prev.y, x2: qx, y2: qy, layer: 'PDF' });
            prev = { x: qx, y: qy };
          }
        }
        cur = p3;
        idx += 6;
      } else if (op === OPS.curveTo2 || op === OPS.curveTo3) {
        const p2 = applyMat(ctm, args[idx + 2], args[idx + 3]);
        if (cur && Math.hypot(p2.x - cur.x, p2.y - cur.y) >= 1) {
          rawSegments.push({ x1: cur.x, y1: cur.y, x2: p2.x, y2: p2.y, layer: 'PDF' });
        }
        cur = p2;
        idx += 4;
      } else if (op === OPS.rectangle) {
        const rx = args[idx];
        const ry = args[idx + 1];
        const rw = args[idx + 2];
        const rh = args[idx + 3];
        const a = applyMat(ctm, rx, ry);
        const b = applyMat(ctm, rx + rw, ry);
        const c = applyMat(ctm, rx + rw, ry + rh);
        const d = applyMat(ctm, rx, ry + rh);
        rawSegments.push(
          { x1: a.x, y1: a.y, x2: b.x, y2: b.y, layer: 'PDF' },
          { x1: b.x, y1: b.y, x2: c.x, y2: c.y, layer: 'PDF' },
          { x1: c.x, y1: c.y, x2: d.x, y2: d.y, layer: 'PDF' },
          { x1: d.x, y1: d.y, x2: a.x, y2: a.y, layer: 'PDF' }
        );
        cur = a;
        subStart = a;
        idx += 4;
      } else if (op === OPS.closePath) {
        if (cur && subStart && Math.hypot(subStart.x - cur.x, subStart.y - cur.y) >= 1) {
          rawSegments.push({
            x1: cur.x,
            y1: cur.y,
            x2: subStart.x,
            y2: subStart.y,
            layer: 'PDF',
          });
        }
        cur = subStart;
      }
    }
  };

  for (let i = 0; i < opList.fnArray.length; i++) {
    const fn = opList.fnArray[i];
    const args = opList.argsArray[i];
    if (fn === OPS.save) {
      stack.push([...ctm] as Mat);
    } else if (fn === OPS.restore) {
      ctm = stack.pop() || [1, 0, 0, 1, 0, 0];
    } else if (fn === OPS.transform && Array.isArray(args) && args.length >= 6) {
      ctm = mulMat(ctm, args as Mat);
    } else if (fn === OPS.constructPath && Array.isArray(args) && args.length >= 2) {
      handlePathOps(args[0] as number[], args[1] as number[]);
    }
  }

  // Fallback to raster ink extraction if scanned PDF (too few vector lines)
  if (rawSegments.length < 12) {
    const renderScale = Math.min(3, Math.max(1.8, 2200 / Math.max(viewport.width, viewport.height)));
    const rVp = page.getViewport({ scale: renderScale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(rVp.width);
    canvas.height = Math.round(rVp.height);
    const ctx = canvas.getContext('2d')!;
    await page.render({ canvasContext: ctx, viewport: rVp, canvas }).promise;
    return {
      isRasterFallback: true,
      rasterDataUrl: canvas.toDataURL('image/png'),
    };
  }

  // Extract editable text labels from vector PDF
  const rawTexts: RawText[] = [];
  try {
    const textContent = await page.getTextContent();
    for (const item of textContent.items) {
      if ('str' in item && item.str.trim() && item.str.trim().length <= 32) {
        const tr = item.transform;
        rawTexts.push({
          text: item.str.trim(),
          x: tr[4] * ptToCm,
          y: (pageH - tr[5]) * ptToCm,
          height: Math.max(12, Math.min(28, Math.hypot(tr[0], tr[1]) * ptToCm)),
          layer: 'PDF',
        });
      }
    }
  } catch {
    // ignore text extraction failures
  }

  return {
    isRasterFallback: false,
    raw: {
      segments: rawSegments,
      arcs: rawArcs,
      texts: rawTexts,
      layers: ['PDF'],
    },
  };
}

/**
 * 共用建築幾何辨識引擎：
 * 1. 正規化座標並計算真實 1:1 畫布尺寸
 * 2. 掃描平行雙牆線（間距 8~30 cm）自動配對為結構化實牆 ArchWall[]
 * 3. 偵測 ~90° 門弧（半徑 55~135 cm）自動轉為可點擊翻轉開向的互動門扇 ArchDoor[]
 * 4. 萃取所有精準端點作為全圖 CAD OSNAP 鎖點
 */
export function buildArchFromVectors(
  raw: RawVectorData,
  sourceName: string,
  sourceType: 'dxf' | 'pdf'
): ConvertedVectorPlan {
  if (raw.segments.length === 0) {
    return {
      W: 1000,
      H: 760,
      interior: { x: 60, y: 60, w: 880, h: 640 },
      walls: [],
      doors: [],
      texts: [],
      underlay: {
        sourceName,
        sourceType,
        segments: [],
        snapPoints: [],
        layers: raw.layers,
        hiddenLayers: [],
        opacity: 0.45,
        visible: true,
      },
      stats: {
        segmentCount: 0,
        wallCount: 0,
        doorCount: 0,
        textCount: 0,
        snapCount: 0,
      },
    };
  }

  // Compute robust bounding box
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of raw.segments) {
    if (s.x1 < minX) minX = s.x1;
    if (s.x2 < minX) minX = s.x2;
    if (s.y1 < minY) minY = s.y1;
    if (s.y2 < minY) minY = s.y2;
    if (s.x1 > maxX) maxX = s.x1;
    if (s.x2 > maxX) maxX = s.x2;
    if (s.y1 > maxY) maxY = s.y1;
    if (s.y2 > maxY) maxY = s.y2;
  }

  const bboxW = Math.max(100, maxX - minX);
  const bboxH = Math.max(100, maxY - minY);
  const margin = 90;
  const W = Math.max(760, Math.round(bboxW + margin * 2));
  const H = Math.max(580, Math.round(bboxH + margin * 2));
  const shiftX = (W - bboxW) / 2 - minX;
  const shiftY = (H - bboxH) / 2 - minY;

  const segments: CadVectorSegment[] = raw.segments.map((s) => ({
    x1: Math.round((s.x1 + shiftX) * 10) / 10,
    y1: Math.round((s.y1 + shiftY) * 10) / 10,
    x2: Math.round((s.x2 + shiftX) * 10) / 10,
    y2: Math.round((s.y2 + shiftY) * 10) / 10,
    layer: s.layer,
  }));

  // 1. Parallel double-line wall pairing (Horizontal & Vertical)
  interface HLine {
    y: number;
    x1: number;
    x2: number;
  }
  interface VLine {
    x: number;
    y1: number;
    y2: number;
  }
  const hLines: HLine[] = [];
  const vLines: VLine[] = [];

  for (const s of segments) {
    const dx = Math.abs(s.x2 - s.x1);
    const dy = Math.abs(s.y2 - s.y1);
    if (dy <= 1.8 && dx >= 20) {
      hLines.push({
        y: (s.y1 + s.y2) / 2,
        x1: Math.min(s.x1, s.x2),
        x2: Math.max(s.x1, s.x2),
      });
    } else if (dx <= 1.8 && dy >= 20) {
      vLines.push({
        x: (s.x1 + s.x2) / 2,
        y1: Math.min(s.y1, s.y2),
        y2: Math.max(s.y1, s.y2),
      });
    }
  }

  const rawWalls: ArchWall[] = [];
  const MIN_WALL_T = 8;
  const MAX_WALL_T = 30;
  const MIN_OVERLAP = 20;

  // Pair horizontal walls
  hLines.sort((a, b) => a.y - b.y);
  for (let a = 0; a < hLines.length; a++) {
    for (let b = a + 1; b < hLines.length; b++) {
      const gap = hLines[b].y - hLines[a].y;
      if (gap < MIN_WALL_T) continue;
      if (gap > MAX_WALL_T) break;
      const ox1 = Math.max(hLines[a].x1, hLines[b].x1);
      const ox2 = Math.min(hLines[a].x2, hLines[b].x2);
      if (ox2 - ox1 >= MIN_OVERLAP) {
        rawWalls.push({
          id: `cad-w-h-${a}-${b}`,
          x: Math.round(ox1),
          y: Math.round(hLines[a].y),
          w: Math.round(ox2 - ox1),
          h: Math.round(gap),
          h3d: 96,
        });
      }
    }
  }

  // Pair vertical walls
  vLines.sort((a, b) => a.x - b.x);
  for (let a = 0; a < vLines.length; a++) {
    for (let b = a + 1; b < vLines.length; b++) {
      const gap = vLines[b].x - vLines[a].x;
      if (gap < MIN_WALL_T) continue;
      if (gap > MAX_WALL_T) break;
      const oy1 = Math.max(vLines[a].y1, vLines[b].y1);
      const oy2 = Math.min(vLines[a].y2, vLines[b].y2);
      if (oy2 - oy1 >= MIN_OVERLAP) {
        rawWalls.push({
          id: `cad-w-v-${a}-${b}`,
          x: Math.round(vLines[a].x),
          y: Math.round(oy1),
          w: Math.round(gap),
          h: Math.round(oy2 - oy1),
          h3d: 96,
        });
      }
    }
  }

  // Deduplicate / merge heavily overlapping wall rects
  const walls: ArchWall[] = [];
  for (const w of rawWalls) {
    const dup = walls.find(
      (ex) =>
        Math.abs(ex.x - w.x) <= 6 &&
        Math.abs(ex.y - w.y) <= 6 &&
        Math.abs(ex.w - w.w) <= 10 &&
        Math.abs(ex.h - w.h) <= 10
    );
    if (!dup) {
      walls.push({ ...w, id: `cad-wall-${walls.length + 1}` });
    }
  }

  // 2. Detect ~90-degree Door Swing Arcs -> Interactive ArchDoor[]
  const doors: ArchDoor[] = [];
  for (const arc of raw.arcs) {
    if (arc.r < 55 || arc.r > 135) continue;
    const sweepCw = normalizeAngle360(arc.endDeg - arc.startDeg);
    const sweepCcw = normalizeAngle360(arc.startDeg - arc.endDeg);
    const sweep = arc.ccw ? sweepCcw : Math.min(sweepCw, sweepCcw);
    if (sweep < 72 || sweep > 108) continue;

    const hx = Math.round(arc.cx + shiftX);
    const hy = Math.round(arc.cy + shiftY);
    const doorW = Math.round(arc.r);

    // Avoid duplicate doors at same hinge
    if (doors.some((d) => Math.hypot(d.hx - hx, d.hy - hy) < 25)) continue;

    // Snap startDeg / endDeg to nearest cardinal axis for crisp architectural jambs
    const snapCard = (deg: number) => Math.round(deg / 90) * 90 % 360;
    const sDeg = snapCard(arc.startDeg);
    const eDeg = snapCard(arc.endDeg);
    const isHorizOpening = sDeg === 0 || sDeg === 180;
    const jambAxis: 'x' | 'y' = isHorizOpening ? 'x' : 'y';
    const jamb1 = isHorizOpening
      ? sDeg === 0
        ? hx
        : hx - doorW
      : sDeg === 90
        ? hy
        : hy - doorW;
    const jamb2 = jamb1 + doorW;
    const jambPos = isHorizOpening ? hy - 6 : hx - 6;

    doors.push({
      id: `cad-door-${doors.length + 1}`,
      hx,
      hy,
      w: doorW,
      startDeg: sDeg,
      endDeg: eDeg,
      jambAxis,
      jamb1,
      jamb2,
      jambPos,
      wallT: 12,
      ccw: !!arc.ccw,
    });
  }

  // 3. Deduplicated precision OSNAP vertices
  const snapMap = new Map<string, Point>();
  for (const s of segments) {
    const k1 = `${Math.round(s.x1 / 2)}_${Math.round(s.y1 / 2)}`;
    const k2 = `${Math.round(s.x2 / 2)}_${Math.round(s.y2 / 2)}`;
    if (!snapMap.has(k1)) snapMap.set(k1, { x: s.x1, y: s.y1 });
    if (!snapMap.has(k2)) snapMap.set(k2, { x: s.x2, y: s.y2 });
    if (snapMap.size >= 2400) break;
  }
  const snapPoints = Array.from(snapMap.values());

  // 4. Editable Text Annotations
  const texts: TextAnnotation[] = raw.texts.slice(0, 60).map((t, idx) => ({
    id: `cad-txt-${idx + 1}`,
    text: t.text,
    x: Math.round(t.x + shiftX),
    y: Math.round(t.y + shiftY),
    fontFamily: 'noto_sans',
    fontWeight: 300,
    fontSize: Math.max(13, Math.min(24, Math.round(t.height || 16))),
    color: '#2A241F',
  }));

  const interior = {
    x: Math.round((W - bboxW) / 2),
    y: Math.round((H - bboxH) / 2),
    w: Math.round(bboxW),
    h: Math.round(bboxH),
  };

  return {
    W,
    H,
    interior,
    walls,
    doors,
    texts,
    underlay: {
      sourceName,
      sourceType,
      segments,
      snapPoints,
      layers: raw.layers,
      hiddenLayers: [],
      opacity: 0.42,
      visible: true,
    },
    stats: {
      segmentCount: segments.length,
      wallCount: walls.length,
      doorCount: doors.length,
      textCount: texts.length,
      snapCount: snapPoints.length,
    },
  };
}

/**
 * 點陣黑白墨線圖高精度牆體辨識（零偏移精準投影）：
 * 1. 使用高解析等比例網格（exact scaleX = iwCm / gw, scaleY = ihCm / gh）徹底消除累計偏移
 * 2. 支援「實心黑牆」偵測（抗 JPEG 雜訊微小斷點）＋「空心雙線牆」平行線配對備援
 * 3. 自動合併共線碎段並精準貼合原底圖牆線位置
 */
export async function detectWallsFromRasterInk(
  transparentInkDataUrl: string,
  offsetX: number,
  offsetY: number,
  pxPerCm: number
): Promise<ArchWall[]> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const iwCm = img.naturalWidth / pxPerCm;
      const ihCm = img.naturalHeight / pxPerCm;
      if (iwCm < 20 || ihCm < 20) {
        resolve([]);
        return;
      }

      // High-precision grid (~0.9-1.1cm per cell, up to 1000px) with EXACT proportional scaleX/scaleY
      const maxDim = Math.min(1000, Math.max(img.naturalWidth, img.naturalHeight));
      const aspect = img.naturalWidth / img.naturalHeight;
      const gw = aspect >= 1 ? maxDim : Math.max(40, Math.round(maxDim * aspect));
      const gh = aspect >= 1 ? Math.max(40, Math.round(maxDim / aspect)) : maxDim;
      const scaleX = iwCm / gw;
      const scaleY = ihCm / gh;
      const roundHalf = (v: number) => Math.round(v * 2) / 2;

      const off = document.createElement('canvas');
      off.width = gw;
      off.height = gh;
      const ctx = off.getContext('2d')!;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, 0, 0, gw, gh);
      const data = ctx.getImageData(0, 0, gw, gh).data;

      // Binary ink mask (alpha > 105 ignores faint JPEG halos & anti-aliased noise)
      const origMask = new Uint8Array(gw * gh);
      for (let i = 0; i < gw * gh; i++) {
        if (data[i * 4 + 3] > 105) origMask[i] = 1;
      }

      // Helper: build 2D Integral Image (Summed Area Table) for O(1) rectangular ink density queries
      const buildSAT = (m: Uint8Array) => {
        const sat = new Int32Array((gw + 1) * (gh + 1));
        for (let y = 0; y < gh; y++) {
          let rowSum = 0;
          const rowOff = (y + 1) * (gw + 1);
          const prevOff = y * (gw + 1);
          const mOff = y * gw;
          for (let x = 0; x < gw; x++) {
            rowSum += m[mOff + x];
            sat[rowOff + x + 1] = sat[prevOff + x + 1] + rowSum;
          }
        }
        return sat;
      };
      const rectSum = (sat: Int32Array, x1: number, y1: number, x2: number, y2: number) => {
        const cx1 = Math.max(0, Math.min(gw, x1));
        const cy1 = Math.max(0, Math.min(gh, y1));
        const cx2 = Math.max(cx1, Math.min(gw, x2));
        const cy2 = Math.max(cy1, Math.min(gh, y2));
        const stride = gw + 1;
        return (
          sat[cy2 * stride + cx2] -
          sat[cy1 * stride + cx2] -
          sat[cy2 * stride + cx1] +
          sat[cy1 * stride + cx1]
        );
      };

      const origSAT = buildSAT(origMask);
      const workMask = new Uint8Array(origMask);

      // =========================================================================
      // STAGE 1: Extract Independent Thick Blocks / Structural Columns / Corner Piers
      // Morphological erosion with radius ~12cm (min 24x24cm solid core) cleanly
      // isolates columns & thick walls while completely eliminating 12-20cm normal walls!
      // =========================================================================
      const colMinCm = 24;
      const rColX = Math.max(3, Math.round((colMinCm * 0.5) / scaleX));
      const rColY = Math.max(3, Math.round((colMinCm * 0.5) / scaleY));
      const coreMask = new Uint8Array(gw * gh);
      const winArea = (2 * rColX + 1) * (2 * rColY + 1);

      for (let y = rColY; y < gh - rColY; y++) {
        for (let x = rColX; x < gw - rColX; x++) {
          if (origMask[y * gw + x] === 0) continue;
          const s = rectSum(origSAT, x - rColX, y - rColY, x + rColX + 1, y + rColY + 1);
          if (s / winArea >= 0.88) {
            coreMask[y * gw + x] = 1;
          }
        }
      }

      // Connected components of eroded thick cores -> expand each to exact crisp boundary
      const coreVisited = new Uint8Array(gw * gh);
      const columnBlocks: ArchWall[] = [];
      const queue = new Int32Array(gw * gh);

      for (let sy = 0; sy < gh; sy++) {
        for (let sx = 0; sx < gw; sx++) {
          const idx = sy * gw + sx;
          if (!coreMask[idx] || coreVisited[idx]) continue;

          let qHead = 0;
          let qTail = 0;
          queue[qTail++] = idx;
          coreVisited[idx] = 1;

          let minX = sx;
          let maxX = sx;
          let minY = sy;
          let maxY = sy;

          while (qHead < qTail) {
            const cur = queue[qHead++];
            const cx = cur % gw;
            const cy = (cur - cx) / gw;
            if (cx < minX) minX = cx;
            if (cx > maxX) maxX = cx;
            if (cy < minY) minY = cy;
            if (cy > maxY) maxY = cy;

            if (cx + 1 < gw && coreMask[cur + 1] && !coreVisited[cur + 1]) {
              coreVisited[cur + 1] = 1;
              queue[qTail++] = cur + 1;
            }
            if (cx > 0 && coreMask[cur - 1] && !coreVisited[cur - 1]) {
              coreVisited[cur - 1] = 1;
              queue[qTail++] = cur - 1;
            }
            if (cy + 1 < gh && coreMask[cur + gw] && !coreVisited[cur + gw]) {
              coreVisited[cur + gw] = 1;
              queue[qTail++] = cur + gw;
            }
            if (cy > 0 && coreMask[cur - gw] && !coreVisited[cur - gw]) {
              coreVisited[cur - gw] = 1;
              queue[qTail++] = cur - gw;
            }
          }

          // Recover exact architectural edges of the column/thick block by expanding
          // outward up to rCol + 2 cells ONLY while the full face strip is >= 78% ink.
          // (Adjacent thinner 12-18cm walls only cover ~25-45% of the face, so expansion stops dead at the true column edge!)
          let bx1 = minX;
          let bx2 = maxX + 1;
          let by1 = minY;
          let by2 = maxY + 1;
          const maxExpX = rColX + 3;
          const maxExpY = rColY + 3;

          for (let step = 0; step < maxExpX && bx1 > 0; step++) {
            const s = rectSum(origSAT, bx1 - 1, by1, bx1, by2);
            if (s / (by2 - by1) >= 0.78) bx1--;
            else break;
          }
          for (let step = 0; step < maxExpX && bx2 < gw; step++) {
            const s = rectSum(origSAT, bx2, by1, bx2 + 1, by2);
            if (s / (by2 - by1) >= 0.78) bx2++;
            else break;
          }
          for (let step = 0; step < maxExpY && by1 > 0; step++) {
            const s = rectSum(origSAT, bx1, by1 - 1, bx2, by1);
            if (s / (bx2 - bx1) >= 0.78) by1--;
            else break;
          }
          for (let step = 0; step < maxExpY && by2 < gh; step++) {
            const s = rectSum(origSAT, bx1, by2, bx2, by2 + 1);
            if (s / (bx2 - bx1) >= 0.78) by2++;
            else break;
          }

          // Refine outer edges once more after orthogonal expansion
          for (let step = 0; step < 3 && bx1 > 0; step++) {
            const s = rectSum(origSAT, bx1 - 1, by1, bx1, by2);
            if (s / (by2 - by1) >= 0.78) bx1--;
            else break;
          }
          for (let step = 0; step < 3 && bx2 < gw; step++) {
            const s = rectSum(origSAT, bx2, by1, bx2 + 1, by2);
            if (s / (by2 - by1) >= 0.78) bx2++;
            else break;
          }

          const bwCm = (bx2 - bx1) * scaleX;
          const bhCm = (by2 - by1) * scaleY;
          const fillRatio =
            rectSum(origSAT, bx1, by1, bx2, by2) / Math.max(1, (bx2 - bx1) * (by2 - by1));

          // Accept genuine structural columns, corner piers, or thick solid walls (23cm..180cm)
          if (
            bwCm >= 23 &&
            bhCm >= 23 &&
            Math.min(bwCm, bhCm) <= 130 &&
            Math.max(bwCm, bhCm) <= 260 &&
            fillRatio >= 0.78
          ) {
            columnBlocks.push({
              id: `ink-wall-col-${columnBlocks.length + 1}`,
              x: roundHalf(offsetX + bx1 * scaleX),
              y: roundHalf(offsetY + by1 * scaleY),
              w: roundHalf(bwCm),
              h: roundHalf(bhCm),
              h3d: 96,
            });
            // Subtract this independent column/thick block from workMask so normal walls abut it cleanly without stacking!
            for (let y = by1; y < by2; y++) {
              const rowOff = y * gw;
              for (let x = bx1; x < bx2; x++) {
                workMask[rowOff + x] = 0;
              }
            }
          }
        }
      }

      // =========================================================================
      // STAGE 2: Extract Clean Normal-Thickness Walls from Residual workMask
      // =========================================================================
      const isWorkInk = (gx: number, gy: number) =>
        gx >= 0 && gy >= 0 && gx < gw && gy < gh && workMask[gy * gw + gx] === 1;

      const rawWalls: ArchWall[] = [];
      const minLenCm = 24; // Detect short piers between doors/columns too!
      const minSolidThickCm = 6;
      const maxWallThickCm = 26;
      const minAspectRatio = 1.5;
      const minRunX = Math.max(5, Math.round(minLenCm / scaleX));
      const minRunY = Math.max(5, Math.round(minLenCm / scaleY));
      const maxThickCellsY = Math.max(3, Math.ceil(maxWallThickCm / scaleY));
      const maxThickCellsX = Math.max(3, Math.ceil(maxWallThickCm / scaleX));

      // --- Pass 2A: Horizontal Solid Walls ---
      const visitedH = new Uint8Array(gw * gh);
      for (let gy = 0; gy < gh; gy++) {
        let gx = 0;
        while (gx < gw) {
          if (!isWorkInk(gx, gy) || visitedH[gy * gw + gx]) {
            gx++;
            continue;
          }
          let endX = gx;
          while (endX < gw) {
            if (isWorkInk(endX, gy)) {
              endX++;
            } else if (endX + 1 < gw && isWorkInk(endX + 1, gy)) {
              endX += 2;
            } else {
              break;
            }
          }
          const runW = endX - gx;
          if (runW >= minRunX) {
            let endY = gy + 1;
            while (endY < gh && endY - gy < maxThickCellsY) {
              let inkCnt = 0;
              for (let x = gx; x < endX; x++) if (isWorkInk(x, endY)) inkCnt++;
              if (inkCnt / runW >= 0.74) endY++;
              else break;
            }
            const thickCm = (endY - gy) * scaleY;
            const lenCm = runW * scaleX;
            if (
              thickCm >= minSolidThickCm &&
              thickCm <= maxWallThickCm &&
              lenCm >= minLenCm &&
              lenCm >= thickCm * minAspectRatio
            ) {
              for (let y = gy; y < endY; y++) {
                for (let x = gx; x < endX; x++) visitedH[y * gw + x] = 1;
              }
              rawWalls.push({
                id: `ink-w-h-${rawWalls.length + 1}`,
                x: roundHalf(offsetX + gx * scaleX),
                y: roundHalf(offsetY + gy * scaleY),
                w: roundHalf(lenCm),
                h: roundHalf(thickCm),
                h3d: 96,
              });
            }
          }
          gx = endX + 1;
        }
      }

      // --- Pass 2B: Vertical Solid Walls ---
      const visitedV = new Uint8Array(gw * gh);
      for (let gx = 0; gx < gw; gx++) {
        let gy = 0;
        while (gy < gh) {
          if (!isWorkInk(gx, gy) || visitedV[gy * gw + gx]) {
            gy++;
            continue;
          }
          let endY = gy;
          while (endY < gh) {
            if (isWorkInk(gx, endY)) {
              endY++;
            } else if (endY + 1 < gh && isWorkInk(gx, endY + 1)) {
              endY += 2;
            } else {
              break;
            }
          }
          const runH = endY - gy;
          if (runH >= minRunY) {
            let endX = gx + 1;
            while (endX < gw && endX - gx < maxThickCellsX) {
              let inkCnt = 0;
              for (let y = gy; y < endY; y++) if (isWorkInk(endX, y)) inkCnt++;
              if (inkCnt / runH >= 0.74) endX++;
              else break;
            }
            const thickCm = (endX - gx) * scaleX;
            const lenCm = runH * scaleY;
            if (
              thickCm >= minSolidThickCm &&
              thickCm <= maxWallThickCm &&
              lenCm >= minLenCm &&
              lenCm >= thickCm * minAspectRatio
            ) {
              for (let y = gy; y < endY; y++) {
                for (let x = gx; x < endX; x++) visitedV[y * gw + x] = 1;
              }
              rawWalls.push({
                id: `ink-w-v-${rawWalls.length + 1}`,
                x: roundHalf(offsetX + gx * scaleX),
                y: roundHalf(offsetY + gy * scaleY),
                w: roundHalf(thickCm),
                h: roundHalf(lenCm),
                h3d: 96,
              });
            }
          }
          gy = endY + 1;
        }
      }

      // --- STAGE 2C (Fallback for hollow double-line floorplans): Pair parallel thin lines ---
      if (rawWalls.length + columnBlocks.length < 4) {
        const isOrigInk = (gx: number, gy: number) =>
          gx >= 0 && gy >= 0 && gx < gw && gy < gh && origMask[gy * gw + gx] === 1;
        interface ThinRun {
          pos: number;
          a: number;
          b: number;
        }
        const hThin: ThinRun[] = [];
        const vThin: ThinRun[] = [];

        for (let gy = 0; gy < gh; gy++) {
          let gx = 0;
          while (gx < gw) {
            if (!isOrigInk(gx, gy)) {
              gx++;
              continue;
            }
            let endX = gx;
            while (endX < gw && (isOrigInk(endX, gy) || (endX + 1 < gw && isOrigInk(endX + 1, gy)))) {
              endX++;
            }
            const lenCm = (endX - gx) * scaleX;
            if (lenCm >= 35) {
              hThin.push({
                pos: offsetY + gy * scaleY,
                a: offsetX + gx * scaleX,
                b: offsetX + endX * scaleX,
              });
            }
            gx = endX + 1;
          }
        }
        for (let gx = 0; gx < gw; gx++) {
          let gy = 0;
          while (gy < gh) {
            if (!isOrigInk(gx, gy)) {
              gy++;
              continue;
            }
            let endY = gy;
            while (endY < gh && (isOrigInk(gx, endY) || (endY + 1 < gh && isOrigInk(gx, endY + 1)))) {
              endY++;
            }
            const lenCm = (endY - gy) * scaleY;
            if (lenCm >= 35) {
              vThin.push({
                pos: offsetX + gx * scaleX,
                a: offsetY + gy * scaleY,
                b: offsetY + endY * scaleY,
              });
            }
            gy = endY + 1;
          }
        }

        const pairThin = (runs: ThinRun[], horiz: boolean) => {
          runs.sort((p, q) => p.pos - q.pos);
          for (let i = 0; i < runs.length; i++) {
            for (let j = i + 1; j < runs.length; j++) {
              const gap = runs[j].pos - runs[i].pos;
              if (gap < 8) continue;
              if (gap > 28) break;
              const o1 = Math.max(runs[i].a, runs[j].a);
              const o2 = Math.min(runs[i].b, runs[j].b);
              if (o2 - o1 >= 35) {
                rawWalls.push({
                  id: `ink-hollow-${rawWalls.length + 1}`,
                  x: roundHalf(horiz ? o1 : runs[i].pos),
                  y: roundHalf(horiz ? runs[i].pos : o1),
                  w: roundHalf(horiz ? o2 - o1 : gap),
                  h: roundHalf(horiz ? gap : o2 - o1),
                  h3d: 96,
                });
                break;
              }
            }
          }
        };
        pairThin(hThin, true);
        pairThin(vThin, false);
      }

      // =========================================================================
      // STAGE 3: Collinear Merge (Matching Thickness Only) + Non-Stacking Butt-Joint Trimming
      // =========================================================================
      rawWalls.sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h));
      const mergedWalls: ArchWall[] = [];
      for (const w of rawWalls) {
        const horiz = w.w >= w.h;
        const existing = mergedWalls.find((m) => {
          const mHoriz = m.w >= m.h;
          if (horiz !== mHoriz) return false;
          if (horiz) {
            return (
              Math.abs(m.y - w.y) <= 4 &&
              Math.abs(m.h - w.h) <= 4.5 &&
              w.x <= m.x + m.w + 6 &&
              w.x + w.w >= m.x - 6
            );
          }
          return (
            Math.abs(m.x - w.x) <= 4 &&
            Math.abs(m.w - w.w) <= 4.5 &&
            w.y <= m.y + m.h + 6 &&
            w.y + w.h >= m.y - 6
          );
        });
        if (existing) {
          if (horiz) {
            const nx1 = Math.min(existing.x, w.x);
            const nx2 = Math.max(existing.x + existing.w, w.x + w.w);
            existing.x = nx1;
            existing.w = nx2 - nx1;
          } else {
            const ny1 = Math.min(existing.y, w.y);
            const ny2 = Math.max(existing.y + existing.h, w.y + w.h);
            existing.y = ny1;
            existing.h = ny2 - ny1;
          }
        } else {
          mergedWalls.push({ ...w });
        }
      }

      // Trim any wall endpoint that overlaps a column or previously kept perpendicular wall,
      // and snap near-touching wall endpoints flush to column faces (clean butt-joints, zero stacking!)
      const keptWalls: ArchWall[] = [];
      mergedWalls.sort((a, b) => Math.max(b.w, b.h) - Math.max(a.w, a.h));

      const trimWallAgainstBlock = (w: ArchWall, blk: ArchWall): ArchWall | null => {
        const horiz = w.w >= w.h;
        const ix1 = Math.max(w.x, blk.x);
        const iy1 = Math.max(w.y, blk.y);
        const ix2 = Math.min(w.x + w.w, blk.x + blk.w);
        const iy2 = Math.min(w.y + w.h, blk.y + blk.h);
        if (ix2 <= ix1 || iy2 <= iy1) return w;

        const interArea = (ix2 - ix1) * (iy2 - iy1);
        const wArea = Math.max(1, w.w * w.h);
        if (interArea / wArea >= 0.45) return null;

        // Clip only the overlapping end along the wall's length axis so it butts cleanly against blk
        if (horiz && iy2 - iy1 >= w.h * 0.55) {
          const leftDist = Math.abs(ix1 - w.x);
          const rightDist = Math.abs(w.x + w.w - ix2);
          if (leftDist <= rightDist && ix2 < w.x + w.w - 10) {
            return { ...w, x: roundHalf(ix2), w: roundHalf(w.x + w.w - ix2) };
          }
          if (rightDist < leftDist && ix1 > w.x + 10) {
            return { ...w, w: roundHalf(ix1 - w.x) };
          }
        } else if (!horiz && ix2 - ix1 >= w.w * 0.55) {
          const topDist = Math.abs(iy1 - w.y);
          const botDist = Math.abs(w.y + w.h - iy2);
          if (topDist <= botDist && iy2 < w.y + w.h - 10) {
            return { ...w, y: roundHalf(iy2), h: roundHalf(w.y + w.h - iy2) };
          }
          if (botDist < topDist && iy1 > w.y + 10) {
            return { ...w, h: roundHalf(iy1 - w.y) };
          }
        }
        return w;
      };

      for (const raw of mergedWalls) {
        let cand: ArchWall | null = { ...raw };
        // 1. Trim against independent column/thick blocks
        for (const col of columnBlocks) {
          if (!cand) break;
          cand = trimWallAgainstBlock(cand, col);
        }
        // 2. Trim against already-kept longer walls (eliminates corner stacking!)
        for (const kw of keptWalls) {
          if (!cand) break;
          cand = trimWallAgainstBlock(cand, kw);
        }
        if (!cand) continue;

        const candLen = Math.max(cand.w, cand.h);
        const candThick = Math.min(cand.w, cand.h);
        if (candLen < 20 || candLen < candThick * 1.25) continue;

        // 3. Snap near-touching endpoints (<= 3.5cm) flush against adjacent column faces
        const horiz = cand.w >= cand.h;
        for (const col of columnBlocks) {
          if (horiz) {
            const yOverlap =
              Math.min(cand.y + cand.h, col.y + col.h) - Math.max(cand.y, col.y);
            if (yOverlap >= cand.h * 0.45) {
              if (cand.x > col.x + col.w && cand.x - (col.x + col.w) <= 3.5) {
                const right = cand.x + cand.w;
                cand.x = col.x + col.w;
                cand.w = roundHalf(right - cand.x);
              }
              if (col.x > cand.x + cand.w && col.x - (cand.x + cand.w) <= 3.5) {
                cand.w = roundHalf(col.x - cand.x);
              }
            }
          } else {
            const xOverlap =
              Math.min(cand.x + cand.w, col.x + col.w) - Math.max(cand.x, col.x);
            if (xOverlap >= cand.w * 0.45) {
              if (cand.y > col.y + col.h && cand.y - (col.y + col.h) <= 3.5) {
                const bot = cand.y + cand.h;
                cand.y = col.y + col.h;
                cand.h = roundHalf(bot - cand.y);
              }
              if (col.y > cand.y + cand.h && col.y - (cand.y + cand.h) <= 3.5) {
                cand.h = roundHalf(col.y - cand.y);
              }
            }
          }
        }

        keptWalls.push({
          ...cand,
          id: `ink-wall-${keptWalls.length + 1}`,
        });
      }

      const finalResult: ArchWall[] = [
        ...columnBlocks.map((c, idx) => ({ ...c, id: `ink-wall-col-${idx + 1}` })),
        ...keptWalls,
      ];

      resolve(finalResult.slice(0, 140));
    };
    img.onerror = () => resolve([]);
    img.src = transparentInkDataUrl;
  });
}
