import type {
  ClearanceWarning,
  CurvedCabinetItem,
  FurnitureItem,
} from '../types/plan';

function getBoundingBox(f: FurnitureItem) {
  const rad = (f.rotation * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  const hw = (f.width * c + f.depth * s) / 2;
  const hh = (f.width * s + f.depth * c) / 2;
  return {
    minX: f.x - hw,
    maxX: f.x + hw,
    minY: f.y - hh,
    maxY: f.y + hh,
  };
}

/**
 * 智慧動線過窄警示演算法：
 * 偵測主要大型家具之間（排除地毯、餐椅與餐桌配對）的淨寬是否落於 12cm ~ 58cm 過窄通道區間
 */
export function computeClearanceWarnings(
  furniture: FurnitureItem[]
): ClearanceWarning[] {
  const majors = furniture.filter(
    (f) => f.zLayer !== 'rug' && f.zLayer !== 'chair' && f.zLayer !== 'decor'
  );
  const warnings: ClearanceWarning[] = [];

  for (let i = 0; i < majors.length; i++) {
    for (let j = i + 1; j < majors.length; j++) {
      const a = majors[i];
      const b = majors[j];
      // Skip bed + nightstand pairing or sofa + coffee table natural 40cm gap
      if (
        (a.type === 'bed_double' && b.type === 'nightstand') ||
        (b.type === 'bed_double' && a.type === 'nightstand') ||
        ((a.type === 'sofa_l' || a.type === 'sofa_i') &&
          b.type === 'coffee_table') ||
        ((b.type === 'sofa_l' || b.type === 'sofa_i') &&
          a.type === 'coffee_table')
      ) {
        continue;
      }

      const ba = getBoundingBox(a);
      const bb = getBoundingBox(b);

      const dx = Math.max(0, bb.minX - ba.maxX, ba.minX - bb.maxX);
      const dy = Math.max(0, bb.minY - ba.maxY, ba.minY - bb.maxY);

      // Horizontal gap when vertically overlapping
      if (dy === 0 && dx >= 10 && dx < 58) {
        const yMid =
          (Math.max(ba.minY, bb.minY) + Math.min(ba.maxY, bb.maxY)) / 2;
        const x1 = ba.maxX < bb.minX ? ba.maxX : bb.maxX;
        const x2 = ba.maxX < bb.minX ? bb.minX : ba.minX;
        warnings.push({
          id: `${a.id}-${b.id}`,
          x1,
          y1: yMid,
          x2,
          y2: yMid,
          distanceCm: Math.round(dx),
          label: `${a.label} 與 ${b.label} 淨寬僅 ${Math.round(dx)} cm（建議 ≥ 60 cm）`,
        });
      }
      // Vertical gap when horizontally overlapping
      else if (dx === 0 && dy >= 10 && dy < 58) {
        const xMid =
          (Math.max(ba.minX, bb.minX) + Math.min(ba.maxX, bb.maxX)) / 2;
        const y1 = ba.maxY < bb.minY ? ba.maxY : bb.maxY;
        const y2 = ba.maxY < bb.minY ? bb.minY : ba.minY;
        warnings.push({
          id: `${a.id}-${b.id}`,
          x1: xMid,
          y1,
          x2: xMid,
          y2,
          distanceCm: Math.round(dy),
          label: `${a.label} 與 ${b.label} 淨寬僅 ${Math.round(dy)} cm（建議 ≥ 60 cm）`,
        });
      }
    }
  }
  return warnings.slice(0, 6);
}

export interface BomRow {
  name: string;
  spec: string;
  qty: number;
  taiChi?: string; // 台尺 (1台尺 = 30.3cm)
}

export function buildBomList(
  furniture: FurnitureItem[],
  curvedCabinets: CurvedCabinetItem[]
): { rows: BomRow[]; totalCabinetTaiChi: number } {
  const map = new Map<string, BomRow>();
  let totalCabinetCm = 0;

  furniture.forEach((f) => {
    const spec = `${Math.round(f.width)} × ${Math.round(f.depth)} cm`;
    const key = `${f.label}|${spec}`;
    const isCab =
      f.type === 'wardrobe' ||
      f.type === 'wardrobe_l' ||
      f.type === 'cabinet' ||
      f.type === 'cabinet_l' ||
      f.type === 'tv_console';
    const cabRunCm =
      f.type === 'wardrobe_l' || f.type === 'cabinet_l'
        ? f.width + f.depth - 50
        : f.width;
    if (isCab) totalCabinetCm += cabRunCm;
    const existing = map.get(key);
    if (existing) {
      existing.qty += 1;
    } else {
      map.set(key, {
        name: f.label,
        spec,
        qty: 1,
        taiChi: isCab ? `${(cabRunCm / 30.3).toFixed(1)} 尺` : undefined,
      });
    }
  });

  curvedCabinets.forEach((c) => {
    let totalLen = 0;
    for (let i = 0; i < c.points.length - 1; i++) {
      totalLen += Math.hypot(
        c.points[i + 1].x - c.points[i].x,
        c.points[i + 1].y - c.points[i].y
      );
    }
    totalCabinetCm += totalLen;
    map.set(c.id, {
      name: `${c.label}（圓弧 R${c.cornerRadius}）`,
      spec: `總長 ${Math.round(totalLen)} × 深 ${c.depth} cm`,
      qty: 1,
      taiChi: `${(totalLen / 30.3).toFixed(1)} 尺`,
    });
  });

  return {
    rows: Array.from(map.values()),
    totalCabinetTaiChi: Number((totalCabinetCm / 30.3).toFixed(1)),
  };
}
