import type {
  ArchDoor,
  CadVectorUnderlay,
  CurvedCabinetItem,
  CustomFloorPatch,
  CustomInkLayer,
  DimensionLineItem,
  FloorMaterial,
  FurnitureItem,
  RenderStyle,
  SurfaceMaterial,
  TextAnnotation,
  TileGridSize,
  TileMaterial,
  UnitPreset,
  ViewMode,
} from '../types/plan';
import { render2DScene, renderIsoScene } from './drawArch';

export type PngResolutionPreset = '2k' | '4k' | '6k';

export const PNG_PRESETS: Record<
  PngResolutionPreset,
  { label: string; desc: string; width: number; height: number }
> = {
  '2k': {
    label: '2K 標準提案 (150 DPI)',
    desc: '2480 × 1754 px・適合 LINE 傳送與螢幕簡報',
    width: 2480,
    height: 1754,
  },
  '4k': {
    label: '4K 印刷等級 (300 DPI A3)',
    desc: '4960 × 3508 px・專業彩色提案與印刷銳利無鋸齒',
    width: 4960,
    height: 3508,
  },
  '6k': {
    label: '6K 超大展板等級',
    desc: '6400 × 4520 px・大型輸出與細節裁切首選 (桌機推薦)',
    width: 6400,
    height: 4520,
  },
};

export interface ExportSceneState {
  projectName: string;
  unit: UnitPreset;
  viewMode: ViewMode;
  isoQuarter: number;
  floorMat: FloorMaterial;
  tileMat: TileMaterial;
  floorGridSize?: TileGridSize;
  tileGridSize?: TileGridSize;
  roomMaterials: Record<string, SurfaceMaterial>;
  customPatches: CustomFloorPatch[];
  furniture: FurnitureItem[];
  curvedCabinets: CurvedCabinetItem[];
  textAnnotations: TextAnnotation[];
  dimLines: DimensionLineItem[];
  doors: ArchDoor[];
  showDims: boolean;
  showShadows?: boolean;
  customInk: CustomInkLayer | null;
  vectorUnderlay?: CadVectorUnderlay | null;
  inkImageCache: Map<string, HTMLImageElement>;
}

/**
 * 共用離屏輸出畫布渲染器（自動隱藏選取虛線框、啟用無縫一體化融合牆體 seamlessWalls: true、附加專業標題圖框）
 */
function renderExportCanvas(
  state: ExportSceneState,
  width: number,
  height: number,
  badgeLabel: string
): HTMLCanvasElement | null {
  const off = document.createElement('canvas');
  off.width = width;
  off.height = height;
  const ctx = off.getContext('2d');
  if (!ctx) return null;

  const footerH = Math.round(height * 0.055);
  const drawH = height - footerH;

  if (state.viewMode === 'iso') {
    renderIsoScene({
      ctx,
      canvasW: width,
      canvasH: drawH,
      unit: state.unit,
      floorMat: state.floorMat,
      tileMat: state.tileMat,
      floorGridSize: state.floorGridSize,
      tileGridSize: state.tileGridSize,
      roomMaterials: state.roomMaterials,
      customPatches: state.customPatches,
      furniture: state.furniture,
      isoQuarter: state.isoQuarter,
      zoom: 1,
      panX: 0,
      panY: 0,
    });
  } else {
    const style: RenderStyle = state.viewMode;
    render2DScene({
      ctx,
      canvasW: width,
      canvasH: drawH,
      unit: state.unit,
      style,
      floorMat: state.floorMat,
      tileMat: state.tileMat,
      floorGridSize: state.floorGridSize,
      tileGridSize: state.tileGridSize,
      roomMaterials: state.roomMaterials,
      customPatches: state.customPatches,
      draftPatch: null,
      furniture: state.furniture,
      curvedCabinets: state.curvedCabinets,
      textAnnotations: state.textAnnotations,
      dimLines: state.dimLines,
      doors: state.doors,
      snapGuides: [],
      osnapPoint: null,
      hoverWorldPt: null,
      selectedId: null, // 乾淨輸出，隱藏所有選取框！
      showDims: state.showDims,
      showShadows: state.showShadows ?? true,
      seamlessWalls: true, // 無縫一體化牆體融合，消除接合塊狀感！
      zoom: 1,
      panX: 0,
      panY: 0,
      customInk: state.customInk,
      vectorUnderlay: state.vectorUnderlay ?? null,
      inkImageCache: state.inkImageCache,
      draftPolyline: [],
      measurePts: [],
      calibratePts: [],
      warnings: [],
      showClearance: false,
    });
  }

  // Clean Architectural Title Strip at Bottom
  ctx.fillStyle = '#FAF8F4';
  ctx.fillRect(0, drawH, width, footerH);
  ctx.strokeStyle = '#DDD5C7';
  ctx.lineWidth = Math.max(2, width * 0.0008);
  ctx.beginPath();
  ctx.moveTo(0, drawH);
  ctx.lineTo(width, drawH);
  ctx.stroke();

  const padX = Math.round(width * 0.028);
  const cy = drawH + footerH / 2;
  const titleSize = Math.round(footerH * 0.38);
  const subSize = Math.round(footerH * 0.25);

  ctx.fillStyle = '#26201B';
  ctx.font = `700 ${titleSize}px "Plus Jakarta Sans", "Noto Sans TC", sans-serif`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText(`${state.projectName}  ｜  ${state.unit.pingSummary}`, padX, cy);

  ctx.fillStyle = '#7D6E5F';
  ctx.font = `500 ${subSize}px "Plus Jakarta Sans", "Noto Sans TC", sans-serif`;
  ctx.textAlign = 'right';
  ctx.fillText(
    `PlanFlow Studio  •  CNS 1:1 (cm)  •  ${badgeLabel}`,
    width - padX,
    cy
  );

  return off;
}

