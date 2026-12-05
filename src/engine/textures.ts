import type {
  FloorMaterial,
  RenderStyle,
  SurfaceMaterial,
  TileGridSize,
  TileMaterial,
} from '../types/plan';

const woodCache = new Map<string, HTMLCanvasElement>();
const tileCache = new Map<string, HTMLCanvasElement>();
const fabricCache = new Map<string, HTMLCanvasElement>();
const leatherCache = new Map<string, HTMLCanvasElement>();
const velvetCache = new Map<string, HTMLCanvasElement>();
const furnWoodCache = new Map<string, HTMLCanvasElement>();

const TILE_SET = new Set<string>(['marble', 'slate', 'travertine', 'hex', 'white']);

export function getSurfaceTextureCanvas(
  material: SurfaceMaterial,
  style: RenderStyle,
  tileGridSize: TileGridSize = 60
): HTMLCanvasElement {
  if (TILE_SET.has(material)) {
    return getTileTextureCanvas(material as TileMaterial, style, tileGridSize);
  }
  return getFloorTextureCanvas(material as FloorMaterial, style, tileGridSize);
}

function getFloorTones(material: FloorMaterial, style: RenderStyle): string[] {
  if (style === 'modern_luxe') {
    // 參考豪宅沉穩內斂風：低飽和煙燻灰橡木與沉穩胡桃色階
    if (material === 'walnut') return ['#8E7F70', '#827364', '#978879', '#796B5D'];
    if (material === 'ash') return ['#D1C8BE', '#C7BEB4', '#D8D0C6', '#BEB5AB'];
    if (material === 'gray_wood') return ['#A9A8A5', '#9E9D9A', '#B2B1AE', '#959491'];
    return ['#C5B6A4', '#B9A996', '#CEBFAE', '#AE9F8D', '#C0B19F'];
  }
  if (style === 'watercolor') {
    if (material === 'walnut') return ['#D8C1A8', '#CEB59A', '#DFCBB4', '#C7AC8F'];
    if (material === 'ash') return ['#F7F2E8', '#F2EBD9', '#FAF6EE', '#ECE4D3'];
    if (material === 'gray_wood') return ['#E4E2DD', '#DBD9D3', '#EAE8E4', '#D4D1CB'];
    return ['#F3E8D6', '#EFE0C9', '#F6EDE0', '#EAD8BE'];
  }
  switch (material) {
    case 'walnut':
      return ['#B8926E', '#AD8662', '#C19B77', '#A57F5B', '#B48E6A'];
    case 'ash':
      return ['#EFE7DA', '#E9DFCF', '#F3ECE0', '#E3D7C5', '#ECE3D4'];
    case 'gray_wood':
      return ['#D3CFC9', '#CAC6C0', '#DAD6D0', '#C3BFB9', '#CFCBC5'];
    case 'terrazzo':
      return ['#EDE8DF', '#E9E3D9'];
    case 'oak':
    default:
      return ['#E5D2B5', '#DDC7A6', '#EAD9BF', '#D6BE9B', '#E1CCA9'];
  }
}

