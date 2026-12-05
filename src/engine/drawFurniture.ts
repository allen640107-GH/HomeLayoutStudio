import type {
  CurvedCabinetItem,
  FurnitureItem,
  FurnitureType,
  RenderStyle,
  TableMaterial,
} from '../types/plan';
import {
  getFabricPattern,
  getFurnitureWoodPattern,
  getLeatherPattern,
  getVelvetPattern,
} from './textures';

export interface MaterialOption {
  id: TableMaterial;
  label: string;
  defaultColor?: string;
  defaultShade?: string;
  paletteKind?: 'wood' | 'stone' | 'fabric' | 'appliance';
}

/**
 * 依真實室內設計與物理常識，為每種家具嚴格區分「合理可選材質」：
 * - 絕不出現「石材沙發 / 玻璃床 / 石材衣櫃」等不合理選項！
 */
export function getAllowedMaterials(type: FurnitureType): MaterialOption[] {
  switch (type) {
    case 'dining_set_round':
    case 'dining_set_rect':
    case 'coffee_table':
    case 'coffee_table_stone_rect':
    case 'coffee_table_stone_round':
    case 'coffee_table_oval':
      return [
        { id: 'wood', label: '木紋', defaultColor: '#C89E70', defaultShade: '#9B7247', paletteKind: 'wood' },
        { id: 'stone', label: '石材', defaultColor: '#F3F1ED', defaultShade: '#CFCBC3', paletteKind: 'stone' },
        { id: 'glass', label: '玻璃', defaultColor: '#CDE4EC', defaultShade: '#769EAD', paletteKind: 'appliance' },
        { id: 'terrazzo', label: '磨石子', defaultColor: '#EDE8DF', defaultShade: '#C5B8A3', paletteKind: 'stone' },
      ];
    case 'desk':
      return [
        { id: 'wood', label: '木紋', defaultColor: '#C8A074', defaultShade: '#9D754A', paletteKind: 'wood' },
        { id: 'stone', label: '岩板石材', defaultColor: '#ECEAE5', defaultShade: '#C5C1B8', paletteKind: 'stone' },
        { id: 'glass', label: '強化玻璃', defaultColor: '#CDE4EC', defaultShade: '#769EAD', paletteKind: 'appliance' },
        { id: 'lacquer', label: '霧面烤漆', defaultColor: '#EFECE6', defaultShade: '#CFC8BC', paletteKind: 'wood' },
      ];
    case 'tv_console':
    case 'cabinet':
    case 'cabinet_l':
    case 'shoe_cabinet':
    case 'nightstand':
      // 櫃體可做木紋、石材檯面、霧面烤漆，但排除全玻璃與布料
      return [
        { id: 'wood', label: '木紋', defaultColor: '#C89F72', defaultShade: '#9B7247', paletteKind: 'wood' },
        { id: 'stone', label: '石材檯面', defaultColor: '#F0EDE7', defaultShade: '#C8C3B9', paletteKind: 'stone' },
        { id: 'lacquer', label: '霧面烤漆', defaultColor: '#ECE6DC', defaultShade: '#CBC1B2', paletteKind: 'wood' },
      ];
    case 'kitchen_counter':
    case 'kitchen_island':
      return [
        { id: 'stone', label: '石材檯面', defaultColor: '#F3F1ED', defaultShade: '#CFCBC3', paletteKind: 'stone' },
        { id: 'wood', label: '木紋檯面', defaultColor: '#C89E70', defaultShade: '#9B7247', paletteKind: 'wood' },
        { id: 'lacquer', label: '霧面烤漆', defaultColor: '#EFECE6', defaultShade: '#CFC8BC', paletteKind: 'wood' },
        { id: 'terrazzo', label: '磨石子', defaultColor: '#EDE8DF', defaultShade: '#C5B8A3', paletteKind: 'stone' },
      ];
    case 'wardrobe':
    case 'wardrobe_l':
      // 衣櫃可做木紋、霧面烤漆、鋁框玻璃，但絕對排除石材！
      return [
        { id: 'wood', label: '木紋', defaultColor: '#DAC8B2', defaultShade: '#B59E84', paletteKind: 'wood' },
        { id: 'lacquer', label: '霧面烤漆', defaultColor: '#EDE8DF', defaultShade: '#CCC3B5', paletteKind: 'wood' },
        { id: 'glass', label: '鋁框玻璃', defaultColor: '#D6E4E8', defaultShade: '#7F9AA6', paletteKind: 'appliance' },
      ];
    case 'sofa_l':
    case 'sofa_i':
      // 沙發僅限軟裝面料：亞麻編織、真皮皮革、絲絨（絕無木紋/石材/玻璃）
      return [
        { id: 'fabric', label: '亞麻編織', paletteKind: 'fabric' },
        { id: 'leather', label: '真皮皮革', defaultColor: '#B88963', defaultShade: '#8C603E', paletteKind: 'fabric' },
        { id: 'velvet', label: '柔光絲絨', defaultColor: '#7C9381', defaultShade: '#566E5B', paletteKind: 'fabric' },
      ];
    case 'bed_double':
    case 'bed_single':
      // 床品僅限織品：亞麻編織、純棉素面、絲絨
      return [
        { id: 'fabric', label: '亞麻編織', paletteKind: 'fabric' },
        { id: 'lacquer', label: '純棉素面', paletteKind: 'fabric' },
        { id: 'velvet', label: '柔光絲絨', paletteKind: 'fabric' },
      ];
    case 'chair':
      return [
        { id: 'fabric', label: '布面坐墊', paletteKind: 'fabric' },
        { id: 'leather', label: '真皮坐墊', defaultColor: '#B88963', defaultShade: '#8C603E', paletteKind: 'fabric' },
        { id: 'wood', label: '全實木', defaultColor: '#C89E70', defaultShade: '#9B7247', paletteKind: 'wood' },
      ];
    case 'fridge':
    case 'washer':
    case 'tv_wall_mount':
      // 家電僅限金屬與烤漆外殼，絕不出現玻璃材質
      return [
        { id: 'lacquer', label: '霧面烤漆', defaultColor: '#2B2F34', defaultShade: '#14171A', paletteKind: 'appliance' },
        { id: 'metal', label: '拉絲金屬', defaultColor: '#C9D0D7', defaultShade: '#8D97A2', paletteKind: 'appliance' },
      ];
    case 'floor_lamp':
    case 'table_lamp':
      return [
        { id: 'fabric', label: '亞麻燈罩', defaultColor: '#F4ECDC', defaultShade: '#C8B08A', paletteKind: 'fabric' },
        { id: 'metal', label: '金屬燈罩', defaultColor: '#D6C4A4', defaultShade: '#9B8258', paletteKind: 'appliance' },
        { id: 'lacquer', label: '霧面烤漆', defaultColor: '#3B3D40', defaultShade: '#222426', paletteKind: 'appliance' },
      ];
    case 'rug_rect':
    case 'rug_round':
      return [
        { id: 'fabric', label: '亞麻平織', paletteKind: 'fabric' },
        { id: 'velvet', label: '柔順絨毯', paletteKind: 'fabric' },
      ];
    default:
      // 汽車、盆栽不顯示家具材質切換
      return [];
  }
}

/**
 * 計算圓餐桌／長餐桌的「不重疊最大座椅數」與「依尺寸自動建議座椅數」
 */
export function getDiningChairLimits(
  type: 'dining_set_round' | 'dining_set_rect',
  width: number,
  depth: number
): { autoCount: number; maxCount: number; maxPerLongSide: number } {
  if (type === 'dining_set_round') {
    const r = Math.min(width, depth) / 2;
    const circumference = 2 * Math.PI * (r + 8);
    // 每張椅子至少需 50cm 弧長才不重疊
    const maxCount = Math.max(2, Math.min(12, Math.floor(circumference / 50)));
    const autoCount = Math.max(
      2,
      Math.min(maxCount, Math.floor(circumference / 78))
    );
    return { autoCount, maxCount, maxPerLongSide: maxCount };
  }
  // 長餐桌：每側每 50cm 最多 1 張；若桌深 >= 76cm 左右兩端頭可再各放 1 張
  const maxPerLongSide = Math.max(1, Math.floor(width / 50));
  const endSeats = depth >= 76 ? 2 : 0;
  const maxCount = Math.min(14, maxPerLongSide * 2 + endSeats);
  const autoPerSide = Math.max(1, Math.min(maxPerLongSide, Math.floor(width / 62)));
  const autoCount = Math.max(2, Math.min(maxCount, autoPerSide * 2));
  return { autoCount, maxCount, maxPerLongSide };
}

function fillTableSurface(
  ctx: CanvasRenderingContext2D,
  mat: TableMaterial,
  col: string,
  shade: string,
  x: number,
  y: number,
  w: number,
  h: number
) {
  if (mat === 'glass') {
    // Translucent tempered glass + visible base structure + diagonal glare!
    ctx.fillStyle = 'rgba(205, 228, 236, 0.42)';
    ctx.fillRect(x, y, w, h);
    // Subtle dark architectural base cross seen through glass
    ctx.strokeStyle = 'rgba(72, 62, 52, 0.32)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x + w * 0.25, y + h * 0.25);
    ctx.lineTo(x + w * 0.75, y + h * 0.75);
    ctx.moveTo(x + w * 0.75, y + h * 0.25);
    ctx.lineTo(x + w * 0.25, y + h * 0.75);
    ctx.stroke();
    // Diagonal white glass reflection streaks
    const gg = ctx.createLinearGradient(x, y, x + w, y + h);
    gg.addColorStop(0, 'rgba(255,255,255,0.45)');
    gg.addColorStop(0.28, 'rgba(255,255,255,0.06)');
    gg.addColorStop(0.5, 'rgba(255,255,255,0.30)');
    gg.addColorStop(0.7, 'rgba(255,255,255,0.04)');
    gg.addColorStop(1, 'rgba(140,185,200,0.22)');
    ctx.fillStyle = gg;
    ctx.fillRect(x, y, w, h);
    return;
  }

  if (mat === 'stone') {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
    const sg = ctx.createLinearGradient(x, y, x + w, y + h);
    sg.addColorStop(0, 'rgba(255,255,255,0.28)');
    sg.addColorStop(1, 'rgba(42,34,26,0.16)');
    ctx.fillStyle = sg;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = shade;
    ctx.globalAlpha = 0.48;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x - 4, y + h * 0.24);
    ctx.bezierCurveTo(
      x + w * 0.3,
      y + h * 0.42,
      x + w * 0.65,
      y + h * 0.14,
      x + w + 4,
      y + h * 0.56
    );
    ctx.moveTo(x + w * 0.12, y + h + 4);
    ctx.bezierCurveTo(
      x + w * 0.45,
      y + h * 0.68,
      x + w * 0.72,
      y + h * 0.84,
      x + w + 4,
      y + h * 0.28
    );
    ctx.stroke();
    ctx.globalAlpha = 1;
    return;
  }

  if (mat === 'terrazzo') {
    ctx.fillStyle = col;
    ctx.fillRect(x, y, w, h);
    const chips = ['#C8B49A', '#7D8E86', '#D49E7C', '#9E9489', '#B3A697'];
    for (let i = 0; i < 36; i++) {
      const px = x + ((i * 43 + 17) % Math.max(20, Math.round(w - 8))) + 4;
      const py = y + ((i * 61 + 11) % Math.max(20, Math.round(h - 8))) + 4;
      const r = (i % 3) + 1.5;
      ctx.fillStyle = chips[i % chips.length];
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.moveTo(px, py - r);
      ctx.lineTo(px + r * 1.2, py + r * 0.4);
      ctx.lineTo(px - r * 0.8, py + r);
      ctx.closePath();
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    return;
  }

  if (mat === 'lacquer') {
    // Minimalist matte painted finish with smooth gradient
    const lg = ctx.createLinearGradient(x, y, x + w, y + h);
    lg.addColorStop(0, col);
    lg.addColorStop(1, shade);
    ctx.fillStyle = lg;
    ctx.fillRect(x, y, w, h);
    return;
  }

  if (mat === 'metal') {
    // Brushed metallic sheen
    const mg = ctx.createLinearGradient(x, y, x + w, y + h);
    mg.addColorStop(0, '#F4F7FA');
    mg.addColorStop(0.35, col);
    mg.addColorStop(0.65, '#FFFFFF');
    mg.addColorStop(1, shade);
    ctx.fillStyle = mg;
    ctx.fillRect(x, y, w, h);
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 0.6;
    for (let ly = y + 3; ly < y + h; ly += 4) {
      ctx.beginPath();
      ctx.moveTo(x, ly);
      ctx.lineTo(x + w, ly);
      ctx.stroke();
    }
    return;
  }

  if (mat === 'leather') {
    // Pebbled genuine leather pattern + rich specular sheen + saddle-stitch border!
    ctx.fillStyle = getLeatherPattern(ctx, col, shade) || col;
    ctx.fillRect(x, y, w, h);
    const lg = ctx.createRadialGradient(
      x + w * 0.3,
      y + h * 0.28,
      4,
      x + w * 0.5,
      y + h * 0.5,
      Math.max(w, h) * 0.85
    );
    lg.addColorStop(0, 'rgba(255, 250, 242, 0.30)');
    lg.addColorStop(0.45, 'rgba(255, 255, 255, 0.0)');
    lg.addColorStop(1, 'rgba(38, 22, 10, 0.26)');
    ctx.fillStyle = lg;
    ctx.fillRect(x, y, w, h);

    // Classic leather double saddle-stitch seam inside edge
    ctx.strokeStyle = 'rgba(255, 245, 230, 0.42)';
    ctx.lineWidth = 0.9;
    ctx.setLineDash([3, 2.5]);
    ctx.strokeRect(x + 4, y + 4, Math.max(0, w - 8), Math.max(0, h - 8));
    ctx.setLineDash([]);
    return;
  }

  if (mat === 'velvet') {
    // Brushed plush velvet pattern + soft two-tone directional sheen!
    ctx.fillStyle = getVelvetPattern(ctx, col, shade) || col;
    ctx.fillRect(x, y, w, h);
    const vg = ctx.createLinearGradient(x, y, x + w, y + h);
    vg.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
    vg.addColorStop(0.42, 'rgba(255, 255, 255, 0.02)');
    vg.addColorStop(0.72, 'rgba(255, 255, 255, 0.14)');
    vg.addColorStop(1, 'rgba(18, 14, 10, 0.30)');
    ctx.fillStyle = vg;
    ctx.fillRect(x, y, w, h);
    return;
  }

  if (mat === 'fabric') {
    ctx.fillStyle = getFabricPattern(ctx, col, shade) || col;
    ctx.fillRect(x, y, w, h);
    return;
  }

  // Default: wood
  ctx.fillStyle = getFurnitureWoodPattern(ctx, col) || col;
  ctx.fillRect(x, y, w, h);
  const wg = ctx.createLinearGradient(x, y, x + w, y + h);
  wg.addColorStop(0, 'rgba(255,255,255,0.26)');
  wg.addColorStop(1, 'rgba(58,36,14,0.20)');
  ctx.fillStyle = wg;
  ctx.fillRect(x, y, w, h);
}