/**
 * 產生匯出中心用的「全局無縫融合預覽圖」（即時檢視牆線一體融合後的實際成品）
 */
export function renderExportPreviewDataUrl(
  state: ExportSceneState,
  preset: PngResolutionPreset = '4k'
): string | null {
  // High-res 2000px preview so zooming in 300%-400% inside ExportModal stays razor-sharp!
  const off = renderExportCanvas(state, 2000, 1414, preset.toUpperCase());
  if (!off) return null;
  return off.toDataURL('image/png', 0.94);
}

/**
 * 離屏高解析 PNG 匯出（自動隱藏選取虛線框、無縫一體化牆線，加上專業底部建築標題列）
 */
export function exportHighResPng(
  state: ExportSceneState,
  preset: PngResolutionPreset
) {
  const { width, height } = PNG_PRESETS[preset];
  const off = renderExportCanvas(state, width, height, preset.toUpperCase());
  if (!off) return;

  off.toBlob(
    (blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${state.projectName || 'PlanFlow'}-${preset.toUpperCase()}.png`;
      a.click();
      URL.revokeObjectURL(url);
    },
    'image/png',
    1.0
  );
}

function escXml(str: string) {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * 匯出 Adobe Illustrator 專用「分層純向量 SVG」：
 * 拖進 Adobe Illustrator 100% 原生開啟，保留 6 個獨立可編輯圖層（牆體、門窗、家具、尺寸線、文字、地板分區），無限放大不失真！
 */
export function exportLayeredSvg(state: ExportSceneState) {
  const { unit, furniture, curvedCabinets, textAnnotations, dimLines, doors, customPatches } =
    state;
  const pad = 90;
  const vw = unit.W + pad * 2;
  const vh = unit.H + pad * 2 + 48;

  const lines: string[] = [];
  lines.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  lines.push(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vw} ${vh}" width="${vw}mm" height="${vh}mm">`
  );
  lines.push(`  <title>${escXml(state.projectName)} - PlanFlow Studio Vector</title>`);
  lines.push(`  <rect x="0" y="0" width="${vw}" height="${vh}" fill="#FAF8F4" />`);
  lines.push(`  <g transform="translate(${pad}, ${pad})">`);

  // Layer 1: Floor Zones
  lines.push(`    <g id="01_地板分區">`);
  if (unit.id !== 'CUSTOM') {
    lines.push(
      `      <rect x="${unit.interior.x}" y="${unit.interior.y}" width="${unit.interior.w}" height="${unit.interior.h}" fill="#E6D5BA" stroke="none" />`
    );
    if (unit.balcony) {
      lines.push(
        `      <rect x="${unit.balcony.x}" y="${unit.balcony.y}" width="${unit.balcony.w}" height="${unit.balcony.h}" fill="#D8C6AA" />`
      );
    }
    unit.roomZones.forEach((rz) => {
      const mat = state.roomMaterials[rz.id] || rz.defaultMaterial;
      const isTile = ['marble', 'slate', 'travertine', 'hex', 'white'].includes(mat);
      const fill = isTile ? '#EFECE6' : '#E5D2B5';
      lines.push(
        `      <rect id="${escXml(rz.name)}" x="${rz.x}" y="${rz.y}" width="${rz.w}" height="${rz.h}" fill="${fill}" stroke="#C9BCA8" stroke-width="0.6" />`
      );
    });
  }
  customPatches.forEach((p) => {
    lines.push(
      `      <rect x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" fill="#E7DDD0" stroke="#9C8F7E" stroke-width="0.8" />`
    );
  });
  lines.push(`    </g>`);

  // Layer 2: Walls, Columns, Pipe Shafts
  lines.push(`    <g id="02_建築牆體與結構柱">`);
  unit.walls.forEach((w) => {
    lines.push(
      `      <rect x="${w.x}" y="${w.y}" width="${w.w}" height="${w.h}" fill="#4A423B" stroke="#2B2520" stroke-width="0.8" />`
    );
  });
  unit.columns.forEach((c) => {
    lines.push(
      `      <rect x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" fill="#2F2A26" />`
    );
  });
  unit.shafts.forEach((s) => {
    lines.push(
      `      <rect x="${s.x}" y="${s.y}" width="${s.w}" height="${s.h}" fill="#E6E1D8" stroke="#5B534B" stroke-width="1.2" />`
    );
    lines.push(
      `      <line x1="${s.x}" y1="${s.y}" x2="${s.x + s.w}" y2="${s.y + s.h}" stroke="#5B534B" stroke-width="1" />`
    );
    lines.push(
      `      <line x1="${s.x + s.w}" y1="${s.y}" x2="${s.x}" y2="${s.y + s.h}" stroke="#5B534B" stroke-width="1" />`
    );
  });
  lines.push(`    </g>`);

  // Layer 3: Doors & Windows
  lines.push(`    <g id="03_門窗開口">`);
  if (unit.slidingDoor) {
    const sd = unit.slidingDoor;
    lines.push(
      `      <rect x="${sd.x}" y="${sd.y}" width="${sd.w}" height="${sd.t}" fill="#DCE9EE" stroke="#4B6B7A" stroke-width="1.2" />`
    );
  }
  unit.windows.forEach((win) => {
    const w = win.horiz ? win.x2 - win.x1 : win.t;
    const h = win.horiz ? win.t : win.y2 - win.y1;
    lines.push(
      `      <rect x="${win.x1}" y="${win.y1}" width="${w}" height="${h}" fill="#DCE9EE" stroke="#4B6B7A" stroke-width="1.2" />`
    );
  });
  doors.forEach((d) => {
    const r = d.w - 4;
    const rad1 = (d.startDeg * Math.PI) / 180;
    const rad2 = (d.endDeg * Math.PI) / 180;
    const sx = d.hx + Math.cos(rad1) * r;
    const sy = d.hy + Math.sin(rad1) * r;
    const ex = d.hx + Math.cos(rad2) * r;
    const ey = d.hy + Math.sin(rad2) * r;
    const sweepFlag = d.ccw ? 0 : 1;
    lines.push(
      `      <path d="M ${sx.toFixed(1)} ${sy.toFixed(1)} A ${r} ${r} 0 0 ${sweepFlag} ${ex.toFixed(1)} ${ey.toFixed(1)}" fill="none" stroke="#6E5D4C" stroke-width="1.2" stroke-dasharray="5 4" />`
    );
    lines.push(
      `      <line x1="${d.hx}" y1="${d.hy}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="#6B4E2E" stroke-width="4.5" stroke-linecap="round" />`
    );
  });
  lines.push(`    </g>`);

  // Layer 4: Furniture & Curved/L Cabinets
  lines.push(`    <g id="04_系統櫃與家具配置">`);
  curvedCabinets.forEach((cab) => {
    if (cab.points.length < 2) return;
    const pts = cab.points.map((p) => `${p.x},${p.y}`).join(' ');
    lines.push(
      `      <polyline points="${pts}" fill="none" stroke="${cab.color}" stroke-width="${cab.depth}" stroke-linejoin="${cab.cornerRadius > 0 ? 'round' : 'miter'}" />`
    );
    lines.push(
      `      <polyline points="${pts}" fill="none" stroke="#6E5840" stroke-width="1.2" />`
    );
  });
  furniture.forEach((f) => {
    const isRound =
      f.type === 'dining_set_round' ||
      f.type === 'coffee_table_stone_round' ||
      f.type === 'rug_round' ||
      f.type.startsWith('plant_');
    lines.push(
      `      <g id="${escXml(f.label)}" transform="translate(${f.x}, ${f.y}) rotate(${f.rotation})">`
    );
    if (isRound) {
      const r = Math.min(f.width, f.depth) / 2;
      lines.push(
        `        <circle cx="0" cy="0" r="${r}" fill="${f.color}" stroke="#5A4B3C" stroke-width="1.2" />`
      );
    } else {
      lines.push(
        `        <rect x="${-f.width / 2}" y="${-f.depth / 2}" width="${f.width}" height="${f.depth}" rx="6" fill="${f.color}" stroke="#5A4B3C" stroke-width="1.2" />`
      );
    }
    lines.push(
      `        <text x="0" y="3" text-anchor="middle" font-family="Noto Sans TC, sans-serif" font-size="11" fill="#3F362E">${escXml(f.label)}</text>`
    );
    lines.push(`      </g>`);
  });
  lines.push(`    </g>`);

  // Layer 5: Dimension Lines
  lines.push(`    <g id="05_建築尺寸標註">`);
  dimLines.forEach((dim) => {
    const dx = dim.x2 - dim.x1;
    const dy = dim.y2 - dim.y1;
    const dist = Math.hypot(dx, dy);
    if (dist < 2) return;
    const nx = -dy / dist;
    const ny = dx / dist;
    const ax = dim.x1 + nx * dim.offset;
    const ay = dim.y1 + ny * dim.offset;
    const bx = dim.x2 + nx * dim.offset;
    const by = dim.y2 + ny * dim.offset;
    const label = dim.customLabel?.trim() || `${Math.round(dist)} cm`;
    lines.push(
      `      <line x1="${dim.x1}" y1="${dim.y1}" x2="${ax.toFixed(1)}" y2="${ay.toFixed(1)}" stroke="#6C6054" stroke-width="0.9" />`
    );
    lines.push(
      `      <line x1="${dim.x2}" y1="${dim.y2}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="#6C6054" stroke-width="0.9" />`
    );
    lines.push(
      `      <line x1="${ax.toFixed(1)}" y1="${ay.toFixed(1)}" x2="${bx.toFixed(1)}" y2="${by.toFixed(1)}" stroke="#6C6054" stroke-width="1.1" />`
    );
    lines.push(
      `      <text x="${((ax + bx) / 2).toFixed(1)}" y="${((ay + by) / 2 - 4).toFixed(1)}" text-anchor="middle" font-family="Plus Jakarta Sans, Noto Sans TC, sans-serif" font-size="11" fill="#3E352D">${escXml(label)}</text>`
    );
  });
  lines.push(`    </g>`);

  // Layer 6: Text Annotations & Room Labels (all editable/deletable via textAnnotations)
  lines.push(`    <g id="06_文字備註與圖框">`);
  textAnnotations.forEach((ta) => {
    lines.push(
      `      <text x="${ta.x}" y="${ta.y}" text-anchor="middle" font-family="Noto Sans TC, sans-serif" font-weight="${ta.fontWeight}" font-size="${ta.fontSize}" fill="${ta.color}">${escXml(ta.text)}</text>`
    );
  });
  lines.push(
    `      <text x="0" y="${unit.H + 54}" font-family="Plus Jakarta Sans, Noto Sans TC, sans-serif" font-weight="700" font-size="16" fill="#26201B">${escXml(state.projectName)} — PlanFlow Studio (CNS 1:1 cm)</text>`
  );
  lines.push(`    </g>`);

  lines.push(`  </g>`);
  lines.push(`</svg>`);

  const blob = new Blob([lines.join('\n')], {
    type: 'image/svg+xml;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${state.projectName || 'PlanFlow'}-Illustrator向量圖層.svg`;
  a.click();
  URL.revokeObjectURL(url);
}