export function getFloorTextureCanvas(
  material: FloorMaterial,
  style: RenderStyle,
  tileGridSize: TileGridSize = 60
): HTMLCanvasElement {
  const isGridStone =
    material === 'quartz_polished' ||
    material === 'stone_marble' ||
    material === 'stone_travertine' ||
    material === 'stone_slate';
  const key = isGridStone
    ? `${material}_${style}_${tileGridSize}`
    : `${material}_${style}`;
  const cached = woodCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');

  // 0. Pure 2D CAD Black-and-White Linework Style (白底＋細灰線條，無材質色塊填充)
  if (style === 'cad_bw') {
    if (isGridStone) {
      const sz = tileGridSize;
      c.width = sz;
      c.height = sz;
      const g = c.getContext('2d')!;
      g.fillStyle = '#FFFFFF';
      g.fillRect(0, 0, sz, sz);
      g.strokeStyle = 'rgba(0, 0, 0, 0.14)';
      g.lineWidth = 0.85;
      g.strokeRect(0.5, 0.5, sz - 1, sz - 1);
    } else {
      c.width = 160;
      c.height = 120;
      const g = c.getContext('2d')!;
      g.fillStyle = '#FFFFFF';
      g.fillRect(0, 0, 160, 120);
      g.strokeStyle = 'rgba(0, 0, 0, 0.08)';
      g.lineWidth = 0.7;
      for (let y = 0; y < 120; y += 20) {
        g.beginPath();
        g.moveTo(0, y + 0.5);
        g.lineTo(160, y + 0.5);
        g.stroke();
        const jointX = ((y / 20) % 2 === 0 ? 52 : 124) + 0.5;
        g.beginPath();
        g.moveTo(jointX, y);
        g.lineTo(jointX, y + 20);
        g.stroke();
      }
    }
    woodCache.set(key, c);
    return c;
  }

  // 1. Polished Quartz Tile & Stone Slabs (1:1 true cm grid: 30x30 / 60x60 / 90x90 / 120x120!)
  if (isGridStone) {
    const sz = tileGridSize;
    c.width = sz;
    c.height = sz;
    const g = c.getContext('2d')!;

    let bg = '#F4F1EC';
    let veinCol = 'rgba(165, 158, 148, 0.22)';
    let groutCol = 'rgba(148, 142, 134, 0.36)';

    if (material === 'quartz_polished') {
      bg =
        style === 'modern_luxe'
          ? '#DADBDC'
          : style === 'watercolor'
            ? '#F5F4F0'
            : '#F3F1EC';
      veinCol =
        style === 'modern_luxe'
          ? 'rgba(120, 124, 128, 0.22)'
          : 'rgba(200, 196, 188, 0.20)';
      groutCol =
        style === 'modern_luxe'
          ? 'rgba(110, 114, 118, 0.42)'
          : 'rgba(155, 150, 142, 0.38)';
    } else if (material === 'stone_marble') {
      bg =
        style === 'modern_luxe'
          ? '#D8DBDD'
          : style === 'watercolor'
            ? '#EEF3F5'
            : '#F2F1EE';
      veinCol = 'rgba(125, 128, 132, 0.32)';
      groutCol = 'rgba(120, 124, 128, 0.36)';
    } else if (material === 'stone_travertine') {
      bg =
        style === 'modern_luxe'
          ? '#CFCAC2'
          : style === 'watercolor'
            ? '#EFE7DA'
            : '#E7DDD0';
      veinCol = 'rgba(135, 126, 114, 0.28)';
      groutCol = 'rgba(118, 112, 104, 0.38)';
    } else if (material === 'stone_slate') {
      bg =
        style === 'modern_luxe'
          ? '#5A5D60'
          : style === 'watercolor'
            ? '#DCE0E2'
            : '#CBC9C4';
      veinCol =
        style === 'modern_luxe'
          ? 'rgba(255, 255, 255, 0.08)'
          : 'rgba(92, 90, 86, 0.22)';
      groutCol =
        style === 'modern_luxe'
          ? 'rgba(35, 38, 40, 0.55)'
          : 'rgba(95, 92, 88, 0.38)';
    }

    g.fillStyle = bg;
    g.fillRect(0, 0, sz, sz);

    // Subtle polished gloss diagonal sheen for quartz_polished
    if (material === 'quartz_polished' && style === 'studio3d') {
      const gloss = g.createLinearGradient(0, 0, sz, sz);
      gloss.addColorStop(0, 'rgba(255,255,255,0.45)');
      gloss.addColorStop(0.5, 'rgba(255,255,255,0.0)');
      gloss.addColorStop(1, 'rgba(180,175,165,0.12)');
      g.fillStyle = gloss;
      g.fillRect(0, 0, sz, sz);
    }

    // Subtle natural mineral veining
    g.strokeStyle = veinCol;
    g.lineWidth = Math.max(0.9, sz * 0.014);
    g.beginPath();
    g.moveTo(0, sz * 0.24);
    g.bezierCurveTo(sz * 0.32, sz * 0.42, sz * 0.65, sz * 0.14, sz, sz * 0.56);
    g.moveTo(sz * 0.16, sz);
    g.bezierCurveTo(sz * 0.48, sz * 0.68, sz * 0.72, sz * 0.82, sz, sz * 0.22);
    g.stroke();

    // Fine bevel highlight inside tile edge
    if (style === 'studio3d') {
      g.strokeStyle = 'rgba(255,255,255,0.42)';
      g.lineWidth = 0.8;
      g.strokeRect(1, 1, sz - 2, sz - 2);
    }

    // Crisp true-scale grout line
    g.strokeStyle = groutCol;
    g.lineWidth = 0.9;
    g.strokeRect(0, 0, sz, sz);

    woodCache.set(key, c);
    return c;
  }

  // 2. Terrazzo Floor
  if (material === 'terrazzo') {
    c.width = 96;
    c.height = 96;
    const g = c.getContext('2d')!;
    g.fillStyle = style === 'watercolor' ? '#F3EFE7' : '#EDE8DF';
    g.fillRect(0, 0, 96, 96);
    const chips = ['#C8B49A', '#8E9994', '#D7A98C', '#A69D93', '#B8AFA4'];
    for (let i = 0; i < 46; i++) {
      const px = ((i * 37 + 13) % 90) + 3;
      const py = ((i * 53 + 7) % 90) + 3;
      const r = (i % 3) + 1.4;
      g.fillStyle = chips[i % chips.length];
      g.globalAlpha = 0.58;
      g.beginPath();
      g.moveTo(px, py - r);
      g.lineTo(px + r * 1.2, py + r * 0.4);
      g.lineTo(px - r * 0.8, py + r);
      g.closePath();
      g.fill();
    }
    g.globalAlpha = 1;
    woodCache.set(key, c);
    return c;
  }

  // 3. Staggered Plank Wood Floors
  c.width = 160;
  c.height = 96;
  const g = c.getContext('2d')!;
  const tones = getFloorTones(material, style);
  const rows = 6;
  const rh = c.height / rows;

  for (let r = 0; r < rows; r++) {
    const y = r * rh;
    const split = ((r * 59 + 31) % 130) + 15;
    const segs = [0, split, c.width];
    for (let s = 0; s < 2; s++) {
      const x1 = segs[s];
      const x2 = segs[s + 1];
      g.fillStyle = tones[(r * 2 + s) % tones.length];
      g.fillRect(x1, y, x2 - x1, rh);

      g.strokeStyle =
        style === 'studio3d'
          ? 'rgba(95, 65, 35, 0.12)'
          : 'rgba(110, 86, 62, 0.11)';
      g.lineWidth = 0.65;
      for (let k = 2.5; k < rh - 1; k += 3.6) {
        g.beginPath();
        g.moveTo(x1, y + k);
        g.bezierCurveTo(
          x1 + (x2 - x1) * 0.35,
          y + k + 0.9,
          x1 + (x2 - x1) * 0.7,
          y + k - 0.8,
          x2,
          y + k
        );
        g.stroke();
      }
      if (style === 'studio3d') {
        g.fillStyle = 'rgba(255,255,255,0.22)';
        g.fillRect(x1, y + 0.5, x2 - x1, 0.9);
      }
      g.strokeStyle =
        style === 'studio3d'
          ? 'rgba(98, 72, 44, 0.24)'
          : 'rgba(118, 96, 72, 0.20)';
      g.lineWidth = 0.7;
      g.strokeRect(x1, y, x2 - x1, rh);
    }
  }

  woodCache.set(key, c);
  return c;
}