export function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const sw = Math.max(0, w);
  const sh = Math.max(0, h);
  const rr = Math.max(0, Math.min(r, sw / 2, sh / 2));
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + sw, y, x + sw, y + sh, rr);
  ctx.arcTo(x + sw, y + sh, x, y + sh, rr);
  ctx.arcTo(x, y + sh, x, y, rr);
  ctx.arcTo(x, y, x + sw, y, rr);
  ctx.closePath();
}

export function setShadow(
  ctx: CanvasRenderingContext2D,
  blur: number,
  ox: number,
  oy: number,
  alpha = 0.26,
  cool = false
) {
  const m = ctx.getTransform();
  const sx = Math.hypot(m.a, m.b) || 1;
  ctx.shadowColor = cool
    ? `rgba(22, 26, 30, ${alpha})`
    : `rgba(38, 26, 16, ${alpha})`;
  ctx.shadowBlur = blur * sx;
  ctx.shadowOffsetX = ox * sx;
  ctx.shadowOffsetY = oy * sx;
}

export function noShadow(ctx: CanvasRenderingContext2D) {
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 0;
}

export function strokeBevelRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  style: RenderStyle
) {
  if (style === 'watercolor') {
    ctx.strokeStyle = '#3C322A';
    ctx.lineWidth = 1.6;
    roundRect(ctx, x, y, w, h, r);
    ctx.stroke();
    return;
  }
  if (style === 'modern_luxe') {
    // Crisp architectural editorial dark-charcoal outline + subtle inner sheen
    ctx.strokeStyle = 'rgba(42, 45, 48, 0.62)';
    ctx.lineWidth = 1.15;
    roundRect(ctx, x, y, w, h, r);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 0.9;
    roundRect(ctx, x + 1.2, y + 1.2, Math.max(0, w - 2.4), Math.max(0, h - 2.4), Math.max(0, r - 1));
    ctx.stroke();
    return;
  }
  ctx.strokeStyle = 'rgba(72, 54, 36, 0.46)';
  ctx.lineWidth = 1.2;
  roundRect(ctx, x, y, w, h, r);
  ctx.stroke();

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 252, 245, 0.65)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(x + r, y + 1.5);
  ctx.lineTo(x + w - r, y + 1.5);
  ctx.moveTo(x + 1.5, y + h - r);
  ctx.lineTo(x + 1.5, y + r);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(58, 42, 26, 0.26)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + r, y + h - 1.5);
  ctx.lineTo(x + w - r, y + h - 1.5);
  ctx.moveTo(x + w - 1.5, y + r);
  ctx.lineTo(x + w - 1.5, y + h - r);
  ctx.stroke();
  ctx.restore();
}

/**
 * 在物件本地座標 (-w/2..-h/2 到 +w/2..+h/2) 中繪製高精細家具（同時支援 2D、縮圖、以及 2.5D 頂面投影！）
 */
/**
 * 2D 黑白 CAD 線圖代理：攔截所有彩色材質填充，轉為純白底＋俐落黑灰建築線條
 */
export function createCadBwContextProxy(
  rawCtx: CanvasRenderingContext2D
): CanvasRenderingContext2D {
  const toMonoStroke = (val: string | CanvasGradient | CanvasPattern): string => {
    if (typeof val !== 'string') return '#222222';
    const m = val.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([0-9.]+)\s*\)/i);
    if (m) {
      const a = parseFloat(m[1]);
      if (a <= 0.05) return 'rgba(0,0,0,0)';
      if (a < 0.4) return 'rgba(0,0,0,0.32)';
      if (a < 0.72) return 'rgba(0,0,0,0.58)';
    }
    return '#1F1F1F';
  };

  return new Proxy(rawCtx, {
    get(target, prop) {
      if (prop === 'fill') {
        return (...args: unknown[]) => {
          target.shadowColor = 'transparent';
          target.shadowBlur = 0;
          target.fillStyle = '#FFFFFF';
          (target.fill as (...a: unknown[]) => void)(...args);
          const prevStroke = target.strokeStyle;
          const prevLw = target.lineWidth;
          target.strokeStyle = '#262626';
          target.lineWidth = Math.min(Math.max(prevLw || 0.9, 0.75), 1.15);
          target.stroke();
          target.strokeStyle = prevStroke;
          target.lineWidth = prevLw;
        };
      }
      if (prop === 'fillRect') {
        return (rx: number, ry: number, rw: number, rh: number) => {
          target.shadowColor = 'transparent';
          target.shadowBlur = 0;
          if (Math.abs(rw) < 4 && Math.abs(rh) < 4) {
            target.fillStyle = '#333333';
            target.fillRect(rx, ry, rw, rh);
            return;
          }
          target.fillStyle = '#FFFFFF';
          target.fillRect(rx, ry, rw, rh);
          const prevStroke = target.strokeStyle;
          const prevLw = target.lineWidth;
          target.strokeStyle = '#262626';
          target.lineWidth = 0.95;
          target.strokeRect(rx, ry, rw, rh);
          target.strokeStyle = prevStroke;
          target.lineWidth = prevLw;
        };
      }
      const value = Reflect.get(target, prop);
      return typeof value === 'function' ? value.bind(target) : value;
    },
    set(target, prop, value) {
      if (prop === 'shadowColor') {
        target.shadowColor = 'transparent';
        return true;
      }
      if (prop === 'shadowBlur') {
        target.shadowBlur = 0;
        return true;
      }
      if (prop === 'fillStyle') {
        target.fillStyle = '#FFFFFF';
        return true;
      }
      if (prop === 'strokeStyle') {
        target.strokeStyle = toMonoStroke(value);
        return true;
      }
      return Reflect.set(target, prop, value);
    },
  });
}