export function getTileTextureCanvas(
  material: TileMaterial,
  style: RenderStyle,
  tileGridSize: TileGridSize = 60
): HTMLCanvasElement {
  const key = `${material}_${style}_${tileGridSize}`;
  const cached = tileCache.get(key);
  if (cached) return cached;

  const c = document.createElement('canvas');

  if (style === 'cad_bw') {
    if (material === 'hex') {
      c.width = 80;
      c.height = 80;
      const g = c.getContext('2d')!;
      g.fillStyle = '#FFFFFF';
      g.fillRect(0, 0, 80, 80);
      g.strokeStyle = 'rgba(0, 0, 0, 0.18)';
      g.lineWidth = 0.85;
      const r = 13;
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 4; col++) {
          const cx = col * 24 + (row % 2) * 12;
          const cy = row * 20;
          g.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = (Math.PI / 3) * i + Math.PI / 6;
            const px = cx + Math.cos(a) * r;
            const py = cy + Math.sin(a) * r;
            if (i === 0) g.moveTo(px, py);
            else g.lineTo(px, py);
          }
          g.closePath();
          g.stroke();
        }
      }
      tileCache.set(key, c);
      return c;
    }
    const sz = Math.max(30, tileGridSize);
    c.width = sz;
    c.height = sz;
    const g = c.getContext('2d')!;
    g.fillStyle = '#FFFFFF';
    g.fillRect(0, 0, sz, sz);
    g.strokeStyle = 'rgba(0, 0, 0, 0.18)';
    g.lineWidth = 0.85;
    g.strokeRect(0.5, 0.5, sz - 1, sz - 1);
    tileCache.set(key, c);
    return c;
  }

  if (material === 'hex') {
    c.width = 80;
    c.height = 80;
    const g = c.getContext('2d')!;
    g.fillStyle = style === 'watercolor' ? '#EBF1F2' : '#ECE9E3';
    g.fillRect(0, 0, 80, 80);
    g.strokeStyle = 'rgba(128, 122, 114, 0.36)';
    g.lineWidth = 0.9;
    const r = 13;
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 4; col++) {
        const cx = col * 24 + (row % 2) * 12;
        const cy = row * 20;
        g.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = (Math.PI / 3) * i + Math.PI / 6;
          const px = cx + Math.cos(a) * r;
          const py = cy + Math.sin(a) * r;
          if (i === 0) g.moveTo(px, py);
          else g.lineTo(px, py);
        }
        g.closePath();
        g.stroke();
      }
    }
    tileCache.set(key, c);
    return c;
  }

  const sz = Math.max(30, tileGridSize);
  c.width = sz;
  c.height = sz;
  const g = c.getContext('2d')!;

  let bg = '#F2F0EB';
  if (style === 'modern_luxe') {
    bg =
      material === 'slate'
        ? '#55585B'
        : material === 'travertine'
          ? '#CFCAC2'
          : '#D7DADC';
  } else if (style === 'watercolor') bg = '#E7F0F3';
  else if (material === 'slate') bg = '#D3D1CC';
  else if (material === 'travertine') bg = '#E7DDD0';
  else if (material === 'white') bg = '#FBFBF9';

  g.fillStyle = bg;
  g.fillRect(0, 0, sz, sz);

  if (material !== 'white') {
    g.strokeStyle =
      style === 'studio3d'
        ? 'rgba(130,124,116,0.26)'
        : 'rgba(115,142,158,0.24)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(0, sz * 0.25);
    g.bezierCurveTo(sz * 0.28, sz * 0.42, sz * 0.58, sz * 0.15, sz, sz * 0.52);
    g.moveTo(sz * 0.12, sz);
    g.bezierCurveTo(sz * 0.4, sz * 0.7, sz * 0.7, sz * 0.82, sz, sz * 0.18);
    g.stroke();
  }

  g.strokeStyle = 'rgba(128,122,114,0.34)';
  g.lineWidth = 0.9;
  g.strokeRect(0, 0, sz, sz);

  tileCache.set(key, c);
  return c;
}