export function drawFurnitureLocal(
  rawCtx: CanvasRenderingContext2D,
  item: Pick<
    FurnitureItem,
    | 'type'
    | 'width'
    | 'depth'
    | 'color'
    | 'shadeColor'
    | 'flipX'
    | 'flipY'
    | 'chairCount'
    | 'chairMaterial'
    | 'chairColorMode'
    | 'chairSeatColor'
    | 'chairBackColor'
    | 'tableMaterial'
    | 'sinkPos'
    | 'stoveBurners'
    | 'doorWidth'
    | 'sofaSeats'
    | 'chaiseWidth'
  >,
  style: RenderStyle,
  withShadow = true
) {
  const ctx = style === 'cad_bw' ? createCadBwContextProxy(rawCtx) : rawCtx;
  if (style === 'cad_bw') withShadow = false;
  const w = Math.max(10, Number.isFinite(item.width) ? item.width : 10);
  const h = Math.max(10, Number.isFinite(item.depth) ? item.depth : 10);
  const x = -w / 2;
  const y = -h / 2;
  const col = item.color;
  const shade = item.shadeColor;

  ctx.save();
  ctx.scale(item.flipX ? -1 : 1, item.flipY ? -1 : 1);

  switch (item.type) {
    case 'bed_double':
    case 'bed_single': {
      const single = item.type === 'bed_single';
      const bedMat: TableMaterial = item.tableMaterial || 'fabric';
      const outlineCol =
        style === 'modern_luxe'
          ? 'rgba(42, 45, 48, 0.68)'
          : 'rgba(62, 54, 46, 0.58)';

      // Helper: draw an organic plump architectural pillow with soft pinched corners & crease lines
      const drawOrganicPillow = (
        px: number,
        py: number,
        pw: number,
        ph: number,
        topCol: string,
        botCol: string,
        creaseAlpha = 0.24
      ) => {
        const bow = Math.min(3.2, ph * 0.11);
        const tracePillow = () => {
          ctx.beginPath();
          ctx.moveTo(px + 3, py + 2);
          ctx.quadraticCurveTo(px + pw * 0.5, py - bow, px + pw - 3, py + 2);
          ctx.quadraticCurveTo(px + pw + bow * 0.7, py + ph * 0.5, px + pw - 2.5, py + ph - 2);
          ctx.quadraticCurveTo(px + pw * 0.5, py + ph + bow, px + 2.5, py + ph - 2);
          ctx.quadraticCurveTo(px - bow * 0.7, py + ph * 0.5, px + 3, py + 2);
          ctx.closePath();
        };

        // Soft contact shadow under pillow
        ctx.save();
        setShadow(ctx, 4.5, 1.2, 2.5, 0.2);
        tracePillow();
        ctx.fillStyle = botCol;
        ctx.fill();
        noShadow(ctx);
        ctx.restore();

        // Plump pillow shading gradient
        ctx.save();
        tracePillow();
        const pg = ctx.createLinearGradient(px, py, px + pw * 0.35, py + ph);
        pg.addColorStop(0, topCol);
        pg.addColorStop(0.65, topCol);
        pg.addColorStop(1, botCol);
        ctx.fillStyle = pg;
        ctx.fill();

        // Crisp architectural outline
        ctx.strokeStyle = outlineCol;
        ctx.lineWidth = 0.95;
        ctx.stroke();

        // Delicate hand-rendered corner pinch creases (like architectural editorial plans)
        ctx.strokeStyle = `rgba(48, 44, 40, ${creaseAlpha})`;
        ctx.lineWidth = 0.75;
        ctx.beginPath();
        // Top-left & top-right corner pinches
        ctx.moveTo(px + 4.5, py + 4);
        ctx.quadraticCurveTo(px + pw * 0.16, py + ph * 0.26, px + pw * 0.22, py + ph * 0.34);
        ctx.moveTo(px + pw - 4.5, py + 4);
        ctx.quadraticCurveTo(px + pw * 0.84, py + ph * 0.26, px + pw * 0.78, py + ph * 0.34);
        // Bottom-left & bottom-right soft fold tucks
        ctx.moveTo(px + 5, py + ph - 4.5);
        ctx.quadraticCurveTo(px + pw * 0.18, py + ph * 0.72, px + pw * 0.26, py + ph * 0.68);
        ctx.moveTo(px + pw - 5, py + ph - 4.5);
        ctx.quadraticCurveTo(px + pw * 0.82, py + ph * 0.72, px + pw * 0.74, py + ph * 0.68);
        ctx.stroke();
        ctx.restore();
      };

      // 1. Clean Bed Frame Base
      if (withShadow) {
        setShadow(
          ctx,
          style === 'watercolor' ? 7 : 16,
          6,
          9,
          style === 'watercolor' ? 0.15 : 0.3
        );
      }
      ctx.fillStyle = style === 'modern_luxe' ? '#D6D3CE' : '#DDD4C8';
      roundRect(ctx, x, y, w, h, 4);
      ctx.fill();
      noShadow(ctx);

      // 2. Sleek Architectural Headboard (no cartoonish dots!)
      const hbH = Math.min(12, Math.max(8, h * 0.062));
      const hbG = ctx.createLinearGradient(x, y, x, y + hbH);
      if (style === 'modern_luxe') {
        hbG.addColorStop(0, '#6B6E71');
        hbG.addColorStop(1, '#4C4F52');
      } else {
        hbG.addColorStop(0, '#A6907A');
        hbG.addColorStop(1, '#846F5A');
      }
      ctx.fillStyle = hbG;
      roundRect(ctx, x, y, w, hbH, 3);
      ctx.fill();
      ctx.strokeStyle = outlineCol;
      ctx.lineWidth = 1;
      ctx.stroke();

      // Subtle headboard upholstered seam line
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + 2.5);
      ctx.lineTo(x + w - 4, y + 2.5);
      ctx.stroke();

      // 3. Fitted Sheet / Mattress Surface
      const matY = y + hbH;
      const matH = h - hbH;
      ctx.fillStyle = '#F6F4EF';
      roundRect(ctx, x + 2.5, matY + 1, w - 5, matH - 3.5, 3);
      ctx.fill();
      ctx.strokeStyle = outlineCol;
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // 4. Two-Row Organic Pillows (Back dark/accent pillows + Front plump white pillows)
      const pCount = single ? 1 : 2;
      const sidePad = single ? Math.max(10, w * 0.12) : Math.max(8, w * 0.055);
      const midGap = single ? 0 : Math.max(5, w * 0.035);
      const pw = (w - sidePad * 2 - midGap * (pCount - 1)) / pCount;
      const backPh = Math.min(24, matH * 0.135);
      const frontPh = Math.min(28, matH * 0.155);

      for (let i = 0; i < pCount; i++) {
        const px = x + sidePad + i * (pw + midGap);
        // Back row: darker accent Euro pillow resting against headboard
        drawOrganicPillow(
          px + 1,
          matY + 3,
          pw - 2,
          backPh,
          shade,
          shade,
          0.32
        );
        // Front row: plump off-white sleeping pillow overlapping slightly in front
        drawOrganicPillow(
          px + pw * 0.04,
          matY + backPh * 0.56,
          pw * 0.92,
          frontPh,
          '#FCFBF9',
          '#E7E4DE',
          0.26
        );
      }

      // 5. Lower Base Comforter / Blanket (Organic draped fabric in user's selected color & material!)
      const lowerTop = matY + matH * 0.34;
      const lowerBot = y + h - 1;
      const traceLowerComforter = () => {
        ctx.beginPath();
        ctx.moveTo(x + 2, lowerTop);
        ctx.lineTo(x + w - 2, lowerTop);
        // Right draped organic edge
        ctx.bezierCurveTo(
          x + w + 1.5,
          lowerTop + (lowerBot - lowerTop) * 0.35,
          x + w - 1.5,
          lowerTop + (lowerBot - lowerTop) * 0.72,
          x + w - 1,
          lowerBot - 3
        );
        // Foot wavy draped hem
        ctx.bezierCurveTo(
          x + w * 0.74,
          lowerBot + 2,
          x + w * 0.32,
          lowerBot - 2.5,
          x + 1,
          lowerBot - 2
        );
        // Left draped organic edge
        ctx.bezierCurveTo(
          x - 1.5,
          lowerTop + (lowerBot - lowerTop) * 0.68,
          x + 1.5,
          lowerTop + (lowerBot - lowerTop) * 0.32,
          x + 2,
          lowerTop
        );
        ctx.closePath();
      };

      ctx.save();
      traceLowerComforter();
      ctx.clip();
      fillTableSurface(ctx, bedMat, col, shade, x - 2, lowerTop, w + 4, lowerBot - lowerTop + 4);
      // Soft lighting & fabric volume gradient
      const lowGrad = ctx.createLinearGradient(x, lowerTop, x + w, lowerBot);
      lowGrad.addColorStop(0, 'rgba(255,255,255,0.16)');
      lowGrad.addColorStop(0.55, 'rgba(0,0,0,0.02)');
      lowGrad.addColorStop(1, 'rgba(20,16,12,0.22)');
      ctx.fillStyle = lowGrad;
      ctx.fillRect(x - 2, lowerTop, w + 4, lowerBot - lowerTop + 4);

      // Subtle architectural fabric fold creases near the foot of the blanket
      ctx.strokeStyle = 'rgba(25, 20, 16, 0.24)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(x + w * 0.14, lowerBot - 16);
      ctx.quadraticCurveTo(x + w * 0.32, lowerBot - 10, x + w * 0.48, lowerBot - 14);
      ctx.moveTo(x + w * 0.56, lowerBot - 9);
      ctx.quadraticCurveTo(x + w * 0.74, lowerBot - 16, x + w * 0.88, lowerBot - 11);
      ctx.stroke();
      ctx.restore();

      // Crisp outline on lower comforter
      ctx.save();
      traceLowerComforter();
      ctx.strokeStyle = outlineCol;
      ctx.lineWidth = 0.95;
      ctx.stroke();
      ctx.restore();

      // 6. Upper Folded White/Cream Duvet Layer (Editorial layered coverlet from reference!)
      const upperTop = matY + matH * 0.27;
      const upperBot = matY + matH * 0.75;
      const traceUpperDuvet = () => {
        ctx.beginPath();
        // Top slightly organic folded cuff edge
        ctx.moveTo(x + 1, upperTop + 2);
        ctx.bezierCurveTo(
          x + w * 0.3,
          upperTop - 2.5,
          x + w * 0.7,
          upperTop + 3,
          x + w - 1,
          upperTop + 1
        );
        // Right natural drape
        ctx.bezierCurveTo(
          x + w + 2.5,
          upperTop + (upperBot - upperTop) * 0.38,
          x + w - 1,
          upperTop + (upperBot - upperTop) * 0.74,
          x + w + 0.5,
          upperBot - 2
        );
        // Bottom soft asymmetric drape wave
        ctx.bezierCurveTo(
          x + w * 0.72,
          upperBot + 3.5,
          x + w * 0.28,
          upperBot - 3,
          x - 0.5,
          upperBot + 1
        );
        // Left natural drape
        ctx.bezierCurveTo(
          x - 2.2,
          upperTop + (upperBot - upperTop) * 0.7,
          x + 1.5,
          upperTop + (upperBot - upperTop) * 0.35,
          x + 1,
          upperTop + 2
        );
        ctx.closePath();
      };

      // Cast subtle layer shadow from upper white duvet onto lower colored comforter
      ctx.save();
      setShadow(ctx, 5, 1, 3.5, 0.2);
      traceUpperDuvet();
      ctx.fillStyle = '#F3F1EC';
      ctx.fill();
      noShadow(ctx);
      ctx.restore();

      // Upper duvet soft linen shading + organic creases
      ctx.save();
      traceUpperDuvet();
      const upGrad = ctx.createLinearGradient(x, upperTop, x + w * 0.85, upperBot);
      upGrad.addColorStop(0, '#FDFCFA');
      upGrad.addColorStop(0.55, '#F3F1EC');
      upGrad.addColorStop(1, '#E3E0D9');
      ctx.fillStyle = upGrad;
      ctx.fill();

      // Subtle architectural fold & corner wrinkle lines
      ctx.strokeStyle = 'rgba(72, 66, 60, 0.22)';
      ctx.lineWidth = 0.85;
      ctx.beginPath();
      // Top fold crease
      ctx.moveTo(x + 6, upperTop + 11);
      ctx.quadraticCurveTo(x + w * 0.45, upperTop + 14.5, x + w - 7, upperTop + 10);
      // Natural diagonal drape folds
      ctx.moveTo(x + w * 0.12, upperTop + (upperBot - upperTop) * 0.48);
      ctx.quadraticCurveTo(
        x + w * 0.28,
        upperTop + (upperBot - upperTop) * 0.56,
        x + w * 0.42,
        upperTop + (upperBot - upperTop) * 0.46
      );
      ctx.moveTo(x + w * 0.62, upperTop + (upperBot - upperTop) * 0.68);
      ctx.quadraticCurveTo(
        x + w * 0.78,
        upperTop + (upperBot - upperTop) * 0.6,
        x + w * 0.9,
        upperTop + (upperBot - upperTop) * 0.72
      );
      ctx.stroke();

      // Crisp outline on upper folded duvet
      ctx.strokeStyle = outlineCol;
      ctx.lineWidth = 0.95;
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'nightstand': {
      const nsMat: TableMaterial = item.tableMaterial || 'wood';
      if (withShadow) setShadow(ctx, 10, 4, 6, 0.24);
      ctx.save();
      roundRect(ctx, x, y, w, h, 5);
      ctx.clip();
      fillTableSurface(ctx, nsMat, col, shade, x, y, w, h);
      ctx.restore();
      noShadow(ctx);
      strokeBevelRect(ctx, x, y, w, h, 5, style);

      // Warm bedside lamp glow
      const glow = ctx.createRadialGradient(0, -2, 2, 0, -2, Math.max(w, h) * 0.72);
      glow.addColorStop(0, 'rgba(255, 224, 150, 0.55)');
      glow.addColorStop(1, 'rgba(255, 224, 150, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -2, Math.max(w, h) * 0.72, 0, Math.PI * 2);
      ctx.fill();

      setShadow(ctx, 5, 1, 2, 0.2);
      ctx.fillStyle = '#FDF7EB';
      ctx.beginPath();
      ctx.arc(0, -2, Math.min(w, h) * 0.28, 0, Math.PI * 2);
      ctx.fill();
      noShadow(ctx);
      ctx.strokeStyle = '#C9A878';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.fillStyle = '#D4AF37';
      ctx.beginPath();
      ctx.arc(0, -2, 2.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'sofa_l': {
      const sofaMat: TableMaterial = item.tableMaterial || 'fabric';
      const defaultChaiseW = Math.round(Math.min(125, Math.max(72, w * 0.38)));
      const chaiseW = Math.max(55, Math.min(w - 36, item.chaiseWidth ?? defaultChaiseW));
      const mainW = Math.max(20, w - chaiseW);
      const chaiseX = x + mainW;
      const autoTotalSeats = w >= 310 ? 5 : w >= 270 ? 4 : 3;
      const totalSeats = Math.max(2, Math.min(6, Math.round(item.sofaSeats ?? autoTotalSeats)));
      const mainSeats = Math.max(1, totalSeats - 1);

      if (withShadow)
        setShadow(
          ctx,
          style === 'studio3d' ? 18 : 7,
          6,
          9,
          style === 'studio3d' ? 0.28 : 0.16
        );
      ctx.save();
      roundRect(ctx, x, y, w, h * 0.54, 10);
      ctx.clip();
      fillTableSurface(ctx, sofaMat, col, shade, x, y, w, h * 0.54);
      ctx.restore();
      ctx.save();
      roundRect(ctx, chaiseX, y, chaiseW, h, 10);
      ctx.clip();
      fillTableSurface(ctx, sofaMat, col, shade, chaiseX, y, chaiseW, h);
      ctx.restore();
      noShadow(ctx);

      const cushions: [number, number, number, number][] = [];
      const mainSeatArea = Math.max(8, mainW - 16);
      const singleMainW = mainSeatArea / mainSeats;
      const mainSeatH = Math.max(4, h * 0.54 - 23);
      for (let i = 0; i < mainSeats; i++) {
        cushions.push([
          x + 16 + i * singleMainW,
          y + 19,
          Math.max(4, singleMainW - 2),
          mainSeatH,
        ]);
      }
      // L-shape short-side (chaise) cushion using independent chaiseW!
      cushions.push([
        chaiseX + 1,
        y + 19,
        Math.max(6, chaiseW - 18),
        Math.max(4, h - 23),
      ]);

      cushions.forEach(([cx, cy, cw, ch]) => {
        const outerR = Math.max(5, Math.max(cw, ch) * 0.75);
        const cg = ctx.createRadialGradient(
          cx + cw * 0.35,
          cy + ch * 0.35,
          Math.min(4, outerR * 0.3),
          cx + cw * 0.5,
          cy + ch * 0.5,
          outerR
        );
        cg.addColorStop(0, 'rgba(255,255,255,0.28)');
        cg.addColorStop(1, 'rgba(72,54,36,0.14)');
        ctx.fillStyle = cg;
        roundRect(ctx, cx, cy, cw, ch, 6);
        ctx.fill();
        strokeBevelRect(ctx, cx, cy, cw, ch, 6, style);
      });

      setShadow(ctx, 5, 1, 3, 0.2);
      ctx.fillStyle = shade;
      roundRect(ctx, x + 2, y + 2, w - 4, 17, 7);
      ctx.fill();
      roundRect(ctx, x + 2, y + 2, 15, h * 0.54 - 4, 7);
      ctx.fill();
      roundRect(ctx, x + w - 17, y + 2, 15, h - 4, 7);
      ctx.fill();
      noShadow(ctx);

      [
        { px: x + 34, py: y + 28, rot: -0.22, pcol: '#B68A65' },
        { px: chaiseX - Math.min(24, mainW * 0.25), py: y + 28, rot: 0.16, pcol: '#78917D' },
        { px: x + w - 34, py: y + 30, rot: -0.26, pcol: '#EAE0D2' },
      ].forEach((p) => {
        ctx.save();
        ctx.translate(p.px, p.py);
        ctx.rotate(p.rot);
        setShadow(ctx, 5, 2, 3, 0.22);
        ctx.fillStyle = p.pcol;
        roundRect(ctx, -14, -9, 28, 18, 6);
        ctx.fill();
        noShadow(ctx);
        ctx.strokeStyle = 'rgba(255,255,255,0.42)';
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();
      });

      strokeBevelRect(ctx, x, y, w, h * 0.54, 10, style);
      strokeBevelRect(ctx, chaiseX, y, chaiseW, h, 10, style);
      break;
    }

    case 'sofa_i': {
      const sofaMat: TableMaterial = item.tableMaterial || 'fabric';
      if (withShadow) setShadow(ctx, 16, 6, 8, 0.28);
      ctx.save();
      roundRect(ctx, x, y, w, h, 10);
      ctx.clip();
      fillTableSurface(ctx, sofaMat, col, shade, x, y, w, h);
      ctx.restore();
      noShadow(ctx);

      const autoSeats = w >= 290 ? 5 : w >= 235 ? 4 : w >= 190 ? 3 : 2;
      const seats = Math.max(1, Math.min(6, Math.round(item.sofaSeats ?? autoSeats)));
      const sw = Math.max(6, (w - 34) / seats);
      const seatH = Math.max(4, h - 23);
      for (let i = 0; i < seats; i++) {
        const sx = x + 17 + i * sw;
        const outerR = Math.max(5, sw * 0.7);
        const cg = ctx.createRadialGradient(
          sx + sw * 0.35,
          y + Math.min(30, h * 0.45),
          Math.min(4, outerR * 0.3),
          sx + sw * 0.5,
          0,
          outerR
        );
        cg.addColorStop(0, 'rgba(255,255,255,0.28)');
        cg.addColorStop(1, 'rgba(72,54,36,0.14)');
        ctx.fillStyle = cg;
        roundRect(ctx, sx, y + 19, Math.max(2, sw - 2), seatH, 6);
        ctx.fill();
        strokeBevelRect(ctx, sx, y + 19, Math.max(2, sw - 2), seatH, 6, style);
      }

      setShadow(ctx, 5, 1, 2, 0.2);
      ctx.fillStyle = shade;
      roundRect(ctx, x + 2, y + 2, w - 4, 17, 7);
      ctx.fill();
      roundRect(ctx, x + 2, y + 2, 15, h - 4, 7);
      ctx.fill();
      roundRect(ctx, x + w - 17, y + 2, 15, h - 4, 7);
      ctx.fill();
      noShadow(ctx);

      [
        { px: x + 36, py: y + 28, rot: -0.2, pcol: '#B68A65' },
        { px: x + w - 36, py: y + 28, rot: 0.22, pcol: '#78917D' },
      ].forEach((p) => {
        ctx.save();
        ctx.translate(p.px, p.py);
        ctx.rotate(p.rot);
        setShadow(ctx, 5, 2, 3, 0.22);
        ctx.fillStyle = p.pcol;
        roundRect(ctx, -14, -9, 28, 18, 6);
        ctx.fill();
        noShadow(ctx);
        ctx.restore();
      });

      strokeBevelRect(ctx, x, y, w, h, 10, style);
      break;
    }

    case 'coffee_table_oval': {
      const ctMat: TableMaterial = item.tableMaterial || 'wood';
      const rx = w / 2;
      const ry = h / 2;
      if (withShadow) setShadow(ctx, 15, 5, 8, ctMat === 'glass' ? 0.18 : 0.28);
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip();
      fillTableSurface(ctx, ctMat, col, shade, -rx, -ry, w, h);
      ctx.restore();
      noShadow(ctx);

      // Refined bevel rim around ellipse
      ctx.strokeStyle =
        ctMat === 'glass'
          ? 'rgba(75, 118, 134, 0.72)'
          : style === 'watercolor'
            ? '#3C322A'
            : 'rgba(72, 54, 36, 0.45)';
      ctx.lineWidth = ctMat === 'glass' ? 1.5 : 1.25;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Subtle inner inset highlight line
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.ellipse(0, 0, Math.max(4, rx - 3.5), Math.max(4, ry - 3.5), 0, 0, Math.PI * 2);
      ctx.stroke();

      // Designer tabletop vignette: art book + ceramic cup
      ctx.save();
      ctx.translate(-rx * 0.28, 2);
      ctx.rotate(-0.14);
      ctx.fillStyle = '#EFE9DD';
      roundRect(ctx, -12, -9, 24, 18, 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(92, 78, 62, 0.42)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(rx * 0.26, -ry * 0.12, Math.min(7, ry * 0.22), 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(110, 96, 82, 0.45)';
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.fillStyle = '#8A623F';
      ctx.beginPath();
      ctx.arc(rx * 0.26, -ry * 0.12, Math.min(4.2, ry * 0.13), 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'tv_wall_mount': {
      // Rear wall-mount bracket arms
      const bW = Math.min(w * 0.44, 52);
      const bH = Math.max(3, h * 0.42);
      ctx.fillStyle = '#52565B';
      roundRect(ctx, -bW / 2, y, bW, bH, 1.5);
      ctx.fill();
      // Ultra-slim flat-screen TV panel
      const panelH = Math.max(4, h * 0.62);
      const panelY = y + h - panelH;
      const tvMat: TableMaterial = item.tableMaterial || 'lacquer';
      ctx.save();
      roundRect(ctx, x, panelY, w, panelH, 2.2);
      ctx.clip();
      fillTableSurface(ctx, tvMat, col, shade, x, panelY, w, panelH);
      // Subtle glossy top-edge bezel sheen
      const sheen = ctx.createLinearGradient(x, panelY, x + w, panelY + panelH);
      sheen.addColorStop(0, 'rgba(255,255,255,0.28)');
      sheen.addColorStop(0.4, 'rgba(255,255,255,0.04)');
      sheen.addColorStop(0.7, 'rgba(255,255,255,0.20)');
      sheen.addColorStop(1, 'rgba(0,0,0,0.22)');
      ctx.fillStyle = sheen;
      ctx.fillRect(x, panelY, w, panelH);
      ctx.restore();

      ctx.strokeStyle = '#1C1F22';
      ctx.lineWidth = 1.1;
      roundRect(ctx, x, panelY, w, panelH, 2.2);
      ctx.stroke();
      // Tiny standby LED dot at center front edge
      ctx.fillStyle = '#38BDF8';
      ctx.beginPath();
      ctx.arc(0, panelY + panelH - 1.2, 1.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'floor_lamp':
    case 'table_lamp': {
      const isFloor = item.type === 'floor_lamp';
      const r = Math.min(w, h) / 2;
      const lampMat: TableMaterial = item.tableMaterial || 'fabric';

      // Soft warm radial ambient lighting glow
      const glowR = r * (isFloor ? 1.38 : 1.32);
      const glow = ctx.createRadialGradient(0, 0, r * 0.2, 0, 0, glowR);
      glow.addColorStop(0, 'rgba(255, 226, 152, 0.56)');
      glow.addColorStop(0.65, 'rgba(255, 226, 152, 0.22)');
      glow.addColorStop(1, 'rgba(255, 226, 152, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 0, glowR, 0, Math.PI * 2);
      ctx.fill();

      // Lamp shade circle
      const shadeR = r * 0.86;
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, shadeR, 0, Math.PI * 2);
      ctx.clip();
      fillTableSurface(ctx, lampMat, col, shade, -shadeR, -shadeR, shadeR * 2, shadeR * 2);
      // Warm inner bulb radiance
      const bulb = ctx.createRadialGradient(0, 0, 1, 0, 0, shadeR);
      bulb.addColorStop(0, 'rgba(255, 248, 220, 0.82)');
      bulb.addColorStop(0.55, 'rgba(255, 232, 176, 0.25)');
      bulb.addColorStop(1, 'rgba(52, 38, 22, 0.16)');
      ctx.fillStyle = bulb;
      ctx.fillRect(-shadeR, -shadeR, shadeR * 2, shadeR * 2);
      ctx.restore();

      // Outer rim + delicate radial shade ribs (for floor lamp) or inner harp ring (for table lamp)
      ctx.strokeStyle = style === 'watercolor' ? '#3C322A' : 'rgba(92, 74, 52, 0.62)';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(0, 0, shadeR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(130, 108, 78, 0.35)';
      ctx.lineWidth = 0.85;
      if (isFloor) {
        // 4 subtle spider-fitter spokes inside floor lamp shade
        for (let a = 0; a < 4; a++) {
          const rad = (a * Math.PI) / 2 + Math.PI / 4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(rad) * 3.5, Math.sin(rad) * 3.5);
          ctx.lineTo(Math.cos(rad) * (shadeR - 1.5), Math.sin(rad) * (shadeR - 1.5));
          ctx.stroke();
        }
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, shadeR * 0.56, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Brass center finial
      ctx.fillStyle = '#C99F54';
      ctx.beginPath();
      ctx.arc(0, 0, isFloor ? 3.2 : 2.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#6E5224';
      ctx.lineWidth = 0.8;
      ctx.stroke();
      break;
    }

    case 'coffee_table': {
      const ctMat: TableMaterial = item.tableMaterial || 'wood';
      if (withShadow) setShadow(ctx, 14, 5, 8, ctMat === 'glass' ? 0.18 : 0.26);
      ctx.save();
      roundRect(ctx, x, y, w, h, 12);
      ctx.clip();
      fillTableSurface(ctx, ctMat, col, shade, x, y, w, h);
      ctx.restore();
      noShadow(ctx);
      if (ctMat === 'glass') {
        ctx.strokeStyle = 'rgba(75, 118, 134, 0.72)';
        ctx.lineWidth = 1.4;
        roundRect(ctx, x, y, w, h, 12);
        ctx.stroke();
      } else {
        strokeBevelRect(ctx, x, y, w, h, 12, style);
      }

      // Art Book + Tray + 2 Latte Cups
      const horiz = w >= h;
      ctx.save();
      ctx.translate(horiz ? -w * 0.22 : 0, horiz ? 0 : -h * 0.22);
      ctx.rotate(-0.1);
      setShadow(ctx, 4, 1, 2, 0.2);
      ctx.fillStyle = '#F7F4EE';
      roundRect(ctx, -14, -10, 28, 20, 2);
      ctx.fill();
      noShadow(ctx);
      ctx.strokeStyle = '#D0C6B8';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, -10);
      ctx.lineTo(0, 10);
      ctx.stroke();
      ctx.fillStyle = '#B89572';
      ctx.fillRect(-10, -6, 7, 8);
      ctx.restore();

      ctx.save();
      ctx.translate(horiz ? w * 0.22 : 0, horiz ? 0 : h * 0.22);
      setShadow(ctx, 4, 1, 2, 0.18);
      ctx.fillStyle = '#ECE6DC';
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(w, h) * 0.28, 0, Math.PI * 2);
      ctx.fill();
      noShadow(ctx);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(-5, -4, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#8A6242';
      ctx.beginPath();
      ctx.arc(-5, -4, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(5.5, 4, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9C7250';
      ctx.beginPath();
      ctx.arc(5.5, 4, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'coffee_table_stone_rect': {
      const ctMat: TableMaterial = item.tableMaterial || 'stone';
      if (withShadow) setShadow(ctx, 14, 5, 8, ctMat === 'glass' ? 0.18 : 0.28);
      ctx.save();
      roundRect(ctx, x, y, w, h, 8);
      ctx.clip();
      fillTableSurface(ctx, ctMat, col, shade, x, y, w, h);
      ctx.restore();
      noShadow(ctx);

      if (ctMat === 'glass') {
        ctx.strokeStyle = 'rgba(75, 118, 134, 0.72)';
        ctx.lineWidth = 1.4;
        roundRect(ctx, x, y, w, h, 8);
        ctx.stroke();
      } else {
        strokeBevelRect(ctx, x, y, w, h, 8, style);
      }

      const horiz = w >= h;
      ctx.save();
      ctx.translate(horiz ? -w * 0.2 : 0, horiz ? 0 : -h * 0.2);
      setShadow(ctx, 4, 1, 2, 0.18);
      ctx.fillStyle = '#FAF8F4';
      roundRect(ctx, -13, -9, 26, 18, 2);
      ctx.fill();
      noShadow(ctx);
      ctx.fillStyle = '#C9A878';
      ctx.fillRect(-9, -5, 7, 7);
      ctx.restore();

      ctx.save();
      ctx.translate(horiz ? w * 0.22 : 0, horiz ? 0 : h * 0.22);
      setShadow(ctx, 4, 1, 2, 0.18);
      ctx.fillStyle = '#D5C3A5';
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(w, h) * 0.24, 0, Math.PI * 2);
      ctx.fill();
      noShadow(ctx);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(0, 0, Math.min(w, h) * 0.14, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      break;
    }

    case 'coffee_table_stone_round': {
      const r = Math.min(w, h) / 2;
      const ctMat: TableMaterial = item.tableMaterial || 'stone';
      if (withShadow) setShadow(ctx, 15, 5, 8, ctMat === 'glass' ? 0.18 : 0.28);
      ctx.save();
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.clip();
      fillTableSurface(ctx, ctMat, col, shade, -r, -r, r * 2, r * 2);
      ctx.restore();
      noShadow(ctx);

      ctx.strokeStyle =
        ctMat === 'glass' ? 'rgba(255,255,255,0.85)' : 'rgba(255,252,245,0.6)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, r - 1.5, Math.PI * 0.8, Math.PI * 1.8);
      ctx.stroke();
      ctx.strokeStyle =
        ctMat === 'glass'
          ? 'rgba(75, 118, 134, 0.72)'
          : style === 'watercolor'
            ? '#3C322A'
            : 'rgba(85,74,62,0.45)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      setShadow(ctx, 4, 1, 2, 0.2);
      ctx.fillStyle = '#FAF8F4';
      ctx.beginPath();
      ctx.arc(-6, -4, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      noShadow(ctx);
      ctx.fillStyle = '#D4B082';
      ctx.beginPath();
      ctx.arc(9, 7, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'tv_console': {
      const tvMat: TableMaterial = item.tableMaterial || 'wood';
      if (withShadow) setShadow(ctx, 12, 4, 7, 0.24);
      ctx.save();
      roundRect(ctx, x, y, w, h, 4);
      ctx.clip();
      fillTableSurface(ctx, tvMat, col, shade, x, y, w, h);
      ctx.restore();
      noShadow(ctx);
      strokeBevelRect(ctx, x, y, w, h, 4, style);

      ctx.strokeStyle = 'rgba(80, 56, 32, 0.28)';
      ctx.lineWidth = 1;
      for (let px = x + w * 0.25; px < x + w * 0.9; px += w * 0.25) {
        ctx.beginPath();
        ctx.moveTo(px, y + 2);
        ctx.lineTo(px, y + h - 2);
        ctx.stroke();
      }
      // Slim TV & Soundbar
      setShadow(ctx, 5, 2, 2, 0.3);
      ctx.fillStyle = '#25282C';
      roundRect(ctx, x + w * 0.14, y + h * 0.2, w * 0.72, 7, 2);
      ctx.fill();
      noShadow(ctx);
      ctx.fillStyle = '#4B5056';
      roundRect(ctx, x + w * 0.3, y + h * 0.62, w * 0.4, 5, 1.5);
      ctx.fill();
      break;
    }

    case 'shoe_cabinet': {
      const sMat: TableMaterial = item.tableMaterial || 'wood';
      if (withShadow) setShadow(ctx, 11, 4, 6, 0.24);
      ctx.save();
      roundRect(ctx, x, y, w, h, 4);
      ctx.clip();
      fillTableSurface(ctx, sMat, col, shade, x, y, w, h);
      ctx.restore();
      noShadow(ctx);
      strokeBevelRect(ctx, x, y, w, h, 4, style);

      // Louvered shoe cabinet door division lines
      const doors = Math.max(2, Math.round(w / 42));
      const dw = w / doors;
      ctx.strokeStyle = 'rgba(80, 56, 32, 0.30)';
      ctx.lineWidth = 1;
      for (let i = 1; i < doors; i++) {
        ctx.beginPath();
        ctx.moveTo(x + i * dw, y + 3);
        ctx.lineTo(x + i * dw, y + h - 3);
        ctx.stroke();
      }
      // Subtle top recess ledge line
      ctx.strokeStyle = 'rgba(255, 252, 245, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + h - 5);
      ctx.lineTo(x + w - 4, y + h - 5);
      ctx.stroke();

      // Entryway tabletop styling: Leather key catch-all tray + Diffuser bottle + Small vase
      ctx.save();
      ctx.translate(x + w * 0.24, 0);
      setShadow(ctx, 3, 1, 2, 0.18);
      ctx.fillStyle = '#B88963';
      roundRect(ctx, -11, -8, 22, 16, 4);
      ctx.fill();
      noShadow(ctx);
      // Key metallic glint inside tray
      ctx.strokeStyle = '#E5D3B3';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(-3, 0, 2.5, 0, Math.PI * 2);
      ctx.moveTo(0, 0);
      ctx.lineTo(6, 0);
      ctx.stroke();
      ctx.restore();

      // Reed diffuser / small decor vase on right side
      ctx.save();
      ctx.translate(x + w * 0.78, 0);
      setShadow(ctx, 3, 1, 2, 0.18);
      ctx.fillStyle = '#FAF8F4';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fill();
      noShadow(ctx);
      ctx.strokeStyle = '#7D6852';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(-6, -7);
      ctx.moveTo(0, 0); ctx.lineTo(5, -7);
      ctx.moveTo(0, 0); ctx.lineTo(7, 4);
      ctx.stroke();
      ctx.restore();
      break;
    }

    case 'cabinet': {
      const cMat: TableMaterial = item.tableMaterial || 'wood';
      if (withShadow) setShadow(ctx, 11, 4, 6, 0.24);
      ctx.save();
      roundRect(ctx, x, y, w, h, 4);
      ctx.clip();
      fillTableSurface(ctx, cMat, col, shade, x, y, w, h);
      ctx.restore();
      noShadow(ctx);
      strokeBevelRect(ctx, x, y, w, h, 4, style);

      // Door panels + subtle recessed pulls
      const doors = Math.max(2, Math.round(w / 45));
      const dw = w / doors;
      ctx.strokeStyle = 'rgba(80, 56, 32, 0.32)';
      ctx.lineWidth = 1;
      for (let i = 1; i < doors; i++) {
        ctx.beginPath();
        ctx.moveTo(x + i * dw, y + 3);
        ctx.lineTo(x + i * dw, y + h - 3);
        ctx.stroke();
      }
      // Top decor tray
      ctx.fillStyle = '#FAF8F4';
      roundRect(ctx, x + w * 0.14, -8, 22, 16, 4);
      ctx.fill();
      ctx.fillStyle = '#7C9481';
      ctx.beginPath();
      ctx.arc(x + w * 0.14 + 11, 0, 4.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'wardrobe': {
      const wMat: TableMaterial = item.tableMaterial || 'wood';
      if (withShadow) setShadow(ctx, 12, 5, 7, 0.24);
      ctx.save();
      roundRect(ctx, x, y, w, h, 4);
      ctx.clip();
      fillTableSurface(ctx, wMat, col, shade, x, y, w, h);
      ctx.restore();
      noShadow(ctx);

      // Clothes hanging rod & colorful garments
      ctx.strokeStyle = '#7E6B56';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x + 6, 0);
      ctx.lineTo(x + w - 6, 0);
      ctx.stroke();

      const gCols = ['#F4EFE6', '#8DA090', '#C4A688', '#899BA8', '#E4D6C4'];
      for (let px = x + 10, i = 0; px < x + w - 9; px += 9, i++) {
        ctx.strokeStyle = gCols[i % gCols.length];
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.moveTo(px, y + 6);
        ctx.lineTo(px + (i % 2 ? 2 : -2), y + h - 6);
        ctx.stroke();
      }
      strokeBevelRect(ctx, x, y, w, h, 4, style);
      break;
    }

    case 'wardrobe_l':
    case 'cabinet_l': {
      const isWardrobe = item.type === 'wardrobe_l';
      const armD = Math.min(isWardrobe ? 58 : 42, w * 0.42, h * 0.48);

      if (withShadow) setShadow(ctx, 13, 5, 7, 0.25);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + armD);
      ctx.lineTo(x + armD, y + armD);
      ctx.lineTo(x + armD, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.save();
      ctx.clip();
      const lMat: TableMaterial = item.tableMaterial || 'wood';
      fillTableSurface(ctx, lMat, col, shade, x, y, w, h);
      ctx.restore();
      noShadow(ctx);

      if (isWardrobe) {
        // Hanging rods along both L arms
        ctx.strokeStyle = '#7E6B56';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(x + armD / 2, y + armD / 2);
        ctx.lineTo(x + w - 7, y + armD / 2);
        ctx.moveTo(x + armD / 2, y + armD / 2);
        ctx.lineTo(x + armD / 2, y + h - 7);
        ctx.stroke();

        const gCols = ['#F4EFE6', '#8DA090', '#C4A688', '#899BA8', '#E4D6C4'];
        for (let px = x + armD + 6, i = 0; px < x + w - 9; px += 9, i++) {
          ctx.strokeStyle = gCols[i % gCols.length];
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(px, y + 6);
          ctx.lineTo(px + (i % 2 ? 2 : -2), y + armD - 6);
          ctx.stroke();
        }
        for (let py = y + armD + 6, i = 0; py < y + h - 9; py += 9, i++) {
          ctx.strokeStyle = gCols[i % gCols.length];
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(x + 6, py);
          ctx.lineTo(x + armD - 6, py + (i % 2 ? 2 : -2));
          ctx.stroke();
        }
      } else {
        // L-Cabinet door seams + corner tabletop decor
        ctx.strokeStyle = 'rgba(80, 56, 32, 0.30)';
        ctx.lineWidth = 1;
        for (let px = x + armD + 45; px < x + w - 15; px += 45) {
          ctx.beginPath();
          ctx.moveTo(px, y + 2);
          ctx.lineTo(px, y + armD - 2);
          ctx.stroke();
        }
        for (let py = y + armD + 45; py < y + h - 15; py += 45) {
          ctx.beginPath();
          ctx.moveTo(x + 2, py);
          ctx.lineTo(x + armD - 2, py);
          ctx.stroke();
        }
        // Small ceramic vase on corner
        ctx.fillStyle = '#FAF8F4';
        ctx.beginPath();
        ctx.arc(x + armD * 0.5, y + armD * 0.5, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#789674';
        ctx.beginPath();
        ctx.arc(x + armD * 0.5 - 1, y + armD * 0.5 - 1, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }

      // Crisp L-shape outer stroke & top-left highlight bevel
      ctx.strokeStyle = style === 'watercolor' ? '#3C322A' : 'rgba(72, 54, 36, 0.52)';
      ctx.lineWidth = style === 'watercolor' ? 1.6 : 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y);
      ctx.lineTo(x + w, y + armD);
      ctx.lineTo(x + armD, y + armD);
      ctx.lineTo(x + armD, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.stroke();

      if (style === 'studio3d') {
        ctx.strokeStyle = 'rgba(255, 252, 245, 0.62)';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(x + 1.5, y + h - 2);
        ctx.lineTo(x + 1.5, y + 1.5);
        ctx.lineTo(x + w - 2, y + 1.5);
        ctx.stroke();
      }
      break;
    }

    case 'dining_set_round': {
      const r = Math.min(w, h) / 2;
      const limits = getDiningChairLimits('dining_set_round', w, h);
      const count = Math.max(
        0,
        Math.min(limits.maxCount, item.chairCount ?? limits.autoCount)
      );
      const mat: TableMaterial = item.tableMaterial || 'wood';
      const angles = Array.from(
        { length: count },
        (_, i) => -Math.PI / 2 + (i / Math.max(1, count)) * Math.PI * 2
      );

      // 1. Chairs underneath table (supports material + single/dual color!)
      const chMat = item.chairMaterial || 'fabric';
      const defaultSeat =
        chMat === 'leather' ? '#B88963' : chMat === 'wood' ? '#C89E70' : '#EAE0D1';
      const chCol = item.chairSeatColor || defaultSeat;
      const chShade =
        chMat === 'leather' ? '#8C603E' : chMat === 'wood' ? '#9B7247' : '#B8A894';
      const chBack =
        item.chairColorMode === 'single'
          ? chCol
          : item.chairBackColor || (style === 'watercolor' ? '#5A432F' : '#9B7249');
      angles.forEach((ang) => {
        ctx.save();
        ctx.rotate(ang);
        ctx.translate(0, -r - 2);
        if (withShadow) setShadow(ctx, 7, 2, 4, 0.24);
        ctx.save();
        roundRect(ctx, -17, -12, 34, 26, 7);
        ctx.clip();
        fillTableSurface(ctx, chMat, chCol, chShade, -17, -12, 34, 26);
        ctx.restore();
        noShadow(ctx);
        strokeBevelRect(ctx, -17, -12, 34, 26, 7, style);
        ctx.strokeStyle = chBack;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 3, 19, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        ctx.restore();
      });

      // 2. Round Tabletop with selectable material (Wood / Stone / Glass / Terrazzo)
      if (withShadow) setShadow(ctx, 16, 6, 9, mat === 'glass' ? 0.18 : 0.3);
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.save();
      ctx.clip();
      fillTableSurface(ctx, mat, col, shade, -r, -r, r * 2, r * 2);
      ctx.restore();
      noShadow(ctx);

      ctx.strokeStyle =
        mat === 'glass' ? 'rgba(255,255,255,0.85)' : 'rgba(255,250,240,0.48)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, r - 1.5, Math.PI * 0.8, Math.PI * 1.8);
      ctx.stroke();
      ctx.strokeStyle =
        mat === 'glass'
          ? 'rgba(75, 118, 134, 0.72)'
          : style === 'watercolor'
            ? '#3C322A'
            : 'rgba(90,64,36,0.48)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();

      // Place settings synced with chair count
      angles.forEach((ang) => {
        ctx.save();
        ctx.rotate(ang);
        ctx.translate(0, -r * 0.64);
        ctx.fillStyle = 'rgba(236, 228, 214, 0.78)';
        roundRect(ctx, -12, -8, 24, 16, 4);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(0, 0, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#D5CEC3';
        ctx.lineWidth = 0.8;
        ctx.stroke();
        ctx.restore();
      });

      setShadow(ctx, 5, 1, 2, 0.22);
      ctx.fillStyle = '#FAF8F4';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.19, 0, Math.PI * 2);
      ctx.fill();
      noShadow(ctx);
      ctx.fillStyle = '#6B9065';
      ctx.beginPath();
      ctx.arc(-2.5, -1.5, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#E0A48F';
      ctx.beginPath();
      ctx.arc(3, 2, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'dining_set_rect': {
      const limits = getDiningChairLimits('dining_set_rect', w, h);
      const count = Math.max(
        0,
        Math.min(limits.maxCount, item.chairCount ?? limits.autoCount)
      );
      const mat: TableMaterial = item.tableMaterial || 'wood';

      // Distribute chairs cleanly across top/bottom long sides first, then left/right heads!
      const longCapacity = limits.maxPerLongSide * 2;
      const longSeats = Math.min(count, longCapacity);
      const topSeats = Math.ceil(longSeats / 2);
      const bottomSeats = Math.floor(longSeats / 2);
      const headSeats = Math.max(0, count - longSeats); // 0, 1, or 2

      const chMatRect = item.chairMaterial || 'fabric';
      const defaultSeatRect =
        chMatRect === 'leather'
          ? '#B88963'
          : chMatRect === 'wood'
            ? '#C89E70'
            : '#EAE0D1';
      const chColRect = item.chairSeatColor || defaultSeatRect;
      const chShadeRect =
        chMatRect === 'leather'
          ? '#8C603E'
          : chMatRect === 'wood'
            ? '#9B7247'
            : '#B8A894';
      const chBackRect =
        item.chairColorMode === 'single'
          ? chColRect
          : item.chairBackColor || '#9B7249';

      const drawTuckedChair = (cx: number, cy: number, rotRad: number) => {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rotRad);
        if (withShadow) setShadow(ctx, 6, 2, 3, 0.22);
        ctx.save();
        roundRect(ctx, -17, -12, 34, 24, 7);
        ctx.clip();
        fillTableSurface(ctx, chMatRect, chColRect, chShadeRect, -17, -12, 34, 24);
        ctx.restore();
        noShadow(ctx);
        strokeBevelRect(ctx, -17, -12, 34, 24, 7, style);
        ctx.strokeStyle = chBackRect;
        ctx.lineWidth = 4.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 2, 18, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        ctx.restore();
      };

      for (let i = 0; i < topSeats; i++) {
        drawTuckedChair(x + ((i + 0.5) / topSeats) * w, -h / 2 - 4, 0);
      }
      for (let i = 0; i < bottomSeats; i++) {
        drawTuckedChair(x + ((i + 0.5) / bottomSeats) * w, h / 2 + 4, Math.PI);
      }
      if (headSeats >= 1) {
        drawTuckedChair(-w / 2 - 4, 0, -Math.PI / 2);
      }
      if (headSeats >= 2) {
        drawTuckedChair(w / 2 + 4, 0, Math.PI / 2);
      }

      // Rectangular Tabletop with selectable material (Wood / Stone / Glass / Terrazzo)
      if (withShadow) setShadow(ctx, 16, 6, 9, mat === 'glass' ? 0.18 : 0.3);
      ctx.save();
      roundRect(ctx, x, y, w, h, 8);
      ctx.clip();
      fillTableSurface(ctx, mat, col, shade, x, y, w, h);
      ctx.restore();
      noShadow(ctx);

      if (mat === 'glass') {
        ctx.strokeStyle = 'rgba(75, 118, 134, 0.72)';
        ctx.lineWidth = 1.5;
        roundRect(ctx, x, y, w, h, 8);
        ctx.stroke();
      } else {
        strokeBevelRect(ctx, x, y, w, h, 8, style);
      }

      // Table runner + plates
      if (mat !== 'glass') {
        ctx.fillStyle = 'rgba(244, 238, 228, 0.70)';
        ctx.fillRect(x + 8, -9, w - 16, 18);
      }
      for (let i = 0; i < topSeats; i++) {
        const cx = x + ((i + 0.5) / topSeats) * w;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(cx, -h * 0.3, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#D5CEC3';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      for (let i = 0; i < bottomSeats; i++) {
        const cx = x + ((i + 0.5) / bottomSeats) * w;
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(cx, h * 0.3, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#D5CEC3';
        ctx.lineWidth = 0.8;
        ctx.stroke();
      }
      ctx.fillStyle = '#FAF8F4';
      ctx.beginPath();
      ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#6B9065';
      ctx.beginPath();
      ctx.arc(-2, -1, 4.2, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'kitchen_counter':
    case 'kitchen_island': {
      const isIsland = item.type === 'kitchen_island';
      const kMat: TableMaterial = item.tableMaterial || 'stone';
      const sinkPos = item.sinkPos ?? (isIsland ? 'center' : 'left');
      const burners = item.stoveBurners ?? (isIsland ? 0 : 2);

      if (withShadow) setShadow(ctx, 14, 5, 7, 0.25);
      ctx.save();
      roundRect(ctx, x, y, w, h, isIsland ? 6 : 3);
      ctx.clip();
      fillTableSurface(ctx, kMat, col, shade, x, y, w, h);
      ctx.restore();
      noShadow(ctx);
      strokeBevelRect(ctx, x, y, w, h, isIsland ? 6 : 3, style);

      // Island seating overhang subtle line along bottom edge
      if (isIsland) {
        ctx.strokeStyle = 'rgba(90, 76, 62, 0.25)';
        ctx.lineWidth = 1;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(x + 8, y + h - 24);
        ctx.lineTo(x + w - 8, y + h - 24);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      const workH = isIsland ? h - 24 : h;
      const workCenterY = y + workH / 2;
      const sinkW = Math.min(62, w * 0.28);
      const sinkH = Math.min(40, workH - 16);

      // 1. Draw Stainless Steel Sink at left / center / right
      if (sinkPos !== 'none') {
        const sinkCx =
          sinkPos === 'left'
            ? x + Math.max(sinkW / 2 + 14, w * 0.22)
            : sinkPos === 'right'
              ? x + w - Math.max(sinkW / 2 + 14, w * 0.22)
              : 0;
        ctx.fillStyle = '#DCE2E6';
        roundRect(ctx, sinkCx - sinkW / 2, workCenterY - sinkH / 2, sinkW, sinkH, 5);
        ctx.fill();
        ctx.strokeStyle = '#89939C';
        ctx.lineWidth = 1.2;
        ctx.stroke();
        // Drain & Faucet
        ctx.fillStyle = '#5C656D';
        ctx.beginPath();
        ctx.arc(sinkCx, workCenterY, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#6C757D';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.moveTo(sinkCx, workCenterY - sinkH / 2 - 4);
        ctx.lineTo(sinkCx, workCenterY - sinkH / 2 + 9);
        ctx.stroke();
      }

      // 2. Draw Gas / IH Stove (1, 2, or 3 burners) automatically avoiding the sink!
      if (burners > 0) {
        const stoveW =
          burners === 1
            ? Math.min(46, w * 0.22)
            : burners === 2
              ? Math.min(76, w * 0.34)
              : Math.min(92, w * 0.4);
        const stoveH = Math.min(42, workH - 14);
        const stoveCx =
          sinkPos === 'right'
            ? x + Math.max(stoveW / 2 + 14, w * 0.24)
            : sinkPos === 'left' || sinkPos === 'center'
              ? x + w - Math.max(stoveW / 2 + 14, w * 0.24)
              : 0;

        ctx.fillStyle = '#2A2E33';
        roundRect(
          ctx,
          stoveCx - stoveW / 2,
          workCenterY - stoveH / 2,
          stoveW,
          stoveH,
          4
        );
        ctx.fill();

        const drawBurner = (bx: number, by: number, br: number) => {
          ctx.strokeStyle = '#A6AFB8';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#4B525A';
          ctx.beginPath();
          ctx.arc(bx, by, br * 0.45, 0, Math.PI * 2);
          ctx.fill();
          // Cross grate
          ctx.strokeStyle = '#CFD6DC';
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(bx - br - 2, by);
          ctx.lineTo(bx + br + 2, by);
          ctx.moveTo(bx, by - br - 2);
          ctx.lineTo(bx, by + br + 2);
          ctx.stroke();
        };

        if (burners === 1) {
          drawBurner(stoveCx, workCenterY, 10);
        } else if (burners === 2) {
          drawBurner(stoveCx - stoveW * 0.24, workCenterY, 9.5);
          drawBurner(stoveCx + stoveW * 0.24, workCenterY, 11);
        } else {
          // 3 burners: 2 large on sides + 1 smaller center-top
          drawBurner(stoveCx - stoveW * 0.28, workCenterY + 3, 10);
          drawBurner(stoveCx + stoveW * 0.28, workCenterY + 3, 10.5);
          drawBurner(stoveCx, workCenterY - 8, 7);
        }
      }
      break;
    }

    case 'chair': {
      const chMat: TableMaterial = item.tableMaterial || 'fabric';
      if (withShadow) setShadow(ctx, 7, 2, 4, 0.24);
      ctx.save();
      roundRect(ctx, x + 4, y + 8, w - 8, h - 12, 8);
      ctx.clip();
      fillTableSurface(ctx, chMat, col, shade, x + 4, y + 8, w - 8, h - 12);
      ctx.restore();
      noShadow(ctx);
      strokeBevelRect(ctx, x + 4, y + 8, w - 8, h - 12, 8, style);

      // Bentwood / Dual-Tone or Single-Tone Backrest along top edge
      const chairBackStroke =
        item.chairColorMode === 'single'
          ? col
          : item.chairBackColor || (style === 'watercolor' ? '#4A3A2C' : shade);
      ctx.strokeStyle = chairBackStroke;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 4, w * 0.45, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();
      break;
    }

    case 'desk': {
      const dMat: TableMaterial = item.tableMaterial || 'wood';
      if (withShadow) setShadow(ctx, 12, 4, 6, dMat === 'glass' ? 0.16 : 0.25);
      ctx.save();
      roundRect(ctx, x, y, w, h, 4);
      ctx.clip();
      fillTableSurface(ctx, dMat, col, shade, x, y, w, h);
      ctx.restore();
      noShadow(ctx);
      if (dMat === 'glass') {
        ctx.strokeStyle = 'rgba(75, 118, 134, 0.72)';
        ctx.lineWidth = 1.4;
        roundRect(ctx, x, y, w, h, 4);
        ctx.stroke();
      } else {
        strokeBevelRect(ctx, x, y, w, h, 4, style);
      }

      // Laptop + Screen + Mousepad
      ctx.fillStyle = '#3C4248';
      roundRect(ctx, -18, -12, 36, 24, 3);
      ctx.fill();
      ctx.fillStyle = '#6C757D';
      ctx.fillRect(-15, -8, 30, 15);
      ctx.fillStyle = '#D8CFC2';
      roundRect(ctx, 26, -6, 18, 22, 3);
      ctx.fill();
      break;
    }

    case 'fridge': {
      const fMat: TableMaterial = item.tableMaterial || 'lacquer';
      if (withShadow) setShadow(ctx, 12, 4, 6, 0.24);
      ctx.save();
      roundRect(ctx, x, y, w, h, 6);
      ctx.clip();
      fillTableSurface(ctx, fMat, col, shade, x, y, w, h);
      ctx.restore();
      noShadow(ctx);
      strokeBevelRect(ctx, x, y, w, h, 6, style);
      ctx.strokeStyle = 'rgba(70,80,90,0.45)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(x + 4, y + h - 10);
      ctx.lineTo(x + w - 4, y + h - 10);
      ctx.stroke();
      ctx.fillStyle = '#6C757D';
      ctx.fillRect(-w * 0.22, y + h - 6, w * 0.44, 3);
      break;
    }

    case 'washer': {
      const waMat: TableMaterial = item.tableMaterial || 'lacquer';
      if (withShadow) setShadow(ctx, 10, 4, 6, 0.24);
      ctx.save();
      roundRect(ctx, x, y, w, h, 6);
      ctx.clip();
      fillTableSurface(ctx, waMat, col, shade, x, y, w, h);
      ctx.restore();
      noShadow(ctx);
      strokeBevelRect(ctx, x, y, w, h, 6, style);
      // Control panel strip
      ctx.fillStyle = 'rgba(90,100,110,0.16)';
      ctx.fillRect(x + 5, y + 5, w - 10, 10);
      // Drum top detail
      ctx.fillStyle = '#5B6770';
      ctx.beginPath();
      ctx.arc(0, 4, Math.min(w, h) * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9FB2C0';
      ctx.beginPath();
      ctx.arc(0, 4, Math.min(w, h) * 0.19, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'car': {
      // High-detail top-down vehicle for garage/parking layout!
      if (withShadow) setShadow(ctx, 20, 8, 12, 0.34);
      const cg = ctx.createLinearGradient(x, y, x, y + h);
      cg.addColorStop(0, '#FFFFFF');
      cg.addColorStop(0.25, col);
      cg.addColorStop(0.8, shade);
      cg.addColorStop(1, '#68737E');
      ctx.fillStyle = cg;
      roundRect(ctx, x, y, w, h, h * 0.28);
      ctx.fill();
      noShadow(ctx);

      // Side mirrors
      ctx.fillStyle = shade;
      roundRect(ctx, x + w * 0.26, y - 9, 16, 10, 4);
      ctx.fill();
      roundRect(ctx, x + w * 0.26, y + h - 1, 16, 10, 4);
      ctx.fill();

      // Windshield (front glass) & Rear glass
      const wg = ctx.createLinearGradient(x + w * 0.22, y, x + w * 0.42, y + h);
      wg.addColorStop(0, '#3C4A56');
      wg.addColorStop(0.5, '#627687');
      wg.addColorStop(1, '#2D3740');
      ctx.fillStyle = wg;
      roundRect(ctx, x + w * 0.22, y + 14, w * 0.2, h - 28, 14);
      ctx.fill();
      roundRect(ctx, x + w * 0.72, y + 16, w * 0.14, h - 32, 12);
      ctx.fill();

      // Cabin roof
      ctx.fillStyle = col;
      roundRect(ctx, x + w * 0.38, y + 18, w * 0.36, h - 36, 12);
      ctx.fill();
      strokeBevelRect(ctx, x + w * 0.38, y + 18, w * 0.36, h - 36, 12, style);

      // Headlights & Taillights
      ctx.fillStyle = '#FFF7D6';
      roundRect(ctx, x + 5, y + 16, 14, 24, 6);
      ctx.fill();
      roundRect(ctx, x + 5, y + h - 40, 14, 24, 6);
      ctx.fill();
      ctx.fillStyle = '#C94A4A';
      roundRect(ctx, x + w - 16, y + 18, 11, 26, 4);
      ctx.fill();
      roundRect(ctx, x + w - 16, y + h - 44, 11, 26, 4);
      ctx.fill();

      ctx.strokeStyle = 'rgba(42, 48, 56, 0.52)';
      ctx.lineWidth = 1.5;
      roundRect(ctx, x, y, w, h, h * 0.28);
      ctx.stroke();
      break;
    }

    case 'rug_rect': {
      ctx.fillStyle = getFabricPattern(ctx, col, shade) || col;
      roundRect(ctx, x, y, w, h, 8);
      ctx.fill();
      ctx.strokeStyle = 'rgba(138, 120, 98, 0.45)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([5, 4]);
      roundRect(ctx, x + 6, y + 6, w - 12, h - 12, 5);
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    }

    case 'rug_round': {
      const r = Math.min(w, h) / 2;
      ctx.fillStyle = getFabricPattern(ctx, col, shade) || col;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(138, 120, 98, 0.45)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(1, r - 7), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      break;
    }

    case 'plant_fiddle':
    case 'plant_monstera': {
      const r = Math.min(w, h) / 2;
      if (withShadow) setShadow(ctx, 10, 4, 5, 0.28);
      ctx.fillStyle = '#D7C4AC';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.5, 0, Math.PI * 2);
      ctx.fill();
      noShadow(ctx);
      ctx.fillStyle = '#564535';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.38, 0, Math.PI * 2);
      ctx.fill();
      const leaves = item.type === 'plant_monstera' ? 7 : 9;
      for (let i = 0; i < leaves; i++) {
        const a = (i / leaves) * Math.PI * 2 + 0.25;
        ctx.save();
        ctx.rotate(a);
        const lg = ctx.createLinearGradient(0, 0, r, 0);
        lg.addColorStop(0, i % 2 === 0 ? shade : col);
        lg.addColorStop(1, i % 2 === 0 ? '#7BA674' : '#95BA8B');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.ellipse(r * 0.46, 0, r * 0.52, r * 0.24, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle =
          style === 'watercolor' ? '#314A2E' : 'rgba(32,56,28,0.34)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(r * 0.1, 0);
        ctx.lineTo(r * 0.82, 0);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'plant_olive': {
      const r = Math.min(w, h) / 2;
      if (withShadow) setShadow(ctx, 11, 4, 6, 0.26);
      ctx.fillStyle = '#DFD5C7';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.46, 0, Math.PI * 2);
      ctx.fill();
      noShadow(ctx);
      ctx.fillStyle = '#5C4B3B';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.35, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * Math.PI * 2 + (i % 2) * 0.14;
        const dist = r * (0.48 + (i % 3) * 0.14);
        ctx.save();
        ctx.rotate(a);
        ctx.strokeStyle = '#6D5B47';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(dist, 0);
        ctx.stroke();
        ctx.fillStyle = i % 2 === 0 ? col : shade;
        ctx.beginPath();
        ctx.ellipse(dist * 0.72, -3, r * 0.24, r * 0.08, -0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(dist * 0.85, 3, r * 0.22, r * 0.08, 0.35, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      break;
    }

    case 'plant_palm': {
      const r = Math.min(w, h) / 2;
      if (withShadow) setShadow(ctx, 12, 5, 6, 0.28);
      ctx.fillStyle = '#C9A882';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      noShadow(ctx);
      ctx.fillStyle = '#544333';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.32, 0, Math.PI * 2);
      ctx.fill();

      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2 + 0.15;
        ctx.save();
        ctx.rotate(a);
        const lg = ctx.createLinearGradient(0, 0, r, 0);
        lg.addColorStop(0, shade);
        lg.addColorStop(1, i % 2 === 0 ? '#87B57E' : col);
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(r * 0.12, 0);
        ctx.quadraticCurveTo(r * 0.55, -r * 0.18, r * 0.98, 0);
        ctx.quadraticCurveTo(r * 0.55, r * 0.18, r * 0.12, 0);
        ctx.fill();
        ctx.strokeStyle = 'rgba(34,58,30,0.35)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(r * 0.12, 0);
        ctx.lineTo(r * 0.92, 0);
        ctx.stroke();
        ctx.restore();
      }
      break;
    }

    case 'plant_cactus': {
      const r = Math.min(w, h) / 2;
      if (withShadow) setShadow(ctx, 10, 4, 5, 0.26);
      ctx.fillStyle = '#C78A68';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, 0, Math.PI * 2);
      ctx.fill();
      noShadow(ctx);
      ctx.fillStyle = '#E5D8C5';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = col;
      ctx.beginPath();
      const ribs = 8;
      for (let i = 0; i < ribs * 2; i++) {
        const a = (i / (ribs * 2)) * Math.PI * 2;
        const rad = i % 2 === 0 ? r * 0.52 : r * 0.34;
        const px = Math.cos(a) * rad;
        const py = Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = shade;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#EAE0B8';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    // =========================================================================
    // 衛浴設備圖塊 (Bathroom & Sanitary Fixtures)
    // =========================================================================
    case 'bath_vanity':
    case 'bath_vanity_double': {
      const d = h;
      const stroke = '#5B646C';
      const isDouble = item.type === 'bath_vanity_double';
      // Countertop body
      ctx.fillStyle = col;
      roundRect(ctx, x, y, w, d, 3);
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Subtle mirror / backsplash ledge at back (y)
      ctx.fillStyle = shade;
      ctx.fillRect(x + 2, y + 1, Math.max(2, w - 4), Math.max(2, Math.min(4, d * 0.08)));

      const drawBasin = (cx: number, bw: number, bd: number) => {
        const rx = Math.max(6, bw / 2);
        const ry = Math.max(5, bd / 2);
        const cy = y + d * 0.56;
        // Ceramic basin rim
        ctx.fillStyle = '#FFFFFF';
        roundRect(ctx, cx - rx, cy - ry, rx * 2, ry * 2, Math.min(rx, ry) * 0.45);
        ctx.fill();
        ctx.strokeStyle = '#9EA4AA';
        ctx.lineWidth = 1.1;
        ctx.stroke();
        // Inner concave shading
        const g = ctx.createRadialGradient(cx, cy + ry * 0.15, 1, cx, cy, Math.max(rx, ry));
        g.addColorStop(0, '#E3E8EC');
        g.addColorStop(0.65, '#F6F8FA');
        g.addColorStop(1, '#CFD6DC');
        ctx.fillStyle = g;
        roundRect(
          ctx,
          cx - rx + 3,
          cy - ry + 3,
          Math.max(4, rx * 2 - 6),
          Math.max(4, ry * 2 - 6),
          Math.min(rx, ry) * 0.35
        );
        ctx.fill();
        // Chrome drain
        ctx.fillStyle = '#7F8891';
        ctx.beginPath();
        ctx.arc(cx, cy + ry * 0.12, Math.max(1.8, Math.min(3, rx * 0.13)), 0, Math.PI * 2);
        ctx.fill();
        // Faucet base + spout
        ctx.fillStyle = '#8F99A2';
        ctx.beginPath();
        ctx.arc(cx, y + Math.max(6, d * 0.17), 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#5F6972';
        ctx.lineWidth = 2.2;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, y + Math.max(6, d * 0.17));
        ctx.lineTo(cx, cy - ry * 0.35);
        ctx.stroke();
      };

      if (isDouble) {
        const bw = Math.min(46, w * 0.36);
        const bd = Math.min(32, d * 0.64);
        drawBasin(x + w * 0.27, bw, bd);
        drawBasin(x + w * 0.73, bw, bd);
      } else {
        const bw = Math.min(50, w * 0.64);
        const bd = Math.min(32, d * 0.64);
        drawBasin(0, bw, bd);
      }
      break;
    }

    case 'bath_toilet': {
      const d = h;
      const stroke = '#5B646C';
      const tankH = Math.max(10, Math.min(20, d * 0.27));
      const tankW = Math.max(16, w * 0.94);
      // Cistern / water tank at back (y)
      ctx.fillStyle = col;
      roundRect(ctx, -tankW / 2, y, tankW, tankH, 4);
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // Dual-flush chrome button
      ctx.fillStyle = '#B4BDC4';
      ctx.beginPath();
      ctx.ellipse(0, y + tankH * 0.45, Math.max(2, tankW * 0.12), Math.max(1.5, tankH * 0.16), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#737D86';
      ctx.lineWidth = 0.8;
      ctx.stroke();

      // Elongated ceramic toilet bowl
      const bowlTop = y + tankH - 3;
      const bowlH = Math.max(16, d - tankH + 3);
      const bowlRx = Math.max(8, w * 0.47);
      const bowlRy = Math.max(10, bowlH * 0.52);
      const bowlCy = bowlTop + bowlH * 0.48;

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.ellipse(0, bowlCy, bowlRx, bowlRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      // Seat ring inner contour
      ctx.fillStyle = '#E8EDF0';
      ctx.beginPath();
      ctx.ellipse(0, bowlCy + 1.5, Math.max(4, bowlRx * 0.68), Math.max(5, bowlRy * 0.68), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#B8C0C7';
      ctx.lineWidth = 0.9;
      ctx.stroke();

      // Water trap sheen
      ctx.fillStyle = 'rgba(170, 208, 224, 0.45)';
      ctx.beginPath();
      ctx.ellipse(0, bowlCy + bowlRy * 0.12, Math.max(2, bowlRx * 0.34), Math.max(2.5, bowlRy * 0.36), 0, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'bath_urinal': {
      const d = h;
      const stroke = '#5B646C';
      // Wall-mounted back plate
      ctx.fillStyle = shade;
      roundRect(ctx, x + 2, y, Math.max(6, w - 4), Math.max(4, d * 0.2), 2);
      ctx.fill();
      // Sculpted D-shaped porcelain body
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x + 3, y + 3);
      ctx.lineTo(x + w - 3, y + 3);
      ctx.quadraticCurveTo(x + w, y + d * 0.96, 0, y + d);
      ctx.quadraticCurveTo(x, y + d * 0.96, x + 3, y + 3);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // Inner cavity
      ctx.fillStyle = '#E6ECEF';
      ctx.beginPath();
      ctx.ellipse(0, y + d * 0.54, Math.max(4, w * 0.3), Math.max(4, d * 0.3), 0, 0, Math.PI * 2);
      ctx.fill();
      // Strainer & chrome flush sensor
      ctx.fillStyle = '#7E8891';
      ctx.beginPath();
      ctx.arc(0, y + d * 0.62, Math.max(1.8, Math.min(3, w * 0.09)), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#9EA8B0';
      roundRect(ctx, -4, y + 2, 8, 4, 1.5);
      ctx.fill();
      break;
    }

    case 'bath_shower_head': {
      const d = h;
      // Wall-mounted mixer bar at back (y)
      ctx.fillStyle = '#9AA4AD';
      roundRect(ctx, x + w * 0.16, y + 1, w * 0.68, Math.max(4, d * 0.2), 2);
      ctx.fill();
      ctx.strokeStyle = '#535D66';
      ctx.lineWidth = 1;
      ctx.stroke();
      // Shower arm extending forward
      ctx.strokeStyle = '#6C7680';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(0, y + d * 0.2);
      ctx.lineTo(0, y + d * 0.56);
      ctx.stroke();
      // Overhead rain-shower head disc
      const hr = Math.max(5, Math.min(w * 0.34, d * 0.38));
      const hcy = y + d * 0.62;
      ctx.fillStyle = '#E7ECEF';
      ctx.beginPath();
      ctx.arc(0, hcy, hr, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4E5861';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      // Spray nozzle rings
      ctx.fillStyle = '#6E7A84';
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * hr * 0.56, hcy + Math.sin(ang) * hr * 0.56, 1.1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(0, hcy, 1.4, 0, Math.PI * 2);
      ctx.fill();
      break;
    }

    case 'bath_shower_swing':
    case 'bath_shower_sliding': {
      const isSwing = item.type === 'bath_shower_swing';
      const glassT = Math.max(4, Math.min(6, h * 0.45));

      // Left & right wall-mount brackets (一字型單排隔間，不框出整個空間、無花灑無落水孔)
      ctx.fillStyle = '#3E474F';
      ctx.fillRect(x, -glassT / 2 - 1.5, 4.5, glassT + 3);
      ctx.fillRect(x + w - 4.5, -glassT / 2 - 1.5, 4.5, glassT + 3);

      if (isSwing) {
        // Wall-hinged frameless glass door (門軸裝在右側牆面，左側固定玻璃可獨立調整長度！)
        const innerW = Math.max(20, w - 9);
        const doorW = Math.min(innerW, Math.max(40, item.doorWidth ?? 65));
        const fixedW = Math.max(0, innerW - doorW);
        const wallHingeX = x + w - 4.5;

        // Left fixed tempered glass panel (independent adjustable length!)
        if (fixedW > 2) {
          ctx.fillStyle = 'rgba(166, 214, 232, 0.68)';
          ctx.strokeStyle = '#2D596E';
          ctx.lineWidth = 1.25;
          ctx.fillRect(x + 4.5, -glassT / 2, fixedW, glassT);
          ctx.strokeRect(x + 4.5, -glassT / 2, fixedW, glassT);
          // Subtle glass meeting-edge magnetic seal strip
          ctx.fillStyle = '#52778A';
          ctx.fillRect(x + 4.5 + fixedW - 1.5, -glassT / 2, 1.5, glassT);
        }

        // Wall-mounted heavy chrome hinge clamp on WALL side (門軸固定於牆面側)
        ctx.fillStyle = '#2D596E';
        ctx.fillRect(wallHingeX - 2.5, -glassT / 2 - 1.2, 5, glassT + 2.4);

        // Outward-opening 90° dashed arc from wall hinge (sweeping between open leaf & fixed glass edge)
        ctx.strokeStyle = 'rgba(42, 108, 134, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.arc(wallHingeX, 0, doorW, Math.PI / 2, Math.PI, false);
        ctx.stroke();
        ctx.setLineDash([]);

        // Open frameless glass door leaf extending outward from WALL hinge
        ctx.fillStyle = 'rgba(154, 212, 234, 0.82)';
        ctx.strokeStyle = '#24586E';
        ctx.lineWidth = 1.25;
        ctx.fillRect(wallHingeX - glassT / 2, 0, glassT, doorW);
        ctx.strokeRect(wallHingeX - glassT / 2, 0, glassT, doorW);
      } else {
        // Linear sliding glass partition: dashed track + fixed left glass + single sliding right glass leaf + arrow
        ctx.strokeStyle = 'rgba(51, 91, 110, 0.52)';
        ctx.lineWidth = 1;
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(x + 4.5, 0);
        ctx.lineTo(x + w - 4.5, 0);
        ctx.stroke();
        ctx.setLineDash([]);

        const innerW = Math.max(20, w - 9);
        const fixedW = innerW * 0.52;
        const slideW = innerW * 0.52;

        // Fixed tempered glass panel (upper track)
        ctx.fillStyle = 'rgba(166, 214, 232, 0.65)';
        ctx.strokeStyle = '#2D596E';
        ctx.lineWidth = 1.2;
        ctx.fillRect(x + 4.5, -glassT * 0.75, fixedW, glassT * 0.85);
        ctx.strokeRect(x + 4.5, -glassT * 0.75, fixedW, glassT * 0.85);

        // Single sliding glass door leaf (lower track, overlapping center)
        const sx = x + w - 4.5 - slideW;
        ctx.fillStyle = 'rgba(136, 204, 230, 0.82)';
        ctx.fillRect(sx, -glassT * 0.05, slideW, glassT * 0.9);
        ctx.strokeRect(sx, -glassT * 0.05, slideW, glassT * 0.9);

        // Directional sliding arrow
        ctx.strokeStyle = '#246D8A';
        ctx.lineWidth = 1.25;
        const ay = glassT + 6;
        const ax1 = x + w * 0.34;
        const ax2 = x + w * 0.76;
        ctx.beginPath();
        ctx.moveTo(ax2, ay);
        ctx.lineTo(ax1, ay);
        ctx.moveTo(ax1 + 6, ay - 3);
        ctx.lineTo(ax1, ay);
        ctx.lineTo(ax1 + 6, ay + 3);
        ctx.stroke();
      }
      break;
    }

    case 'bath_glass_screen': {
      const d = h;
      // Sleek frameless walk-in tempered glass partition panel
      const glassT = Math.max(4, Math.min(8, d * 0.55));
      // Wall U-channel bracket on left end
      ctx.fillStyle = '#3E474F';
      ctx.fillRect(x, -glassT / 2 - 1.5, 5, glassT + 3);
      // Tempered glass panel
      ctx.fillStyle = 'rgba(162, 214, 234, 0.68)';
      ctx.strokeStyle = '#2D596E';
      ctx.lineWidth = 1.3;
      ctx.fillRect(x + 4, -glassT / 2, Math.max(8, w - 4), glassT);
      ctx.strokeRect(x + 4, -glassT / 2, Math.max(8, w - 4), glassT);
      // Center specular highlight line
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + 6, 0);
      ctx.lineTo(x + w - 2, 0);
      ctx.stroke();
      break;
    }

    case 'bath_tub_rect': {
      const d = h;
      const stroke = '#5B646C';
      // Alcove rectangular bathtub
      ctx.fillStyle = col;
      roundRect(ctx, x, y, w, d, 5);
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      // Inner sculpted basin
      const padX = Math.max(6, Math.min(11, w * 0.07));
      const padY = Math.max(6, Math.min(10, d * 0.12));
      const iw = Math.max(12, w - padX * 2);
      const ih = Math.max(12, d - padY * 2);
      const tg = ctx.createLinearGradient(x + padX, 0, x + w - padX, 0);
      tg.addColorStop(0, '#E2E9EE');
      tg.addColorStop(0.25, '#F8FAFB');
      tg.addColorStop(0.75, '#F5F8FA');
      tg.addColorStop(1, '#DCE4EA');
      ctx.fillStyle = tg;
      roundRect(ctx, x + padX, y + padY, iw, ih, Math.min(iw, ih) * 0.28);
      ctx.fill();
      ctx.strokeStyle = '#AEB7BF';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      // Backrest contour on left end
      ctx.strokeStyle = 'rgba(140, 152, 162, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + padX + iw * 0.18, y + padY + 4);
      ctx.lineTo(x + padX + iw * 0.18, y + d - padY - 4);
      ctx.stroke();
      // Chrome drain & filler spout on right end
      ctx.fillStyle = '#7E8891';
      ctx.beginPath();
      ctx.arc(x + w - padX - Math.max(8, iw * 0.12), 0, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5F6972';
      ctx.lineWidth = 2.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x + w - 2, 0);
      ctx.lineTo(x + w - padX - 4, 0);
      ctx.stroke();
      break;
    }

    case 'bath_tub_oval': {
      const d = h;
      const stroke = '#5B646C';
      // Freestanding egg-shaped oval bathtub
      const rx = Math.max(12, w * 0.49);
      const ry = Math.max(10, d * 0.48);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      // Inner porcelain bowl
      const irx = Math.max(8, rx - 7);
      const iry = Math.max(6, ry - 7);
      const og = ctx.createRadialGradient(0, 0, 2, 0, 0, Math.max(irx, iry));
      og.addColorStop(0, '#FFFFFF');
      og.addColorStop(0.7, '#F0F4F7');
      og.addColorStop(1, '#D6DFE5');
      ctx.fillStyle = og;
      ctx.beginPath();
      ctx.ellipse(0, 0, irx, iry, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#B2BBC3';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      // Center chrome drain
      ctx.fillStyle = '#7E8891';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      // Floor-mounted chrome filler faucet on top-center rim
      ctx.fillStyle = '#8F99A2';
      ctx.beginPath();
      ctx.arc(0, -ry - 1, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#5F6972';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -ry - 1);
      ctx.lineTo(0, -iry + 4);
      ctx.stroke();
      break;
    }
  }

  ctx.restore();
}

/**
 * 繪製多段折線「自動圓弧倒角系統邊櫃」
 */
export function drawCurvedCabinet(
  ctx: CanvasRenderingContext2D,
  cab: CurvedCabinetItem,
  style: RenderStyle,
  isSelected = false,
  showShadows = true
) {
  if (cab.points.length < 2) return;
  ctx.save();
  if (showShadows && style !== 'cad_bw') {
    setShadow(
      ctx,
      style === 'watercolor' ? 7 : 15,
      style === 'watercolor' ? 3 : 6,
      style === 'watercolor' ? 4 : 8.5,
      style === 'watercolor' ? 0.16 : 0.34,
      style === 'modern_luxe'
    );
  }

  ctx.lineJoin = cab.cornerRadius > 0 ? 'round' : 'miter';
  ctx.lineCap = 'butt';
  ctx.beginPath();
  ctx.moveTo(cab.points[0].x, cab.points[0].y);
  for (let i = 1; i < cab.points.length - 1; i++) {
    if (cab.cornerRadius > 0) {
      ctx.arcTo(
        cab.points[i].x,
        cab.points[i].y,
        cab.points[i + 1].x,
        cab.points[i + 1].y,
        cab.cornerRadius
      );
    } else {
      ctx.lineTo(cab.points[i].x, cab.points[i].y);
    }
  }
  const last = cab.points[cab.points.length - 1];
  ctx.lineTo(last.x, last.y);

  // Outer border stroke
  ctx.strokeStyle =
    style === 'cad_bw'
      ? '#1F1F1F'
      : style === 'watercolor'
        ? '#3C322A'
        : '#856B50';
  ctx.lineWidth = cab.depth + (style === 'cad_bw' ? 2.4 : 3);
  ctx.stroke();
  noShadow(ctx);

  // Inner wood-textured fill stroke (pure white in cad_bw!)
  ctx.strokeStyle =
    style === 'cad_bw'
      ? '#FFFFFF'
      : getFurnitureWoodPattern(ctx, cab.color) || cab.color;
  ctx.lineWidth = cab.depth;
  ctx.stroke();

  // Subtle top bevel sheen along centerline
  if (style !== 'cad_bw') {
    ctx.strokeStyle = 'rgba(255, 250, 242, 0.26)';
    ctx.lineWidth = Math.max(2, cab.depth * 0.32);
    ctx.stroke();
  }

  // Selection highlight & segment length pills
  if (isSelected) {
    ctx.strokeStyle = '#1E82A0';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);

    for (let i = 0; i < cab.points.length - 1; i++) {
      const a = cab.points[i];
      const b = cab.points[i + 1];
      const len = Math.round(Math.hypot(b.x - a.x, b.y - a.y));
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      drawDimensionBadge(ctx, mx, my, `${len} cm`);
    }
  }
  ctx.restore();
}

export function drawDimensionBadge(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  bg = '#246D8A'
) {
  ctx.save();
  ctx.font = '700 11px "Plus Jakarta Sans", "Noto Sans TC", sans-serif';
  const tw = ctx.measureText(text).width + 12;
  ctx.fillStyle = bg;
  roundRect(ctx, x - tw / 2, y - 9, tw, 18, 9);
  ctx.fill();
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y + 0.5);
  ctx.restore();
}