export function getFabricPattern(
  ctx: CanvasRenderingContext2D,
  baseHex: string,
  shadeHex: string
): CanvasPattern | null {
  const key = `${baseHex}_${shadeHex}`;
  let c = fabricCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = 16;
    c.height = 16;
    const g = c.getContext('2d')!;
    g.fillStyle = baseHex;
    g.fillRect(0, 0, 16, 16);

    // Crisp woven linen warp & weft crosshatch texture
    g.strokeStyle = 'rgba(255,255,255,0.28)';
    g.lineWidth = 0.85;
    for (let i = 2; i < 16; i += 4) {
      g.beginPath();
      g.moveTo(0, i);
      g.lineTo(16, i);
      g.moveTo(i, 0);
      g.lineTo(i, 16);
      g.stroke();
    }
    g.strokeStyle = shadeHex;
    g.globalAlpha = 0.28;
    g.lineWidth = 0.75;
    for (let i = 0; i < 16; i += 4) {
      g.beginPath();
      g.moveTo(0, i);
      g.lineTo(16, i);
      g.moveTo(i, 0);
      g.lineTo(i, 16);
      g.stroke();
    }
    // Subtle slub threads for tactile linen feel
    g.fillStyle = shadeHex;
    g.globalAlpha = 0.22;
    g.fillRect(2, 2, 3, 1);
    g.fillRect(10, 10, 3, 1);
    g.globalAlpha = 1;
    fabricCache.set(key, c);
  }
  return ctx.createPattern(c, 'repeat');
}

/**
 * 真皮皮革紋理：細緻荔枝紋／天然皮紋網格＋柔光反光點（與亞麻布完全不同！）
 */
export function getLeatherPattern(
  ctx: CanvasRenderingContext2D,
  baseHex: string,
  shadeHex: string
): CanvasPattern | null {
  const key = `${baseHex}_${shadeHex}`;
  let c = leatherCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = 28;
    c.height = 28;
    const g = c.getContext('2d')!;
    g.fillStyle = baseHex;
    g.fillRect(0, 0, 28, 28);

    // Organic pebbled leather grain cells
    const pts = [
      [4, 5, 3.2], [12, 4, 2.8], [21, 6, 3.4],
      [7, 13, 3.0], [16, 12, 3.5], [25, 14, 2.8],
      [3, 22, 3.3], [12, 21, 3.1], [20, 23, 3.2],
    ];
    pts.forEach(([px, py, r]) => {
      g.fillStyle = 'rgba(255, 250, 242, 0.16)';
      g.beginPath();
      g.arc(px - 0.6, py - 0.6, r * 0.68, 0, Math.PI * 2);
      g.fill();

      g.strokeStyle = shadeHex;
      g.globalAlpha = 0.34;
      g.lineWidth = 0.7;
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      g.stroke();
    });
    // Fine natural leather crease lines
    g.strokeStyle = shadeHex;
    g.globalAlpha = 0.22;
    g.lineWidth = 0.6;
    g.beginPath();
    g.moveTo(0, 9);
    g.quadraticCurveTo(14, 12, 28, 8);
    g.moveTo(9, 0);
    g.quadraticCurveTo(11, 14, 8, 28);
    g.stroke();
    g.globalAlpha = 1;
    leatherCache.set(key, c);
  }
  return ctx.createPattern(c, 'repeat');
}

/**
 * 柔光絲絨紋理：細緻絨毛刷光條紋＋天鵝絨雙色光澤（與亞麻布、真皮一眼區分！）
 */
export function getVelvetPattern(
  ctx: CanvasRenderingContext2D,
  baseHex: string,
  shadeHex: string
): CanvasPattern | null {
  const key = `${baseHex}_${shadeHex}`;
  let c = velvetCache.get(key);
  if (!c) {
    c = document.createElement('canvas');
    c.width = 36;
    c.height = 36;
    const g = c.getContext('2d')!;
    g.fillStyle = baseHex;
    g.fillRect(0, 0, 36, 36);

    // Soft brushed velvet nap waves (iridescent plush sheen)
    const sheen = g.createLinearGradient(0, 0, 36, 36);
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.26)');
    sheen.addColorStop(0.32, 'rgba(255, 255, 255, 0.02)');
    sheen.addColorStop(0.58, 'rgba(255, 255, 255, 0.22)');
    sheen.addColorStop(0.85, 'rgba(20, 14, 10, 0.14)');
    sheen.addColorStop(1, 'rgba(255, 255, 255, 0.18)');
    g.fillStyle = sheen;
    g.fillRect(0, 0, 36, 36);

    // Fine directional plush micro-fibers
    g.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    g.lineWidth = 0.6;
    for (let y = 1; y < 36; y += 2.5) {
      g.beginPath();
      g.moveTo(0, y);
      g.quadraticCurveTo(18, y + (y % 5 === 0 ? 1.6 : -1.2), 36, y);
      g.stroke();
    }
    g.strokeStyle = shadeHex;
    g.globalAlpha = 0.18;
    for (let y = 2.2; y < 36; y += 3.5) {
      g.beginPath();
      g.moveTo(0, y);
      g.quadraticCurveTo(18, y - 1.4, 36, y + 0.5);
      g.stroke();
    }
    g.globalAlpha = 1;
    velvetCache.set(key, c);
  }
  return ctx.createPattern(c, 'repeat');
}

export function getFurnitureWoodPattern(
  ctx: CanvasRenderingContext2D,
  baseHex: string
): CanvasPattern | null {
  let c = furnWoodCache.get(baseHex);
  if (!c) {
    c = document.createElement('canvas');
    c.width = 56;
    c.height = 28;
    const g = c.getContext('2d')!;
    g.fillStyle = baseHex;
    g.fillRect(0, 0, 56, 28);
    g.strokeStyle = 'rgba(85, 55, 25, 0.16)';
    g.lineWidth = 0.8;
    for (let y = 3; y < 28; y += 4) {
      g.beginPath();
      g.moveTo(0, y);
      g.quadraticCurveTo(28, y + 1.2, 56, y - 0.6);
      g.stroke();
    }
    furnWoodCache.set(baseHex, c);
  }
  return ctx.createPattern(c, 'repeat');
}
