import {
  ChevronDown,
  Clipboard,
  ClipboardList,
  Copy,
  Download,
  FilePlus2,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  HelpCircle,
  Layers,
  Lock,
  Maximize2,
  MousePointer2,
  Paintbrush,
  Pencil,
  Plus,
  RotateCcw,
  RotateCw,
  Ruler,
  Save,
  ShieldAlert,
  SlidersHorizontal,
  Sofa,
  Sparkles,
  Spline,
  Trash2,
  Type,
  Undo2,
  Unlock,
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BomModal } from './components/BomModal';
import {
  CadImportModal,
  type PendingCadImport,
} from './components/CadImportModal';
import { ExportModal } from './components/ExportModal';
import { FreeNumberInput } from './components/FreeNumberInput';
import { FurnitureThumb } from './components/FurnitureThumb';
import { HelpModal } from './components/HelpModal';
import {
  SmartGuideBubble,
  type SmartGuideCommandId,
  type SmartGuideTip,
} from './components/SmartGuideBubble';
import { SplashLoader } from './components/SplashLoader';
import { StartHubModal } from './components/StartHubModal';
import { StudioLogo } from './components/StudioLogo';
import {
  APPLIANCE_SWATCHES,
  FABRIC_SWATCHES,
  FLOOR_MATERIALS,
  FURNITURE_CATALOG,
  FURNITURE_CATEGORIES,
  getCatalogItem,
  STONE_SWATCHES,
  TILE_GRID_SIZES,
  TILE_MATERIALS,
  WOOD_SWATCHES,
  type FurnitureCatalogItem,
} from './data/catalog';
import { UNIT_PRESETS } from './data/units';
import { buildBomList, computeClearanceWarnings } from './engine/clearance';
import {
  getPatchPoints,
  getViewportTransform,
  render2DScene,
  renderIsoScene,
} from './engine/drawArch';
import {
  getAllowedMaterials,
  getDiningChairLimits,
} from './engine/drawFurniture';
import {
  exportHighResPng,
  exportLayeredSvg,
  type PngResolutionPreset,
} from './engine/exportEngine';
import {
  buildArchFromVectors,
  detectWallsFromRasterInk,
  parseDxfText,
  parseVectorPdf,
  type DxfUnitChoice,
} from './engine/cadVectorEngine';
import {
  extractTransparentInk,
  generateMagicZonePolygon,
  loadImage,
} from './engine/inkProcessor';
import type {
  ArchDoor,
  ArchWall,
  ArchWindow,
  AtelierProjectFile,
  CadVectorUnderlay,
  CurvedCabinetItem,
  CustomFloorPatch,
  CustomInkLayer,
  DimensionLineItem,
  FloorMaterial,
  FurnitureCategory,
  FurnitureItem,
  HistoryState,
  Point,
  RenderStyle,
  SnapGuide,
  SurfaceMaterial,
  TextAnnotation,
  TextFontFamily,
  TileGridSize,
  TileMaterial,
  ToolMode,
  UnitPreset,
  ViewMode,
} from './types/plan';

function uid(prefix: string) {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function pointToSegmentDist(p: Point, a: Point, b: Point) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function pointInPolygon(pt: Point, poly: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi || 0.0001) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function computePatchBounds(pts: Point[]): { x: number; y: number; w: number; h: number } {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const p of pts) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return {
    x: Math.round(minX),
    y: Math.round(minY),
    w: Math.max(10, Math.round(maxX - minX)),
    h: Math.max(10, Math.round(maxY - minY)),
  };
}

function buildInitialDims(u: UnitPreset): DimensionLineItem[] {
  return u.dims.map(([x1, y1, x2, y2, txt, off], idx) => ({
    id: `dim-init-${u.id}-${idx}`,
    x1,
    y1,
    x2,
    y2,
    offset: off,
    customLabel: txt,
  }));
}

function buildInitialDoors(u: UnitPreset): ArchDoor[] {
  return u.doors.map((d, idx) => ({
    ...d,
    id: d.id || `door-${u.id}-${idx}`,
  }));
}

function buildInitialTexts(u: UnitPreset): TextAnnotation[] {
  return u.labels.map((lb, idx) => ({
    id: `txt-init-${u.id}-${idx}`,
    text: `${lb.name} ${lb.ping}`,
    x: lb.x,
    y: lb.y,
    fontFamily: 'noto_sans',
    fontWeight: lb.small ? 300 : 500,
    fontSize: lb.small ? 13 : 15,
    color: '#463D35',
  }));
}

const TEXT_COLORS = [
  { name: '建築炭黑', hex: '#2A241F' },
  { name: '溫潤深褐', hex: '#6B4E2E' },
  { name: '製圖青藍', hex: '#246D8A' },
  { name: '森系墨綠', hex: '#3D5F3B' },
  { name: '暖陶磚紅', hex: '#B84A24' },
];

const FONT_OPTIONS: { id: TextFontFamily; label: string }[] = [
  { id: 'noto_sans', label: '細黑體 (Noto Sans)' },
  { id: 'noto_serif', label: '建築明體 (Serif)' },
  { id: 'rounded', label: '柔和黑體 (正黑)' },
  { id: 'mono', label: '工程等寬 (Mono)' },
];

const AUTOSAVE_KEY = 'planflow_studio_autosave_v1';

export default function App() {
  const [showSplash, setShowSplash] = useState<boolean>(true);
  const [showStartHub, setShowStartHub] = useState<boolean>(true);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [showHelpModal, setShowHelpModal] = useState<boolean>(false);
  const [isDirty, setIsDirty] = useState<boolean>(false);
  const [savedDraftMeta, setSavedDraftMeta] = useState<{
    projectName: string;
    savedAt: string;
  } | null>(() => {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as AtelierProjectFile;
      if (parsed?.format === 'AtelierPlan Project File') {
        return {
          projectName: parsed.projectName || '未命名專案',
          savedAt: parsed.savedAt || '',
        };
      }
    } catch {
      // ignore
    }
    return null;
  });

  const [projectName, setProjectName] = useState<string>('我的新專案');
  const [units, setUnits] = useState<UnitPreset[]>(() =>
    UNIT_PRESETS.map((u) => ({ ...u }))
  );
  const [unitId, setUnitId] = useState<string>('CUSTOM');
  const [unitMenuOpen, setUnitMenuOpen] = useState<boolean>(false);
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [editUnitName, setEditUnitName] = useState<string>('');
  const [editUnitSub, setEditUnitSub] = useState<string>('');
  const unit = useMemo(
    () => units.find((u) => u.id === unitId) || units[0] || UNIT_PRESETS[2],
    [units, unitId]
  );

  const [viewMode, setViewMode] = useState<ViewMode>('studio3d');
  const [isoQuarter, setIsoQuarter] = useState<number>(0);
  const [floorMat, setFloorMat] = useState<FloorMaterial>('oak');
  const [tileMat, setTileMat] = useState<TileMaterial>('marble');
  const [floorGridSize, setFloorGridSize] = useState<TileGridSize>(90);
  const [tileGridSize, setTileGridSize] = useState<TileGridSize>(60);
  const [roomMaterials, setRoomMaterials] = useState<Record<string, SurfaceMaterial>>({});
  const [customPatches, setCustomPatches] = useState<CustomFloorPatch[]>([]);
  const [activeZoneMat, setActiveZoneMat] = useState<SurfaceMaterial>('hex');
  const [draftPatch, setDraftPatch] = useState<{
    x: number;
    y: number;
    w: number;
    h: number;
  } | null>(null);
  const patchStartRef = useRef<Point | null>(null);

  const [showDims, setShowDims] = useState<boolean>(true);
  const [showShadows, setShowShadows] = useState<boolean>(true);
  const [showSmartGuide, setShowSmartGuide] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('planflow_smart_guide_enabled');
      return saved === null ? true : saved === '1';
    } catch {
      return true;
    }
  });
  const [showClearance, setShowClearance] = useState<boolean>(false);
  const [snapToWalls, setSnapToWalls] = useState<boolean>(true);

  const [toolMode, setToolMode] = useState<ToolMode>('select');
  const [activeCategory, setActiveCategory] = useState<'all' | FurnitureCategory>('all');

  const [furniture, setFurniture] = useState<FurnitureItem[]>([]);
  const [curvedCabinets, setCurvedCabinets] = useState<CurvedCabinetItem[]>([]);
  const [textAnnotations, setTextAnnotations] = useState<TextAnnotation[]>([]);
  const [dimLines, setDimLines] = useState<DimensionLineItem[]>([]);
  const [doors, setDoors] = useState<ArchDoor[]>([]);

  const [snapGuides, setSnapGuides] = useState<SnapGuide[]>([]);
  const [osnapPoint, setOsnapPoint] = useState<Point | null>(null);
  const [hoverWorldPt, setHoverWorldPt] = useState<Point | null>(null);
  const [history, setHistory] = useState<HistoryState[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [clipboard, setClipboard] = useState<
    | { kind: 'furniture'; data: FurnitureItem }
    | { kind: 'curved'; data: CurvedCabinetItem }
    | { kind: 'text'; data: TextAnnotation }
    | { kind: 'wall'; data: ArchWall }
    | { kind: 'patch'; data: CustomFloorPatch }
    | { kind: 'door'; data: ArchDoor }
    | { kind: 'window'; data: ArchWindow }
    | { kind: 'dim'; data: DimensionLineItem }
    | null
  >(null);
  const pasteCountRef = useRef<number>(0);

  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const [mobileDrawer, setMobileDrawer] = useState<
    'none' | 'tools' | 'catalog' | 'settings'
  >('none');

  // Camera zoom & pan
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [scaleBarPx, setScaleBarPx] = useState<number>(110);

  // Drafting states
  const [draftPolyline, setDraftPolyline] = useState<Point[]>([]);
  const [wallThickness, setWallThickness] = useState<12 | 15 | 20>(15);
  const [activeDoorType, setActiveDoorType] = useState<'swing' | 'sliding' | 'double_swing'>('swing');
  const [activeWindowType, setActiveWindowType] = useState<'sliding' | 'fixed' | 'awning'>('sliding');
  const [activeWallCabinetType, setActiveWallCabinetType] = useState<'cabinet' | 'wardrobe'>('cabinet');
  const [pendingCatalogItem, setPendingCatalogItem] = useState<FurnitureCatalogItem | null>(null);
  const [draftWall, setDraftWall] = useState<{
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    thick: number;
    kind: 'wall' | 'window' | 'door';
    snapHoriz?: boolean;
  } | null>(null);
  const [measurePts, setMeasurePts] = useState<Point[]>([]);
  const [calibratePts, setCalibratePts] = useState<Point[]>([]);
  const [calibrateTargetCm, setCalibrateTargetCm] = useState<number>(90);

  // Custom Uploaded Ink Layer + CAD/PDF Vector Underlay
  const [customInk, setCustomInk] = useState<CustomInkLayer | null>(null);
  const [vectorUnderlay, setVectorUnderlay] =
    useState<CadVectorUnderlay | null>(null);
  const [pendingCadImport, setPendingCadImport] =
    useState<PendingCadImport | null>(null);
  const inkImgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const [toast, setToast] = useState<string | null>(null);
  const [showBom, setShowBom] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inkFileInputRef = useRef<HTMLInputElement | null>(null);
  const projectFileInputRef = useRef<HTMLInputElement | null>(null);

  const dragRef = useRef<{
    kind:
      | 'pan'
      | 'furniture'
      | 'text'
      | 'dim_end1'
      | 'dim_end2'
      | 'wall'
      | 'wall_start'
      | 'wall_end'
      | 'door'
      | 'window'
      | 'window_start'
      | 'window_end'
      | 'patch_vertex'
      | 'patch_move';
    itemId?: string;
    vertexIdx?: number;
    startScreenX: number;
    startScreenY: number;
    origPanX: number;
    origPanY: number;
    origItemX: number;
    origItemY: number;
    origW?: number;
    origH?: number;
    origDoor?: ArchDoor;
    origWin?: ArchWindow;
    origPts?: Point[];
    moved: boolean;
  } | null>(null);

  // Multi-touch Pinch-to-Zoom & Two-Finger Pan gesture state (60fps rAF-throttled)
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{
    startDist: number;
    startMidX: number;
    startMidY: number;
    startZoom: number;
    startPanX: number;
    startPanY: number;
    centerX: number;
    centerY: number;
  } | null>(null);
  const rafGestureRef = useRef<number | null>(null);
  const pendingGestureRef = useRef<{ zoom?: number; pan?: Point } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

  const scheduleGestureUpdate = useCallback((next: { zoom?: number; pan?: Point }) => {
    pendingGestureRef.current = { ...pendingGestureRef.current, ...next };
    if (rafGestureRef.current !== null) return;
    rafGestureRef.current = window.requestAnimationFrame(() => {
      rafGestureRef.current = null;
      const g = pendingGestureRef.current;
      pendingGestureRef.current = null;
      if (!g) return;
      if (g.zoom !== undefined) setZoom(g.zoom);
      if (g.pan !== undefined) setPan(g.pan);
    });
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3000);
  }, []);

  const updateCurrentUnit = useCallback(
    (updater: (u: UnitPreset) => UnitPreset) => {
      setUnits((prev) =>
        prev.map((u) => (u.id === unitId ? updater(u) : u))
      );
    },
    [unitId]
  );

  const pushHistory = useCallback(() => {
    setIsDirty(true);
    setHistory((prev) => [
      ...prev.slice(-24),
      {
        furniture: furniture.map((f) => ({ ...f })),
        curvedCabinets: curvedCabinets.map((c) => ({
          ...c,
          points: c.points.map((pt) => ({ ...pt })),
        })),
        textAnnotations: textAnnotations.map((t) => ({ ...t })),
        dimLines: dimLines.map((d) => ({ ...d })),
        doors: doors.map((d) => ({ ...d })),
        walls: unit.walls.map((w) => ({ ...w })),
        windows: unit.windows.map((w) => ({ ...w })),
        customPatches: customPatches.map((cp) => ({
          ...cp,
          points: cp.points ? cp.points.map((p) => ({ ...p })) : undefined,
        })),
      },
    ]);
  }, [furniture, curvedCabinets, textAnnotations, dimLines, doors, unit.walls, unit.windows, customPatches]);

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setFurniture(last.furniture);
      setCurvedCabinets(last.curvedCabinets);
      setTextAnnotations(last.textAnnotations || []);
      setDimLines(last.dimLines || []);
      setDoors(last.doors || []);
      if (last.customPatches) {
        setCustomPatches(last.customPatches);
      }
      if (last.walls || last.windows) {
        updateCurrentUnit((u) => ({
          ...u,
          walls: last.walls ?? u.walls,
          windows: last.windows ?? u.windows,
        }));
      }
      setSelectedId(null);
      return prev.slice(0, -1);
    });
  }, [updateCurrentUnit]);

  const switchUnit = (nextId: string, sourceUnits?: UnitPreset[]) => {
    const list = sourceUnits || units;
    const next = list.find((u) => u.id === nextId);
    if (!next) return;
    setUnitId(nextId);
    setUnitMenuOpen(false);
    setFurniture(next.sampleFurniture.map((f) => ({ ...f })));
    setCurvedCabinets(
      next.sampleCurvedCabinets.map((c) => ({
        ...c,
        points: c.points.map((pt) => ({ ...pt })),
      }))
    );
    setTextAnnotations(buildInitialTexts(next));
    setDimLines(buildInitialDims(next));
    setDoors(buildInitialDoors(next));
    setHistory([]);
    setSelectedId(null);
    setRoomMaterials({});
    setCustomPatches([]);
    setDraftPatch(null);
    setDraftPolyline([]);
    setMeasurePts([]);
    setCalibratePts([]);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    if (next.walls.length === 0) {
      setViewMode('studio3d');
    }
  };

  const handleAddBlankUnit = () => {
    const newId = uid('unit');
    const newUnit: UnitPreset = {
      id: newId,
      projectId: 'proj-custom',
      code: `自訂戶型 ${units.length + 1}`,
      name: `新空白戶型 ${units.length + 1}`,
      subtitle: '自訂備註（可點編輯修改）',
      pingSummary: '自訂戶型・1:1 公分畫布',
      W: 1000,
      H: 760,
      interior: { x: 40, y: 40, w: 920, h: 680 },
      roomZones: [],
      tiles: [],
      walls: [],
      columns: [],
      shafts: [],
      windows: [],
      doors: [],
      labels: [],
      dims: [],
      sampleFurniture: [],
      sampleCurvedCabinets: [],
    };
    setUnits((prev) => [...prev, newUnit]);
    setUnitId(newId);
    setFurniture([]);
    setCurvedCabinets([]);
    setTextAnnotations([]);
    setDimLines([]);
    setDoors([]);
    setRoomMaterials({});
    setCustomPatches([]);
    setCustomInk(null);
    setVectorUnderlay(null);
    setViewMode('studio3d');
    setIsDirty(true);
    setEditingUnitId(newId);
    setEditUnitName(newUnit.name);
    setEditUnitSub(newUnit.subtitle);
    showToast('已新增空白戶型，可直接編輯名稱與備註');
  };

  const handleStartEditUnit = (u: UnitPreset) => {
    setEditingUnitId(u.id);
    setEditUnitName(u.name);
    setEditUnitSub(u.subtitle);
  };

  const handleSaveEditUnit = (id: string) => {
    const cleanName = editUnitName.trim() || '未命名戶型';
    const cleanSub = editUnitSub.trim();
    setUnits((prev) =>
      prev.map((u) =>
        u.id === id
          ? {
              ...u,
              name: cleanName,
              code: cleanName.slice(0, 8),
              subtitle: cleanSub,
              pingSummary: cleanSub || u.pingSummary,
            }
          : u
      )
    );
    setEditingUnitId(null);
    setIsDirty(true);
    showToast(`已更新戶型：${cleanName}`);
  };

  const handleDeleteUnit = (id: string) => {
    if (units.length <= 1) {
      showToast('專案至少需保留 1 個戶型');
      return;
    }
    const target = units.find((u) => u.id === id);
    if (!window.confirm(`確定要刪除戶型「${target?.name || ''}」嗎？`)) return;
    const remaining = units.filter((u) => u.id !== id);
    setUnits(remaining);
    setIsDirty(true);
    if (unitId === id) {
      const next = remaining[0];
      setUnitId(next.id);
      setFurniture(next.sampleFurniture.map((f) => ({ ...f })));
      setCurvedCabinets([]);
      setTextAnnotations([]);
      setDimLines(buildInitialDims(next));
      setDoors(buildInitialDoors(next));
    }
    showToast(`已刪除戶型：${target?.name || ''}`);
  };

  // --- BEFOREUNLOAD WARNING (Prevent losing unsaved edits!) ---
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = '您有尚未儲存的專案變更，確定要離開嗎？';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [isDirty]);

  // --- AUTO-SAVE DRAFT TO LOCALSTORAGE ---
  useEffect(() => {
    if (!isDirty) return;
    const timer = window.setTimeout(() => {
      const payload: AtelierProjectFile = {
        format: 'AtelierPlan Project File',
        version: '1.0',
        savedAt: new Date().toISOString(),
        projectName,
        unitId,
        units,
        floorMat,
        tileMat,
        floorGridSize,
        tileGridSize,
        roomMaterials,
        customPatches,
        furniture,
        curvedCabinets,
        textAnnotations,
        dimLines,
        doors,
        customInk,
        vectorUnderlay,
      };
      try {
        localStorage.setItem(AUTOSAVE_KEY, JSON.stringify(payload));
        setSavedDraftMeta({
          projectName: payload.projectName,
          savedAt: payload.savedAt,
        });
      } catch {
        // Fallback if customInk base64 exceeds localStorage 5MB quota
        try {
          localStorage.setItem(
            AUTOSAVE_KEY,
            JSON.stringify({ ...payload, customInk: null })
          );
        } catch {
          // ignore
        }
      }
    }, 900);
    return () => window.clearTimeout(timer);
  }, [
    isDirty,
    projectName,
    unitId,
    floorMat,
    tileMat,
    roomMaterials,
    customPatches,
    furniture,
    curvedCabinets,
    textAnnotations,
    dimLines,
    doors,
    customInk,
  ]);

  const applyLoadedProject = useCallback(
    async (parsed: AtelierProjectFile, fallbackName?: string) => {
      if (parsed.customInk) {
        const inkImg = await loadImage(parsed.customInk.transparentInkDataUrl);
        inkImgCacheRef.current.set(
          parsed.customInk.transparentInkDataUrl,
          inkImg
        );
        for (const zm of parsed.customInk.zoneMasks || []) {
          const mImg = await loadImage(zm.maskDataUrl);
          inkImgCacheRef.current.set(zm.maskDataUrl, mImg);
        }
      }
      if (parsed.units && parsed.units.length > 0) {
        setUnits(parsed.units);
      }
      setUnitId(parsed.unitId || 'CUSTOM');
      setProjectName(parsed.projectName || fallbackName || '未命名專案');
      setFloorMat(parsed.floorMat || 'oak');
      setTileMat(parsed.tileMat || 'marble');
      setFloorGridSize(parsed.floorGridSize || parsed.tileGridSize || 90);
      setTileGridSize(parsed.tileGridSize || 60);
      setRoomMaterials(parsed.roomMaterials || {});
      setCustomPatches(parsed.customPatches || []);
      setFurniture(parsed.furniture || []);
      setCurvedCabinets(parsed.curvedCabinets || []);
      setTextAnnotations(parsed.textAnnotations || []);
      setDimLines(parsed.dimLines || []);
      setDoors(parsed.doors || []);
      setCustomInk(parsed.customInk || null);
      setVectorUnderlay(parsed.vectorUnderlay || null);
      setHistory([]);
      setSelectedId(null);
      setZoom(1);
      setPan({ x: 0, y: 0 });
      setViewMode('studio3d');
      setShowStartHub(false);
    },
    []
  );

  const handleRestoreDraft = async () => {
    try {
      const raw = localStorage.getItem(AUTOSAVE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as AtelierProjectFile;
      await applyLoadedProject(parsed);
      setIsDirty(true);
      showToast(`已恢復上次草稿：${parsed.projectName}`);
    } catch {
      showToast('草稿讀取失敗');
    }
  };

  // --- PROJECT FILE MANAGEMENT (.pflow) ---
  const handleNewBlankProject = () => {
    const name = window.prompt('請輸入新專案名稱：', '我的居家配置專案');
    if (name === null) return;
    const cleanName = name.trim() || '未命名專案';
    const freshUnit: UnitPreset = {
      id: 'CUSTOM',
      projectId: 'proj-custom',
      code: '戶型 1',
      name: '空白戶型 1',
      subtitle: '全新空白畫布（可點編輯修改名稱）',
      pingSummary: '自訂戶型・1:1 公分畫布',
      W: 1000,
      H: 760,
      interior: { x: 40, y: 40, w: 920, h: 680 },
      roomZones: [],
      tiles: [],
      walls: [],
      columns: [],
      shafts: [],
      windows: [],
      doors: [],
      labels: [],
      dims: [],
      sampleFurniture: [],
      sampleCurvedCabinets: [],
    };
    setUnits([freshUnit]);
    setUnitId(freshUnit.id);
    setProjectName(cleanName);
    setViewMode('studio3d');
    setFurniture([]);
    setCurvedCabinets([]);
    setTextAnnotations([]);
    setDimLines([]);
    setDoors([]);
    setRoomMaterials({});
    setCustomPatches([]);
    setCustomInk(null);
    setVectorUnderlay(null);
    setDraftPatch(null);
    setDraftPolyline([]);
    setMeasurePts([]);
    setCalibratePts([]);
    setHistory([]);
    setSelectedId(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setFileMenuOpen(false);
    setUnitMenuOpen(false);
    setShowStartHub(false);
    setIsDirty(false);
    showToast(`已建立全新空白專案「${cleanName}」！戶型清單已清空，可直接匯入圖面或繪製配置`);
  };

  const handleSaveProjectFile = async () => {
    setFileMenuOpen(false);
    const payload: AtelierProjectFile = {
      format: 'AtelierPlan Project File',
      version: '1.0',
      savedAt: new Date().toISOString(),
      projectName,
      unitId,
      units,
      floorMat,
      tileMat,
      roomMaterials,
      customPatches,
      furniture,
      curvedCabinets,
      textAnnotations,
      dimLines,
      doors,
      customInk,
    };
    const jsonStr = JSON.stringify(payload, null, 2);
    const fileName = `${projectName || 'PlanFlow專案'}.pflow`;

    // Try native File System Access API (Save As dialog like Photoshop/CAD)
    const winAny = window as unknown as {
      showSaveFilePicker?: (opts: unknown) => Promise<{
        createWritable: () => Promise<{
          write: (data: string) => Promise<void>;
          close: () => Promise<void>;
        }>;
      }>;
    };
    if (winAny.showSaveFilePicker) {
      try {
        const handle = await winAny.showSaveFilePicker({
          suggestedName: fileName,
          types: [
            {
              description: 'PlanFlow Studio 專案檔 (.pflow)',
              accept: { 'application/octet-stream': ['.pflow', '.atplan'] },
            },
          ],
        });
        const writable = await handle.createWritable();
        await writable.write(jsonStr);
        await writable.close();
        setIsDirty(false);
        showToast(`已儲存專案檔：${fileName}`);
        return;
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') return;
      }
    }

    // Fallback standard download
    const blob = new Blob([jsonStr], { type: 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.click();
    URL.revokeObjectURL(url);
    setIsDirty(false);
    showToast(`已下載專屬專案檔：${fileName}`);
  };

  const handleOpenProjectFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as AtelierProjectFile;
        if (parsed.format !== 'AtelierPlan Project File') {
          showToast('這不是有效的 PlanFlow Studio (.pflow) 專案檔');
          return;
        }
        await applyLoadedProject(
          parsed,
          file.name.replace(/\.(pflow|atplan)$/i, '')
        );
        setIsDirty(false);
        showToast(`已成功開啟專案：${parsed.projectName}`);
      } catch {
        showToast('讀取專案檔失敗，請確認檔案格式正確 (.pflow)');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleResetSample = () => {
    pushHistory();
    setFurniture(unit.sampleFurniture.map((f) => ({ ...f })));
    setCurvedCabinets(
      unit.sampleCurvedCabinets.map((c) => ({
        ...c,
        points: c.points.map((pt) => ({ ...pt })),
      }))
    );
    setTextAnnotations(buildInitialTexts(unit));
    setDimLines(buildInitialDims(unit));
    setDoors(buildInitialDoors(unit));
    setSelectedId(null);
    showToast('已還原設計師範例配置');
  };

  const handleClearAll = () => {
    pushHistory();
    setFurniture([]);
    setCurvedCabinets([]);
    setTextAnnotations([]);
    setSelectedId(null);
    showToast('已清空所有家具、系統櫃與文字');
  };

  const warnings = useMemo(
    () => (showClearance ? computeClearanceWarnings(furniture) : []),
    [furniture, showClearance]
  );

  const bomData = useMemo(
    () => buildBomList(furniture, curvedCabinets),
    [furniture, curvedCabinets]
  );

  const screenToWorld = useCallback(
    (clientX: number, clientY: number): Point => {
      const canvas = canvasRef.current!;
      const rect = canvas.getBoundingClientRect();
      const sx = clientX - rect.left;
      const sy = clientY - rect.top;
      const { scale, ox, oy } = getViewportTransform(
        rect.width,
        rect.height,
        unit,
        showDims,
        zoom,
        pan.x,
        pan.y
      );
      return {
        x: (sx - ox) / scale,
        y: (sy - oy) / scale,
      };
    },
    [unit, showDims, zoom, pan]
  );

  /**
   * CAD OSNAP 鎖點引擎：收集牆體四角、結構柱四角、與所有家具四角/中點，18cm 內精準鎖定！
   */
  const findOsnapPoint = useCallback(
    (pt: Point, includeFurniture = true): Point | null => {
      const candidates: Point[] = [];
      unit.walls.forEach((w) => {
        candidates.push(
          { x: w.x, y: w.y },
          { x: w.x + w.w, y: w.y },
          { x: w.x, y: w.y + w.h },
          { x: w.x + w.w, y: w.y + w.h }
        );
      });
      unit.columns.forEach((c) => {
        candidates.push(
          { x: c.x, y: c.y },
          { x: c.x + c.w, y: c.y },
          { x: c.x, y: c.y + c.h },
          { x: c.x + c.w, y: c.y + c.h }
        );
      });
      if (vectorUnderlay && vectorUnderlay.visible) {
        for (const sp of vectorUnderlay.snapPoints) {
          candidates.push(sp);
        }
      }
      if (includeFurniture) {
        furniture.forEach((f) => {
          const rad = (f.rotation * Math.PI) / 180;
          const cos = Math.cos(rad);
          const sin = Math.sin(rad);
          const hw = f.width / 2;
          const hh = f.depth / 2;
          const corners: [number, number][] = [
            [-hw, -hh],
            [hw, -hh],
            [hw, hh],
            [-hw, hh],
          ];
          corners.forEach(([lx, ly]) => {
            candidates.push({
              x: f.x + lx * cos - ly * sin,
              y: f.y + lx * sin + ly * cos,
            });
          });
        });
      }

      let best: Point | null = null;
      let bestDist = 20; // 20 cm CAD snap radius
      for (const c of candidates) {
        const d = Math.hypot(c.x - pt.x, c.y - pt.y);
        if (d < bestDist) {
          bestDist = d;
          best = c;
        }
      }
      return best;
    },
    [unit, furniture, vectorUnderlay]
  );

  // Wall Centerline & Edge Endpoint Snap for Door & Window Placement / Fine-Tuning
  const findWallOpeningSnap = useCallback(
    (
      pt: Point
    ): {
      pt: Point;
      horiz: boolean;
      wallT: number;
      snapped: boolean;
    } => {
      let bestDist = 26;
      let bestPt: Point = pt;
      let bestHoriz = true;
      let bestThick: number = wallThickness;
      let snapped = false;

      // 1. High-priority Wall Short-Edge Snap (牆線短邊自動置中對齊！)
      for (const w of unit.walls) {
        const horiz = w.w >= w.h;
        const thick = Math.max(8, Math.min(30, Math.round(horiz ? w.h : w.w)));
        const cy = w.y + w.h / 2;
        const cx = w.x + w.w / 2;

        if (horiz) {
          // Left & right short edges of a horizontal wall -> snap X to edge & auto-center Y to cy!
          if (pt.y >= w.y - 16 && pt.y <= w.y + w.h + 16) {
            for (const ex of [w.x, w.x + w.w]) {
              const dx = Math.abs(pt.x - ex);
              const dy = Math.abs(pt.y - cy);
              const score = dx + dy * 0.45;
              if (dx <= 22 && score < bestDist - 4) {
                bestDist = score;
                bestPt = { x: Math.round(ex * 2) / 2, y: Math.round(cy * 2) / 2 };
                bestHoriz = true;
                bestThick = thick;
                snapped = true;
              }
            }
          }
        } else {
          // Top & bottom short edges of a vertical wall -> snap Y to edge & auto-center X to cx!
          if (pt.x >= w.x - 16 && pt.x <= w.x + w.w + 16) {
            for (const ey of [w.y, w.y + w.h]) {
              const dy = Math.abs(pt.y - ey);
              const dx = Math.abs(pt.x - cx);
              const score = dy + dx * 0.45;
              if (dy <= 22 && score < bestDist - 4) {
                bestDist = score;
                bestPt = { x: Math.round(cx * 2) / 2, y: Math.round(ey * 2) / 2 };
                bestHoriz = false;
                bestThick = thick;
                snapped = true;
              }
            }
          }
        }

        // 2. Check projection onto wall centerline!
        if (horiz && pt.x >= w.x - 16 && pt.x <= w.x + w.w + 16) {
          const d = Math.abs(pt.y - cy);
          if (d < bestDist) {
            bestDist = d;
            bestPt = {
              x: Math.round(Math.max(w.x, Math.min(w.x + w.w, pt.x)) * 2) / 2,
              y: Math.round(cy * 2) / 2,
            };
            bestHoriz = true;
            bestThick = thick;
            snapped = true;
          }
        } else if (!horiz && pt.y >= w.y - 16 && pt.y <= w.y + w.h + 16) {
          const d = Math.abs(pt.x - cx);
          if (d < bestDist) {
            bestDist = d;
            bestPt = {
              x: Math.round(cx * 2) / 2,
              y: Math.round(Math.max(w.y, Math.min(w.y + w.h, pt.y)) * 2) / 2,
            };
            bestHoriz = false;
            bestThick = thick;
            snapped = true;
          }
        }
      }

      if (!snapped) {
        const os = findOsnapPoint(pt, false);
        if (os) {
          return { pt: os, horiz: true, wallT: wallThickness, snapped: true };
        }
      }
      return { pt: bestPt, horiz: bestHoriz, wallT: bestThick, snapped };
    },
    [unit.walls, wallThickness, findOsnapPoint]
  );

  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.max(1, Math.round(rect.width * dpr));
    const targetH = Math.max(1, Math.round(rect.height * dpr));
    // Only reallocate GPU canvas buffer when pixel dimensions actually change (huge mobile/tablet FPS boost!)
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (viewMode === 'iso') {
      renderIsoScene({
        ctx,
        canvasW: rect.width,
        canvasH: rect.height,
        unit,
        floorMat,
        tileMat,
        floorGridSize,
        tileGridSize,
        roomMaterials,
        customPatches,
        furniture,
        isoQuarter,
        zoom,
        panX: pan.x,
        panY: pan.y,
      });
      const baseS =
        Math.min(rect.width / (unit.W * 1.28), rect.height / (unit.H * 0.98)) *
        0.92;
      setScaleBarPx(
        Math.max(48, Math.min(220, Math.round(200 * baseS * zoom * 0.866)))
      );
    } else {
      const style: RenderStyle = viewMode;
      render2DScene({
        ctx,
        canvasW: rect.width,
        canvasH: rect.height,
        unit,
        style,
        floorMat,
        tileMat,
        floorGridSize,
        tileGridSize,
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
        showShadows,
        zoom,
        panX: pan.x,
        panY: pan.y,
        customInk,
        vectorUnderlay,
        inkImageCache: inkImgCacheRef.current,
        draftPolyline,
        draftWall,
        measurePts,
        calibratePts,
        warnings,
        showClearance,
        pendingPlacement:
          pendingCatalogItem && hoverWorldPt
            ? {
                id: 'pending-preview',
                type: pendingCatalogItem.type,
                label: pendingCatalogItem.label,
                x: Math.round(hoverWorldPt.x),
                y: Math.round(hoverWorldPt.y),
                width: pendingCatalogItem.defaultWidth,
                depth: pendingCatalogItem.defaultDepth,
                height3d: pendingCatalogItem.height3d,
                rotation: 0,
                color: pendingCatalogItem.defaultColor,
                shadeColor: pendingCatalogItem.defaultShade,
                zLayer: pendingCatalogItem.zLayer,
              }
            : null,
      });
      const { scale } = getViewportTransform(
        rect.width,
        rect.height,
        unit,
        showDims,
        zoom,
        pan.x,
        pan.y
      );
      setScaleBarPx(Math.max(48, Math.min(220, Math.round(200 * scale))));
    }
  }, [
    viewMode,
    unit,
    floorMat,
    tileMat,
    floorGridSize,
    tileGridSize,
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
    showShadows,
    isoQuarter,
    zoom,
    pan,
    customInk,
    vectorUnderlay,
    draftPolyline,
    draftWall,
    measurePts,
    calibratePts,
    warnings,
    showClearance,
    pendingCatalogItem,
  ]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  useEffect(() => {
    const onResize = () => renderCanvas();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [renderCanvas]);

  const handleCopySelected = useCallback(() => {
    if (!selectedId) return;
    const f = furniture.find((x) => x.id === selectedId);
    if (f) {
      setClipboard({ kind: 'furniture', data: { ...f } });
      pasteCountRef.current = 0;
      showToast(`已複製「${f.label} (${Math.round(f.width)}×${Math.round(f.depth)} cm)」，按 Ctrl+V 或點貼上可重複放置`);
      return;
    }
    const c = curvedCabinets.find((x) => x.id === selectedId);
    if (c) {
      setClipboard({
        kind: 'curved',
        data: { ...c, points: c.points.map((p) => ({ ...p })) },
      });
      pasteCountRef.current = 0;
      showToast(`已複製「${c.label}」，按 Ctrl+V 或點貼上即可放置`);
      return;
    }
    const t = textAnnotations.find((x) => x.id === selectedId);
    if (t) {
      setClipboard({ kind: 'text', data: { ...t } });
      pasteCountRef.current = 0;
      showToast('已複製文字標註，按 Ctrl+V 或點貼上即可放置');
      return;
    }
    const w = unit.walls.find((x) => x.id === selectedId);
    if (w) {
      setClipboard({ kind: 'wall', data: { ...w } });
      pasteCountRef.current = 0;
      showToast(`已複製牆線 (${Math.round(w.w)}×${Math.round(w.h)} cm)，按 Ctrl+V 或點貼上即可放置`);
      return;
    }
    const cp = customPatches.find((x) => x.id === selectedId);
    if (cp) {
      setClipboard({
        kind: 'patch',
        data: {
          ...cp,
          points: cp.points ? cp.points.map((p) => ({ ...p })) : undefined,
        },
      });
      pasteCountRef.current = 0;
      showToast(`已複製地坪圖塊「${cp.label}」，按 Ctrl+V 或點貼上即可放置`);
      return;
    }
    const dr = doors.find((d, idx) => (d.id || `door-${idx}`) === selectedId);
    if (dr) {
      setClipboard({ kind: 'door', data: { ...dr } });
      pasteCountRef.current = 0;
      const dtLabel =
        dr.doorType === 'sliding'
          ? '滑門'
          : dr.doorType === 'double_swing'
            ? '雙開門'
            : '單開門';
      showToast(`已複製 ${Math.round(dr.w)}cm ${dtLabel}，按 Ctrl+V 或點貼上即可放置`);
      return;
    }
    const win = unit.windows.find((x) => x.id === selectedId);
    if (win) {
      setClipboard({ kind: 'window', data: { ...win } });
      pasteCountRef.current = 0;
      const winLen = Math.round(win.horiz ? Math.abs(win.x2 - win.x1) : Math.abs(win.y2 - win.y1));
      showToast(`已複製 ${winLen}cm 窗戶，按 Ctrl+V 或點貼上即可放置`);
      return;
    }
    const dm = dimLines.find((x) => x.id === selectedId);
    if (dm) {
      setClipboard({ kind: 'dim', data: { ...dm } });
      pasteCountRef.current = 0;
      showToast('已複製尺寸標註線，按 Ctrl+V 或點貼上即可放置');
    }
  }, [selectedId, furniture, curvedCabinets, textAnnotations, unit.walls, unit.windows, customPatches, doors, dimLines, showToast]);

  const handlePasteClipboard = useCallback(() => {
    if (!clipboard) return;
    pushHistory();
    pasteCountRef.current += 1;
    const offset = 24 * ((pasteCountRef.current % 5) || 1);

    if (clipboard.kind === 'furniture') {
      const copy: FurnitureItem = {
        ...clipboard.data,
        id: uid('f'),
        x: Math.round(clipboard.data.x + offset),
        y: Math.round(clipboard.data.y + offset),
      };
      setFurniture((prev) => [...prev, copy]);
      setSelectedId(copy.id);
      showToast(`已貼上「${copy.label}」`);
    } else if (clipboard.kind === 'curved') {
      const copy: CurvedCabinetItem = {
        ...clipboard.data,
        id: uid('cab'),
        points: clipboard.data.points.map((p) => ({
          x: Math.round(p.x + offset),
          y: Math.round(p.y + offset),
        })),
      };
      setCurvedCabinets((prev) => [...prev, copy]);
      setSelectedId(copy.id);
      showToast(`已貼上「${copy.label}」`);
    } else if (clipboard.kind === 'text') {
      const copy: TextAnnotation = {
        ...clipboard.data,
        id: uid('txt'),
        x: Math.round(clipboard.data.x + offset),
        y: Math.round(clipboard.data.y + offset),
      };
      setTextAnnotations((prev) => [...prev, copy]);
      setSelectedId(copy.id);
      showToast('已貼上文字標註');
    } else if (clipboard.kind === 'wall') {
      const copy: ArchWall = {
        ...clipboard.data,
        id: uid('wall'),
        x: Math.round((clipboard.data.x + offset) * 2) / 2,
        y: Math.round((clipboard.data.y + offset) * 2) / 2,
        locked: false,
      };
      updateCurrentUnit((u) => ({
        ...u,
        walls: [...u.walls, copy],
      }));
      setSelectedId(copy.id!);
      showToast(`已貼上牆線 (${Math.round(copy.w)}×${Math.round(copy.h)} cm)`);
    } else if (clipboard.kind === 'patch') {
      const copy: CustomFloorPatch = {
        ...clipboard.data,
        id: uid('patch'),
        x: Math.round(clipboard.data.x + offset),
        y: Math.round(clipboard.data.y + offset),
        points: clipboard.data.points
          ? clipboard.data.points.map((p) => ({
              x: Math.round(p.x + offset),
              y: Math.round(p.y + offset),
            }))
          : undefined,
        locked: false,
      };
      setCustomPatches((prev) => [...prev, copy]);
      setSelectedId(copy.id);
      showToast(`已貼上地坪圖塊「${copy.label}」`);
    } else if (clipboard.kind === 'door') {
      const d = clipboard.data;
      const copy: ArchDoor = {
        ...d,
        id: uid('door'),
        hx: Math.round(d.hx + offset),
        hy: Math.round(d.hy + offset),
        jamb1: Math.round(d.jamb1 + offset),
        jamb2: Math.round(d.jamb2 + offset),
        jambPos: Math.round(d.jambPos + offset),
      };
      setDoors((prev) => [...prev, copy]);
      setSelectedId(copy.id!);
      showToast(`已貼上 ${Math.round(copy.w)}cm 門扇`);
    } else if (clipboard.kind === 'window') {
      const w = clipboard.data;
      const copy: ArchWindow = {
        ...w,
        id: uid('win'),
        x1: Math.round(w.x1 + offset),
        y1: Math.round(w.y1 + offset),
        x2: Math.round(w.x2 + offset),
        y2: Math.round(w.y2 + offset),
      };
      updateCurrentUnit((u) => ({
        ...u,
        windows: [...u.windows, copy],
      }));
      setSelectedId(copy.id!);
      showToast('已貼上窗戶');
    } else if (clipboard.kind === 'dim') {
      const dm = clipboard.data;
      const copy: DimensionLineItem = {
        ...dm,
        id: uid('dim'),
        x1: Math.round(dm.x1 + offset),
        y1: Math.round(dm.y1 + offset),
        x2: Math.round(dm.x2 + offset),
        y2: Math.round(dm.y2 + offset),
      };
      setDimLines((prev) => [...prev, copy]);
      setSelectedId(copy.id);
      showToast('已貼上尺寸標註線');
    }
  }, [clipboard, pushHistory, updateCurrentUnit, showToast]);

  // Keyboard shortcuts (Delete, Undo, Copy, Paste, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'SELECT' ||
        document.activeElement?.tagName === 'TEXTAREA'
      ) {
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
        pushHistory();
        setFurniture((prev) => prev.filter((f) => f.id !== selectedId));
        setCurvedCabinets((prev) => prev.filter((c) => c.id !== selectedId));
        setTextAnnotations((prev) => prev.filter((t) => t.id !== selectedId));
        setDimLines((prev) => prev.filter((d) => d.id !== selectedId));
        setDoors((prev) => prev.filter((d, i) => (d.id || `door-${i}`) !== selectedId));
        setCustomPatches((prev) => prev.filter((p) => p.id !== selectedId));
        updateCurrentUnit((u) => ({
          ...u,
          walls: u.walls.filter((w) => w.id !== selectedId),
          windows: u.windows.filter((w) => w.id !== selectedId),
        }));
        setSelectedId(null);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
        if (selectedId) {
          e.preventDefault();
          handleCopySelected();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
        if (clipboard) {
          e.preventDefault();
          handlePasteClipboard();
        }
      } else if (e.key === 'Escape') {
        setShowHelpModal(false);
        setPendingCatalogItem(null);
        setDraftPolyline([]);
        setMeasurePts([]);
        setCalibratePts([]);
        setOsnapPoint(null);
        setToolMode('select');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedId,
    clipboard,
    pushHistory,
    handleUndo,
    handleCopySelected,
    handlePasteClipboard,
  ]);

  const hitTestWorld = (
    pt: Point
  ): {
    kind:
      | 'text'
      | 'dim'
      | 'door'
      | 'furniture'
      | 'curved'
      | 'wall'
      | 'window'
      | 'patch';
    id: string;
  } | null => {
    // 1. Text annotations
    for (let i = textAnnotations.length - 1; i >= 0; i--) {
      const ta = textAnnotations[i];
      const estW = Math.max(60, ta.text.length * ta.fontSize * 0.9);
      const estH = ta.fontSize * 1.8;
      if (
        Math.abs(pt.x - ta.x) <= estW / 2 + 8 &&
        Math.abs(pt.y - ta.y) <= estH / 2 + 8
      ) {
        return { kind: 'text', id: ta.id };
      }
    }

    // 2. Editable Dimension Lines (when visible)
    if (showDims) {
      for (let i = dimLines.length - 1; i >= 0; i--) {
        const d = dimLines[i];
        const dx = d.x2 - d.x1;
        const dy = d.y2 - d.y1;
        const dist = Math.hypot(dx, dy);
        if (dist < 2) continue;
        const nx = -dy / dist;
        const ny = dx / dist;
        const a = { x: d.x1 + nx * d.offset, y: d.y1 + ny * d.offset };
        const b = { x: d.x2 + nx * d.offset, y: d.y2 + ny * d.offset };
        if (pointToSegmentDist(pt, a, b) <= 14) {
          return { kind: 'dim', id: d.id };
        }
      }
    }

    // 3. Interactive Doors (click on door swing area, leaf, or sliding/double jamb track!)
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
      const dt = d.doorType || 'swing';
      const pad = 18;
      const inJambBox =
        d.jambAxis === 'x'
          ? pt.x >= Math.min(d.jamb1, d.jamb2) - 6 &&
            pt.x <= Math.max(d.jamb1, d.jamb2) + 6 &&
            pt.y >= d.jambPos - pad &&
            pt.y <= d.jambPos + d.wallT + pad
          : pt.y >= Math.min(d.jamb1, d.jamb2) - 6 &&
            pt.y <= Math.max(d.jamb1, d.jamb2) + 6 &&
            pt.x >= d.jambPos - pad &&
            pt.x <= d.jambPos + d.wallT + pad;

      if (inJambBox) {
        return { kind: 'door', id: d.id || `door-${i}` };
      }

      if (dt === 'sliding') continue;

      if (dt === 'double_swing') {
        const halfW = d.w / 2;
        const swingSign =
          d.jambAxis === 'x'
            ? Math.sin((d.endDeg * Math.PI) / 180) >= 0
              ? 1
              : -1
            : Math.cos((d.endDeg * Math.PI) / 180) >= 0
              ? 1
              : -1;
        const inDoubleArc =
          d.jambAxis === 'x'
            ? pt.x >= Math.min(d.jamb1, d.jamb2) &&
              pt.x <= Math.max(d.jamb1, d.jamb2) &&
              (swingSign > 0
                ? pt.y >= d.jambPos && pt.y <= d.jambPos + d.wallT + halfW
                : pt.y <= d.jambPos + d.wallT && pt.y >= d.jambPos - halfW)
            : pt.y >= Math.min(d.jamb1, d.jamb2) &&
              pt.y <= Math.max(d.jamb1, d.jamb2) &&
              (swingSign > 0
                ? pt.x >= d.jambPos && pt.x <= d.jambPos + d.wallT + halfW
                : pt.x <= d.jambPos + d.wallT && pt.x >= d.jambPos - halfW);
        if (inDoubleArc) {
          return { kind: 'door', id: d.id || `door-${i}` };
        }
        continue;
      }

      const distToHinge = Math.hypot(pt.x - d.hx, pt.y - d.hy);
      if (distToHinge <= d.w * 0.85) {
        // Also verify click is roughly on the swing side
        const midRad = (((d.startDeg + d.endDeg) / 2) * Math.PI) / 180;
        const leafRad = (d.endDeg * Math.PI) / 180;
        const leafEnd = {
          x: d.hx + Math.cos(leafRad) * d.w,
          y: d.hy + Math.sin(leafRad) * d.w,
        };
        const arcMid = {
          x: d.hx + Math.cos(midRad) * (d.w * 0.6),
          y: d.hy + Math.sin(midRad) * (d.w * 0.6),
        };
        if (
          pointToSegmentDist(pt, { x: d.hx, y: d.hy }, leafEnd) <= 16 ||
          Math.hypot(pt.x - arcMid.x, pt.y - arcMid.y) <= d.w * 0.45
        ) {
          return { kind: 'door', id: d.id || `door-${i}` };
        }
      }
    }

    // 4. Furniture top-down by zLayer
    const zWeight = { rug: 0, chair: 1, furniture: 2, table: 3, decor: 4 };
    const sorted = [...furniture].sort(
      (a, b) => zWeight[b.zLayer] - zWeight[a.zLayer]
    );
    for (const f of sorted) {
      const dx = pt.x - f.x;
      const dy = pt.y - f.y;
      const rad = (-f.rotation * Math.PI) / 180;
      const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
      if (Math.abs(lx) <= f.width / 2 + 6 && Math.abs(ly) <= f.depth / 2 + 6) {
        return { kind: 'furniture', id: f.id };
      }
    }

    // 5. Curved / Wall Cabinets
    for (const c of curvedCabinets) {
      for (let i = 0; i < c.points.length - 1; i++) {
        if (
          pointToSegmentDist(pt, c.points[i], c.points[i + 1]) <=
          c.depth / 2 + 8
        ) {
          return { kind: 'curved', id: c.id };
        }
      }
    }

    // 6. Custom / CAD Walls & Windows (selectable for deletion)
    for (let i = unit.windows.length - 1; i >= 0; i--) {
      const win = unit.windows[i];
      if (!win.id) continue;
      if (
        win.horiz
          ? pt.x >= win.x1 - 4 && pt.x <= win.x2 + 4 && pt.y >= win.y1 - 4 && pt.y <= win.y1 + win.t + 4
          : pt.x >= win.x1 - 4 && pt.x <= win.x1 + win.t + 4 && pt.y >= win.y1 - 4 && pt.y <= win.y2 + 4
      ) {
        return { kind: 'window' as const, id: win.id };
      }
    }
    for (let i = unit.walls.length - 1; i >= 0; i--) {
      const w = unit.walls[i];
      if (!w.id || w.locked) continue;
      if (pt.x >= w.x - 3 && pt.x <= w.x + w.w + 3 && pt.y >= w.y - 3 && pt.y <= w.y + w.h + 3) {
        return { kind: 'wall' as const, id: w.id };
      }
    }

    // 7. Unlocked Floor Patches (ALWAYS lowest Z-layer hit priority; locked patches are completely click-through!)
    for (let i = customPatches.length - 1; i >= 0; i--) {
      const p = customPatches[i];
      if (p.locked) continue;
      if (pointInPolygon(pt, getPatchPoints(p))) {
        return { kind: 'patch' as const, id: p.id };
      }
    }
    return null;
  };

  // Wall Auto-Snap for Furniture Drag
  const applyWallSnap = (
    item: FurnitureItem,
    nx: number,
    ny: number
  ): { x: number; y: number; guides: SnapGuide[] } => {
    if (!snapToWalls || unit.walls.length === 0) {
      return { x: nx, y: ny, guides: [] };
    }
    const rad = (item.rotation * Math.PI) / 180;
    const cosA = Math.abs(Math.cos(rad));
    const sinA = Math.abs(Math.sin(rad));
    const hw = (item.width * cosA + item.depth * sinA) / 2;
    const hh = (item.width * sinA + item.depth * cosA) / 2;

    const snapDist = 22;
    let bestDx = snapDist + 1;
    let bestDy = snapDist + 1;
    let sx = nx;
    let sy = ny;
    let guideX: SnapGuide | null = null;
    let guideY: SnapGuide | null = null;

    for (const w of unit.walls) {
      if (w.h >= w.w && ny + hh > w.y - 12 && ny - hh < w.y + w.h + 12) {
        const rightFace = w.x + w.w;
        const leftFace = w.x;
        const dLeftToRight = Math.abs(nx - hw - rightFace);
        if (dLeftToRight < bestDx) {
          bestDx = dLeftToRight;
          sx = rightFace + hw;
          guideX = {
            axis: 'x',
            pos: rightFace,
            from: Math.min(w.y, ny - hh - 20),
            to: Math.max(w.y + w.h, ny + hh + 20),
          };
        }
        const dRightToLeft = Math.abs(nx + hw - leftFace);
        if (dRightToLeft < bestDx) {
          bestDx = dRightToLeft;
          sx = leftFace - hw;
          guideX = {
            axis: 'x',
            pos: leftFace,
            from: Math.min(w.y, ny - hh - 20),
            to: Math.max(w.y + w.h, ny + hh + 20),
          };
        }
      }
      if (w.w >= w.h && nx + hw > w.x - 12 && nx - hw < w.x + w.w + 12) {
        const bottomFace = w.y + w.h;
        const topFace = w.y;
        const dTopToBottom = Math.abs(ny - hh - bottomFace);
        if (dTopToBottom < bestDy) {
          bestDy = dTopToBottom;
          sy = bottomFace + hh;
          guideY = {
            axis: 'y',
            pos: bottomFace,
            from: Math.min(w.x, nx - hw - 20),
            to: Math.max(w.x + w.w, nx + hw + 20),
          };
        }
        const dBottomToTop = Math.abs(ny + hh - topFace);
        if (dBottomToTop < bestDy) {
          bestDy = dBottomToTop;
          sy = topFace - hh;
          guideY = {
            axis: 'y',
            pos: topFace,
            from: Math.min(w.x, nx - hw - 20),
            to: Math.max(w.x + w.w, nx + hw + 20),
          };
        }
      }
    }

    const guides: SnapGuide[] = [];
    if (guideX) guides.push(guideX);
    if (guideY) guides.push(guideY);
    return { x: sx, y: sy, guides };
  };

  const loadRasterInkDataUrl = async (dataUrl: string, fileLabel?: string) => {
    showToast('正在自動去白底並萃取透明建築墨線層...');
    const extracted = await extractTransparentInk(dataUrl, 218);
    const img = await loadImage(extracted.transparentInkDataUrl);
    inkImgCacheRef.current.set(extracted.transparentInkDataUrl, img);

    const pxPerCm = Math.max(
      extracted.naturalWidth / 900,
      extracted.naturalHeight / 680
    );
    const iwCm = extracted.naturalWidth / pxPerCm;
    const ihCm = extracted.naturalHeight / pxPerCm;

    setUnitId('CUSTOM');
    setUnits((prev) =>
      prev.map((u) =>
        u.id === 'CUSTOM'
          ? {
              ...u,
              W: 1000,
              H: 760,
              interior: { x: 40, y: 40, w: 920, h: 680 },
              walls: [],
              windows: [],
              columns: [],
            }
          : u
      )
    );
    setViewMode('studio3d');
    setFurniture([]);
    setCurvedCabinets([]);
    setTextAnnotations([]);
    setDimLines([]);
    setDoors([]);
    setVectorUnderlay(null);
    setSelectedId(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setCustomInk({
      originalDataUrl: dataUrl,
      transparentInkDataUrl: extracted.transparentInkDataUrl,
      naturalWidth: extracted.naturalWidth,
      naturalHeight: extracted.naturalHeight,
      pxPerCm,
      offsetX: (1000 - iwCm) / 2,
      offsetY: (760 - ihCm) / 2,
      opacity: 1,
      zoneMasks: [],
    });
    if (fileLabel) setProjectName(fileLabel);
    setShowStartHub(false);
    setIsDirty(true);
    setMobileDrawer('none');
    setToolMode('calibrate');
    setCalibratePts([]);
    showToast('已去白底！請先點選圖上兩點（如門寬 90cm）完成 1:1 比例校準，或按取消跳過');
  };

  const applyConvertedVectorPlan = (
    plan: ReturnType<typeof buildArchFromVectors>,
    fileLabel: string,
    startCalibrateAfter = false
  ) => {
    setUnitId('CUSTOM');
    setUnits((prev) =>
      prev.map((u) =>
        u.id === 'CUSTOM'
          ? {
              ...u,
              name: `${fileLabel} (向量戶型)`,
              W: plan.W,
              H: plan.H,
              interior: plan.interior,
              walls: plan.walls,
              windows: [],
              columns: [],
            }
          : u
      )
    );
    setViewMode('studio3d');
    setFurniture([]);
    setCurvedCabinets([]);
    setCustomInk(null);
    setVectorUnderlay(plan.underlay);
    setDoors(plan.doors);
    setTextAnnotations(plan.texts);
    setDimLines([]);
    setSelectedId(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setProjectName(fileLabel);
    setShowStartHub(false);
    setIsDirty(true);
    setMobileDrawer('none');
    if (startCalibrateAfter) {
      setToolMode('calibrate');
      setCalibratePts([]);
      showToast(
        `已匯入向量檔（${plan.stats.wallCount} 道牆、${plan.stats.doorCount} 扇門），請點兩端點校準 1:1 比例`
      );
    } else {
      setToolMode('select');
      showToast(
        `已匯入 1:1 向量戶型！自動辨識 ${plan.stats.wallCount} 道實牆、${plan.stats.doorCount} 扇互動門、${plan.stats.snapCount} 個鎖點`
      );
    }
  };

  const handleConfirmDxf = (unitChoice: DxfUnitChoice) => {
    if (!pendingCadImport?.textContent) return;
    const raw = parseDxfText(pendingCadImport.textContent, unitChoice);
    const label = pendingCadImport.fileName.replace(/\.dxf$/i, '');
    const plan = buildArchFromVectors(raw, pendingCadImport.fileName, 'dxf');
    setPendingCadImport(null);
    applyConvertedVectorPlan(plan, label, false);
  };

  const handleConfirmPdf = async (
    scaleRatio: number,
    startCalibrateAfter: boolean
  ) => {
    if (!pendingCadImport?.arrayBuffer) return;
    const label = pendingCadImport.fileName.replace(/\.pdf$/i, '');
    const buf = pendingCadImport.arrayBuffer;
    const fName = pendingCadImport.fileName;
    setPendingCadImport(null);
    showToast('正在解析 PDF 向量線段與建築結構...');
    try {
      const res = await parseVectorPdf(buf, scaleRatio);
      if (res.isRasterFallback) {
        await loadRasterInkDataUrl(res.rasterDataUrl, label);
        showToast('偵測為掃描影像 PDF，已自動轉為去背墨線圖模式！');
      } else {
        const plan = buildArchFromVectors(res.raw, fName, 'pdf');
        applyConvertedVectorPlan(plan, label, startCalibrateAfter);
      }
    } catch {
      showToast('PDF 解析失敗，請確認檔案未加密或改以 DXF / PNG 匯入');
    }
  };

  const handleAutoDetectInkWalls = async () => {
    if (!customInk) {
      showToast('請先上傳黑白墨線圖');
      return;
    }
    showToast('正在從墨線圖自動偵測實心牆體與鎖點...');
    const detected = await detectWallsFromRasterInk(
      customInk.transparentInkDataUrl,
      customInk.offsetX,
      customInk.offsetY,
      customInk.pxPerCm
    );
    if (detected.length === 0) {
      showToast('未偵測到明顯實心牆段，可使用「畫實牆」手動快速補牆');
      return;
    }
    pushHistory();
    updateCurrentUnit((u) => ({
      ...u,
      walls: [
        ...u.walls.filter((w) => !w.id?.startsWith('ink-wall-')),
        ...detected,
      ],
    }));
    const colCount = detected.filter((w) => w.id?.startsWith('ink-wall-col-')).length;
    const wallCount = detected.length - colCount;
    showToast(
      colCount > 0
        ? `已精準偵測 ${colCount} 座獨立柱／厚牆塊與 ${wallCount} 道相接實牆！點選可拖曳或拉端點微調`
        : `已精準偵測 ${wallCount} 道實牆並貼合底圖！點選牆線可拖曳或拉端點微調`
    );
  };

  const applyCalibration = (realCm: number) => {
    if (calibratePts.length < 2 || realCm <= 5) return;
    const [p1, p2] = calibratePts;
    const distCmCurrent = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    if (distCmCurrent < 2) return;
    const ratio = realCm / distCmCurrent; // target / current

    if (customInk) {
      const prevOffsetX = customInk.offsetX;
      const prevOffsetY = customInk.offsetY;
      const nextPxPerCm = customInk.pxPerCm / ratio;
      const iwCm = customInk.naturalWidth / nextPxPerCm;
      const ihCm = customInk.naturalHeight / nextPxPerCm;
      const nextW = Math.max(900, Math.round(iwCm + 140));
      const nextH = Math.max(700, Math.round(ihCm + 140));
      const nextOffsetX = (nextW - iwCm) / 2;
      const nextOffsetY = (nextH - ihCm) / 2;
      const mapInkX = (vx: number) =>
        Math.round(((vx - prevOffsetX) * ratio + nextOffsetX) * 2) / 2;
      const mapInkY = (vy: number) =>
        Math.round(((vy - prevOffsetY) * ratio + nextOffsetY) * 2) / 2;

      updateCurrentUnit((u) => ({
        ...u,
        W: nextW,
        H: nextH,
        interior: { x: 40, y: 40, w: nextW - 80, h: nextH - 80 },
        walls: u.walls.map((w) => ({
          ...w,
          x: mapInkX(w.x),
          y: mapInkY(w.y),
          w: Math.max(6, Math.round(w.w * ratio * 2) / 2),
          h: Math.max(6, Math.round(w.h * ratio * 2) / 2),
        })),
        windows: u.windows.map((win) => ({
          ...win,
          x1: mapInkX(win.x1),
          y1: mapInkY(win.y1),
          x2: mapInkX(win.x2),
          y2: mapInkY(win.y2),
        })),
      }));
      setDoors((prev) =>
        prev.map((d) => ({
          ...d,
          hx: Math.round(mapInkX(d.hx)),
          hy: Math.round(mapInkY(d.hy)),
          w: Math.max(50, Math.round(d.w * ratio)),
          jamb1: d.jambAxis === 'x' ? Math.round(mapInkX(d.jamb1)) : Math.round(mapInkY(d.jamb1)),
          jamb2: d.jambAxis === 'x' ? Math.round(mapInkX(d.jamb2)) : Math.round(mapInkY(d.jamb2)),
          jambPos: d.jambAxis === 'x' ? Math.round(mapInkY(d.jambPos)) : Math.round(mapInkX(d.jambPos)),
        }))
      );
      setCustomInk((prev) =>
        prev
          ? {
              ...prev,
              pxPerCm: nextPxPerCm,
              offsetX: nextOffsetX,
              offsetY: nextOffsetY,
            }
          : prev
      );
    } else if (vectorUnderlay) {
      // Rescale entire imported vector PDF/DXF geometry uniformly around canvas center!
      const cx = unit.W / 2;
      const cy = unit.H / 2;
      const nextW = Math.max(760, Math.round(unit.W * ratio));
      const nextH = Math.max(580, Math.round(unit.H * ratio));
      const ncx = nextW / 2;
      const ncy = nextH / 2;
      const mapX = (vx: number) => Math.round((vx - cx) * ratio + ncx);
      const mapY = (vy: number) => Math.round((vy - cy) * ratio + ncy);

      updateCurrentUnit((u) => ({
        ...u,
        W: nextW,
        H: nextH,
        interior: {
          x: mapX(u.interior.x),
          y: mapY(u.interior.y),
          w: Math.round(u.interior.w * ratio),
          h: Math.round(u.interior.h * ratio),
        },
        walls: u.walls.map((w) => ({
          ...w,
          x: mapX(w.x),
          y: mapY(w.y),
          w: Math.max(8, Math.round(w.w * ratio)),
          h: Math.max(8, Math.round(w.h * ratio)),
        })),
        windows: u.windows.map((win) => ({
          ...win,
          x1: mapX(win.x1),
          y1: mapY(win.y1),
          x2: mapX(win.x2),
          y2: mapY(win.y2),
        })),
      }));
      setVectorUnderlay((prev) =>
        prev
          ? {
              ...prev,
              segments: prev.segments.map((s) => ({
                ...s,
                x1: mapX(s.x1),
                y1: mapY(s.y1),
                x2: mapX(s.x2),
                y2: mapY(s.y2),
              })),
              snapPoints: prev.snapPoints.map((sp) => ({
                x: mapX(sp.x),
                y: mapY(sp.y),
              })),
            }
          : prev
      );
      setDoors((prev) =>
        prev.map((d) => ({
          ...d,
          hx: mapX(d.hx),
          hy: mapY(d.hy),
          w: Math.max(50, Math.round(d.w * ratio)),
          jamb1: d.jambAxis === 'x' ? mapX(d.jamb1) : mapY(d.jamb1),
          jamb2: d.jambAxis === 'x' ? mapX(d.jamb2) : mapY(d.jamb2),
          jambPos: d.jambAxis === 'x' ? mapY(d.jambPos) : mapX(d.jambPos),
        }))
      );
      setTextAnnotations((prev) =>
        prev.map((t) => ({ ...t, x: mapX(t.x), y: mapY(t.y) }))
      );
    }

    setCalibratePts([]);
    setToolMode('select');
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setIsDirty(true);
    showToast(`已完成 1:1 比例校準（實測基準 ${realCm} cm）！所有家具圖塊皆精準對應實寸`);
  };

  const handleUploadInk = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();

    if (lower.endsWith('.dxf')) {
      const textContent = await file.text();
      setPendingCadImport({ kind: 'dxf', fileName: file.name, textContent });
      e.target.value = '';
      return;
    }

    if (lower.endsWith('.pdf')) {
      const arrayBuffer = await file.arrayBuffer();
      setPendingCadImport({ kind: 'pdf', fileName: file.name, arrayBuffer });
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = async () => {
      await loadRasterInkDataUrl(
        String(reader.result),
        file.name.replace(/\.[^.]+$/, '')
      );
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  // --- DOOR DIRECTION FLIP HELPERS ---
  const flipDoorHinge = (door: ArchDoor): ArchDoor => {
    // Swap left/right hinge across the opening while keeping inward/outward side!
    const isH = door.jambAxis === 'x';
    const nextHx = isH
      ? Math.abs(door.hx - door.jamb1) < Math.abs(door.hx - door.jamb2)
        ? door.jamb2
        : door.jamb1
      : door.hx;
    const nextHy = !isH
      ? Math.abs(door.hy - door.jamb1) < Math.abs(door.hy - door.jamb2)
        ? door.jamb2
        : door.jamb1
      : door.hy;

    // Mirror startDeg across the opening direction
    const nextStart = (door.startDeg + 180) % 360;
    return {
      ...door,
      hx: nextHx,
      hy: nextHy,
      startDeg: nextStart,
      ccw: !door.ccw,
    };
  };

  const flipDoorSwingInOut = (door: ArchDoor): ArchDoor => {
    // Flip 180 degrees on endDeg (inward <-> outward)
    const nextEnd = (door.endDeg + 180) % 360;
    const isH = door.jambAxis === 'x';
    const nextHy = isH
      ? door.hy === door.jambPos
        ? door.jambPos + door.wallT
        : door.jambPos
      : door.hy;
    const nextHx = !isH
      ? door.hx === door.jambPos
        ? door.jambPos + door.wallT
        : door.jambPos
      : door.hx;
    return {
      ...door,
      hx: nextHx,
      hy: nextHy,
      endDeg: nextEnd,
      ccw: !door.ccw,
    };
  };

  // --- CANVAS POINTER HANDLERS (Smooth Multi-Touch Pinch-Zoom, Two-Finger Pan & Single-Finger Edit) ---
  const handlePointerDown = async (e: React.PointerEvent<HTMLCanvasElement>) => {
    setFileMenuOpen(false);
    setUnitMenuOpen(false);

    // Track active touch/pen pointers for fluid two-finger pinch-zoom & pan
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (activePointersRef.current.size === 2) {
      // Entering two-finger gesture: cancel any in-progress single-finger drag or draft so furniture doesn't jump!
      dragRef.current = null;
      setDraftWall(null);
      setSnapGuides([]);
      const pts = Array.from(activePointersRef.current.values());
      const rect = e.currentTarget.getBoundingClientRect();
      pinchRef.current = {
        startDist: Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)),
        startMidX: (pts[0].x + pts[1].x) / 2,
        startMidY: (pts[0].y + pts[1].y) / 2,
        startZoom: zoom,
        startPanX: pan.x,
        startPanY: pan.y,
        centerX: rect.left + rect.width / 2,
        centerY: rect.top + rect.height / 2,
      };
      return;
    }

    if (activePointersRef.current.size > 2) {
      return;
    }

    if (viewMode === 'iso') {
      dragRef.current = {
        kind: 'pan',
        startScreenX: e.clientX,
        startScreenY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
        origItemX: 0,
        origItemY: 0,
        moved: false,
      };
      return;
    }

    const rawPt = screenToWorld(e.clientX, e.clientY);

    // 0. Text Tool
    if (toolMode === 'text') {
      pushHistory();
      const newText: TextAnnotation = {
        id: uid('txt'),
        text: '空間備註文字',
        x: Math.round(rawPt.x),
        y: Math.round(rawPt.y),
        fontFamily: 'noto_sans',
        fontWeight: 300,
        fontSize: 18,
        color: '#2A241F',
      };
      setTextAnnotations((prev) => [...prev, newText]);
      setSelectedId(newText.id);
      setToolMode('select');
      showToast('已新增細黑體文字！可於下方修改內容、字體或加粗一級');
      return;
    }

    // 0. Click-to-Place Pending Catalog Block (先選圖塊，再於畫布點擊放置位置才創建！)
    if (pendingCatalogItem) {
      pushHistory();
      const newItem: FurnitureItem = {
        id: uid('f'),
        type: pendingCatalogItem.type,
        label: pendingCatalogItem.label,
        x: Math.round(rawPt.x),
        y: Math.round(rawPt.y),
        width: pendingCatalogItem.defaultWidth,
        depth: pendingCatalogItem.defaultDepth,
        height3d: pendingCatalogItem.height3d,
        rotation: 0,
        color: pendingCatalogItem.defaultColor,
        shadeColor: pendingCatalogItem.defaultShade,
        zLayer: pendingCatalogItem.zLayer,
      };
      setFurniture((prev) => [...prev, newItem]);
      setSelectedId(newItem.id);
      setPendingCatalogItem(null);
      setHoverWorldPt(null);
      setToolMode('select');
      showToast(`已放置「${newItem.label}」！可直接拖曳微調、旋轉或複製`);
      return;
    }

    // 1. CAD Endpoint OSNAP Dimension Tool (永久保留＋可改數值！)
    if (toolMode === 'measure') {
      const snappedPt = findOsnapPoint(rawPt, true) || rawPt;
      if (measurePts.length === 0) {
        setMeasurePts([snappedPt]);
        showToast('已鎖定起點，請點選終點建立可編輯尺寸線');
      } else {
        const p1 = measurePts[0];
        pushHistory();
        const newDim: DimensionLineItem = {
          id: uid('dim'),
          x1: Math.round(p1.x),
          y1: Math.round(p1.y),
          x2: Math.round(snappedPt.x),
          y2: Math.round(snappedPt.y),
          offset: -22,
        };
        setDimLines((prev) => [...prev, newDim]);
        setShowDims(true);
        setSelectedId(newDim.id);
        setMeasurePts([]);
        setOsnapPoint(null);
        setToolMode('select');
        showToast('已建立尺寸標註線！可於下方自由修改顯示數值或偏移');
      }
      return;
    }

    // Helper: 將「沿牆繪製的靠牆側折線」自動往室內側內縮 depth/2，使櫃體靠牆背板 100% 切齊建立的線條！
    const offsetWallPolylineToCenterline = (
      pts: Point[],
      depth: number
    ): { centerPts: Point[]; sideSign: 1 | -1 } => {
      if (pts.length < 2) return { centerPts: pts, sideSign: 1 };
      const segs: { p1: Point; p2: Point; tx: number; ty: number; nx: number; ny: number }[] = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const dx = pts[i + 1].x - pts[i].x;
        const dy = pts[i + 1].y - pts[i].y;
        const len = Math.hypot(dx, dy);
        if (len < 1) continue;
        const tx = dx / len;
        const ty = dy / len;
        segs.push({ p1: pts[i], p2: pts[i + 1], tx, ty, nx: -ty, ny: tx });
      }
      if (segs.length === 0) return { centerPts: pts, sideSign: 1 };

      const isInsideWall = (px: number, py: number) =>
        unit.walls.some(
          (w) => px >= w.x + 0.5 && px <= w.x + w.w - 0.5 && py >= w.y + 0.5 && py <= w.y + w.h - 0.5
        );

      let plusWallHits = 0;
      let minusWallHits = 0;
      for (const s of segs) {
        const mx = (s.p1.x + s.p2.x) / 2;
        const my = (s.p1.y + s.p2.y) / 2;
        if (isInsideWall(mx + s.nx * 8, my + s.ny * 8)) plusWallHits++;
        if (isInsideWall(mx - s.nx * 8, my - s.ny * 8)) minusWallHits++;
      }

      let sideSign: 1 | -1 = 1;
      if (plusWallHits !== minusWallHits) {
        sideSign = plusWallHits < minusWallHits ? 1 : -1;
      } else if (segs.length >= 2) {
        // Concave interior of the first L-turn is naturally the room side
        const cross = segs[0].tx * segs[1].ty - segs[0].ty * segs[1].tx;
        if (Math.abs(cross) > 0.05) {
          sideSign = cross > 0 ? 1 : -1;
        }
      } else {
        // Fallback: face toward room center
        const s = segs[0];
        const mx = (s.p1.x + s.p2.x) / 2;
        const my = (s.p1.y + s.p2.y) / 2;
        const dPlus = Math.hypot(mx + s.nx * 20 - unit.W / 2, my + s.ny * 20 - unit.H / 2);
        const dMinus = Math.hypot(mx - s.nx * 20 - unit.W / 2, my - s.ny * 20 - unit.H / 2);
        sideSign = dPlus <= dMinus ? 1 : -1;
      }

      const dHalf = depth / 2;
      const offsetLines = segs.map((s) => ({
        ax: s.p1.x + sideSign * dHalf * s.nx,
        ay: s.p1.y + sideSign * dHalf * s.ny,
        bx: s.p2.x + sideSign * dHalf * s.nx,
        by: s.p2.y + sideSign * dHalf * s.ny,
        tx: s.tx,
        ty: s.ty,
      }));

      const out: Point[] = [
        { x: Math.round(offsetLines[0].ax * 2) / 2, y: Math.round(offsetLines[0].ay * 2) / 2 },
      ];
      for (let i = 0; i < offsetLines.length - 1; i++) {
        const l1 = offsetLines[i];
        const l2 = offsetLines[i + 1];
        const det = l1.tx * l2.ty - l1.ty * l2.tx;
        if (Math.abs(det) > 0.05) {
          const dx = l2.ax - l1.ax;
          const dy = l2.ay - l1.ay;
          const t = (dx * l2.ty - dy * l2.tx) / det;
          out.push({
            x: Math.round((l1.ax + t * l1.tx) * 2) / 2,
            y: Math.round((l1.ay + t * l1.ty) * 2) / 2,
          });
        } else {
          out.push({
            x: Math.round(((l1.bx + l2.ax) / 2) * 2) / 2,
            y: Math.round(((l1.by + l2.ay) / 2) * 2) / 2,
          });
        }
      }
      const last = offsetLines[offsetLines.length - 1];
      out.push({ x: Math.round(last.bx * 2) / 2, y: Math.round(last.by * 2) / 2 });
      return { centerPts: out, sideSign };
    };

    // 2. Wall-Locked Straight Cabinet (I-Shape: 2 OSNAP clicks -> back edge strictly flush on drawn wall line!)
    if (toolMode === 'wall_cabinet_i') {
      const snappedPt = findOsnapPoint(rawPt, false) || rawPt;
      if (draftPolyline.length === 0) {
        setDraftPolyline([snappedPt]);
        showToast('已鎖定靠牆起點，請點選牆面終點建立一字櫃');
      } else {
        const p1 = draftPolyline[0];
        let p2 = snappedPt;
        if (Math.abs(p2.x - p1.x) < 12) p2 = { x: p1.x, y: p2.y };
        if (Math.abs(p2.y - p1.y) < 12) p2 = { x: p2.x, y: p1.y };
        const len = Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y));
        if (len >= 20) {
          pushHistory();
          const isWardrobe = activeWallCabinetType === 'wardrobe';
          const cabDepth = isWardrobe ? 60 : 42;
          const { centerPts, sideSign } = offsetWallPolylineToCenterline([p1, p2], cabDepth);
          const baseDeg =
            ((Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI + 360) % 360;
          const deg = Math.round(sideSign === 1 ? baseDeg : (baseDeg + 180) % 360);
          const cx = (centerPts[0].x + centerPts[1].x) / 2;
          const cy = (centerPts[0].y + centerPts[1].y) / 2;
          const newCab: FurnitureItem = {
            id: uid('f'),
            type: activeWallCabinetType,
            label: isWardrobe ? '沿牆衣櫥' : '沿牆一字系統櫃',
            x: Math.round(cx * 2) / 2,
            y: Math.round(cy * 2) / 2,
            width: len,
            depth: cabDepth,
            height3d: isWardrobe ? 64 : 36,
            rotation: deg,
            color: isWardrobe ? '#DAC8B2' : '#D6C0A5',
            shadeColor: isWardrobe ? '#B59E84' : '#AE9476',
            zLayer: 'furniture',
          };
          setFurniture((prev) => [...prev, newCab]);
          setSelectedId(newCab.id);
          showToast(
            `已貼牆建立 ${len} cm ${isWardrobe ? '衣櫥' : '系統櫃'}（靠牆背板已切齊線條）！底部可隨時切換系統櫃／衣櫥`
          );
        }
        setDraftPolyline([]);
        setOsnapPoint(null);
        setToolMode('select');
      }
      return;
    }

    // 3. Wall-Locked L-Shape Cabinet (3 OSNAP clicks -> back edge strictly flush on drawn L wall lines!)
    if (toolMode === 'wall_cabinet_l') {
      const snappedPt = findOsnapPoint(rawPt, false) || rawPt;
      const nextPts = [...draftPolyline];
      if (nextPts.length > 0) {
        const last = nextPts[nextPts.length - 1];
        if (Math.abs(snappedPt.x - last.x) < 14) {
          nextPts.push({ x: last.x, y: snappedPt.y });
        } else if (Math.abs(snappedPt.y - last.y) < 14) {
          nextPts.push({ x: snappedPt.x, y: last.y });
        } else {
          nextPts.push(snappedPt);
        }
      } else {
        nextPts.push(snappedPt);
      }

      if (nextPts.length < 3) {
        setDraftPolyline(nextPts);
        showToast(
          nextPts.length === 1
            ? '請點選 L 型靠牆轉角端點'
            : '請點選 L 型靠牆終點（櫃背將自動切齊所繪線條）'
        );
      } else {
        pushHistory();
        const lDepth = 45;
        const { centerPts } = offsetWallPolylineToCenterline(nextPts, lDepth);
        const newLCab: CurvedCabinetItem = {
          id: uid('cab'),
          label: '沿牆 L 型轉角櫃',
          kind: 'cabinet',
          points: centerPts,
          depth: lDepth,
          cornerRadius: 0, // 預設直角 L 型，使用者可拉弧度變圓弧！
          color: '#D6C0A5',
          shadeColor: '#AE9476',
        };
        setCurvedCabinets((prev) => [...prev, newLCab]);
        setSelectedId(newLCab.id);
        setDraftPolyline([]);
        setOsnapPoint(null);
        setToolMode('select');
        showToast('已貼牆建立 L 型轉角櫃（靠牆側切齊線條）！下方可自由調深度或轉圓弧');
      }
      return;
    }

    // 4. Curved Polyline Cabinet (multi-segment with OSNAP!)
    if (toolMode === 'curved_cabinet') {
      const snappedPt = findOsnapPoint(rawPt, false) || rawPt;
      setDraftPolyline((prev) => {
        if (prev.length > 0) {
          const last = prev[prev.length - 1];
          const dx = Math.abs(snappedPt.x - last.x);
          const dy = Math.abs(snappedPt.y - last.y);
          if (dx < 16) return [...prev, { x: last.x, y: snappedPt.y }];
          if (dy < 16) return [...prev, { x: snappedPt.x, y: last.y }];
        }
        return [...prev, snappedPt];
      });
      return;
    }

    // 5. Magic Wand Floor / Tile Zone Fill -> Editable Polygon Floor Patch (always bottom Z-layer!)
    if (
      (toolMode === 'magic_floor' || toolMode === 'magic_tile') &&
      (unitId === 'CUSTOM' || unit.projectId === 'proj-custom')
    ) {
      const mat: SurfaceMaterial =
        toolMode === 'magic_floor' ? floorMat : tileMat;
      const label = toolMode === 'magic_floor' ? '魔術木地板區' : '魔術磁磚區';
      let polyData: {
        x: number;
        y: number;
        w: number;
        h: number;
        points: Point[];
      } | null = null;

      if (customInk) {
        const clickPx = (rawPt.x - customInk.offsetX) * customInk.pxPerCm;
        const clickPy = (rawPt.y - customInk.offsetY) * customInk.pxPerCm;
        polyData = await generateMagicZonePolygon(
          customInk.transparentInkDataUrl,
          clickPx,
          clickPy,
          customInk.offsetX,
          customInk.offsetY,
          customInk.pxPerCm
        );
      }

      pushHistory();
      const fallbackPts: Point[] = [
        { x: Math.round(rawPt.x - 130), y: Math.round(rawPt.y - 110) },
        { x: Math.round(rawPt.x + 130), y: Math.round(rawPt.y - 110) },
        { x: Math.round(rawPt.x + 130), y: Math.round(rawPt.y + 110) },
        { x: Math.round(rawPt.x - 130), y: Math.round(rawPt.y + 110) },
      ];
      const finalPts = polyData?.points || fallbackPts;
      const bounds = polyData
        ? { x: polyData.x, y: polyData.y, w: polyData.w, h: polyData.h }
        : computePatchBounds(finalPts);
      const newPatch: CustomFloorPatch = {
        id: uid('patch'),
        label,
        ...bounds,
        points: finalPts,
        material: mat,
        zoneKind: toolMode === 'magic_tile' ? 'tile' : 'floor',
        locked: false,
      };
      setCustomPatches((prev) => [...prev, newPatch]);
      setSelectedId(newPatch.id);
      setToolMode('select');
      showToast(
        polyData
          ? `已建立 ${finalPts.length} 節點可調地坪！可拖曳白點調整、點綠＋新增節點，完成後點「鎖定地坪」`
          : '邊界未封閉，已建立 4 節點可調地坪！拖曳白點或點綠＋新增節點即可貼合房間'
      );
      return;
    }

    // 0b. Smart Drag-to-Create Solid Wall, Window, or Interactive Door
    // (起點與終點自動吸附鄰近牆面，吸附到牆線短邊時自動置中對齊牆厚中心！)
    if (toolMode === 'draw_wall' || toolMode === 'place_window' || toolMode === 'place_door') {
      const openingSnap =
        toolMode === 'place_window' || toolMode === 'place_door'
          ? findWallOpeningSnap(rawPt)
          : null;
      const snappedPt =
        openingSnap?.snapped
          ? openingSnap.pt
          : findOsnapPoint(rawPt, false) || rawPt;
      setDraftWall({
        x1: Math.round(snappedPt.x * 2) / 2,
        y1: Math.round(snappedPt.y * 2) / 2,
        x2: Math.round(snappedPt.x * 2) / 2,
        y2: Math.round(snappedPt.y * 2) / 2,
        thick: openingSnap?.snapped ? openingSnap.wallT : wallThickness,
        kind:
          toolMode === 'draw_wall'
            ? 'wall'
            : toolMode === 'place_door'
              ? 'door'
              : 'window',
        snapHoriz: openingSnap?.snapped ? openingSnap.horiz : undefined,
      });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // 6. Two-point 1:1 Scale Calibration (Visual Floating Wizard, supports BOTH Raster Ink & Vector PDF/DXF!)
    if (toolMode === 'calibrate') {
      if (!customInk && !vectorUnderlay) {
        showToast('請先匯入墨線圖、PDF 或 DXF 再進行 1:1 比例校準');
        return;
      }
      const snappedPt = findOsnapPoint(rawPt, false) || rawPt;
      if (calibratePts.length === 0 || calibratePts.length >= 2) {
        setCalibratePts([snappedPt]);
        showToast('已鎖定起點，請點選終點（例如同一扇門的另一側或牆角）');
      } else {
        setCalibratePts([calibratePts[0], snappedPt]);
        showToast('已選取兩點！請在上方浮動列點選「房門 90cm / 大門 100cm」或輸入實際公分數');
      }
      return;
    }

    // 7. Per-Room / Custom Floor Patch
    if (toolMode === 'floor_patch') {
      patchStartRef.current = rawPt;
      setDraftPatch({ x: rawPt.x, y: rawPt.y, w: 0, h: 0 });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }

    // 8. Check Selected Dimension Endpoint Grip Drag FIRST!
    if (showDims && selectedId) {
      const selDim = dimLines.find((d) => d.id === selectedId);
      if (selDim) {
        if (Math.hypot(rawPt.x - selDim.x1, rawPt.y - selDim.y1) <= 14) {
          dragRef.current = {
            kind: 'dim_end1',
            itemId: selDim.id,
            startScreenX: e.clientX,
            startScreenY: e.clientY,
            origPanX: pan.x,
            origPanY: pan.y,
            origItemX: selDim.x1,
            origItemY: selDim.y1,
            moved: false,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
        if (Math.hypot(rawPt.x - selDim.x2, rawPt.y - selDim.y2) <= 14) {
          dragRef.current = {
            kind: 'dim_end2',
            itemId: selDim.id,
            startScreenX: e.clientX,
            startScreenY: e.clientY,
            origPanX: pan.x,
            origPanY: pan.y,
            origItemX: selDim.x2,
            origItemY: selDim.y2,
            moved: false,
          };
          e.currentTarget.setPointerCapture(e.pointerId);
          return;
        }
      }
    }

    // 8b. Check Selected Wall Endpoint Grips FIRST (stretch / shorten wall onto ink!)
    if (selectedId) {
      const selWall = unit.walls.find((w) => w.id && w.id === selectedId);
      if (selWall) {
        const horiz = selWall.w >= selWall.h;
        const pStart = horiz
          ? { x: selWall.x, y: selWall.y + selWall.h / 2 }
          : { x: selWall.x + selWall.w / 2, y: selWall.y };
        const pEnd = horiz
          ? { x: selWall.x + selWall.w, y: selWall.y + selWall.h / 2 }
          : { x: selWall.x + selWall.w / 2, y: selWall.y + selWall.h };
        if (Math.hypot(rawPt.x - pStart.x, rawPt.y - pStart.y) <= 15) {
          dragRef.current = {
            kind: 'wall_start',
            itemId: selWall.id,
            startScreenX: e.clientX,
            startScreenY: e.clientY,
            origPanX: pan.x,
            origPanY: pan.y,
            origItemX: selWall.x,
            origItemY: selWall.y,
            origW: selWall.w,
            origH: selWall.h,
            moved: false,
          };
          return;
        }
        if (Math.hypot(rawPt.x - pEnd.x, rawPt.y - pEnd.y) <= 15) {
          dragRef.current = {
            kind: 'wall_end',
            itemId: selWall.id,
            startScreenX: e.clientX,
            startScreenY: e.clientY,
            origPanX: pan.x,
            origPanY: pan.y,
            origItemX: selWall.x,
            origItemY: selWall.y,
            origW: selWall.w,
            origH: selWall.h,
            moved: false,
          };
          return;
        }
      }

      // 8c. Check Selected Window Endpoint Grips (stretch / shorten window!)
      const selWin = unit.windows.find((w) => w.id && w.id === selectedId);
      if (selWin) {
        const wStart = selWin.horiz
          ? { x: selWin.x1, y: selWin.y1 + selWin.t / 2 }
          : { x: selWin.x1 + selWin.t / 2, y: selWin.y1 };
        const wEnd = selWin.horiz
          ? { x: selWin.x2, y: selWin.y1 + selWin.t / 2 }
          : { x: selWin.x1 + selWin.t / 2, y: selWin.y2 };
        if (Math.hypot(rawPt.x - wStart.x, rawPt.y - wStart.y) <= 15) {
          dragRef.current = {
            kind: 'window_start',
            itemId: selWin.id,
            startScreenX: e.clientX,
            startScreenY: e.clientY,
            origPanX: pan.x,
            origPanY: pan.y,
            origItemX: selWin.x1,
            origItemY: selWin.y1,
            origWin: { ...selWin },
            moved: false,
          };
          return;
        }
        if (Math.hypot(rawPt.x - wEnd.x, rawPt.y - wEnd.y) <= 15) {
          dragRef.current = {
            kind: 'window_end',
            itemId: selWin.id,
            startScreenX: e.clientX,
            startScreenY: e.clientY,
            origPanX: pan.x,
            origPanY: pan.y,
            origItemX: selWin.x1,
            origItemY: selWin.y1,
            origWin: { ...selWin },
            moved: false,
          };
          return;
        }
      }

      // 8d. Check Selected Unlocked Floor Patch Vertex Nodes & '+' Edge Midpoints (insert node!)
      const selPatch = customPatches.find(
        (cp) => cp.id === selectedId && !cp.locked
      );
      if (selPatch) {
        const pts = getPatchPoints(selPatch);
        for (let i = 0; i < pts.length; i++) {
          if (Math.hypot(rawPt.x - pts[i].x, rawPt.y - pts[i].y) <= 15) {
            dragRef.current = {
              kind: 'patch_vertex',
              itemId: selPatch.id,
              vertexIdx: i,
              startScreenX: e.clientX,
              startScreenY: e.clientY,
              origPanX: pan.x,
              origPanY: pan.y,
              origItemX: pts[i].x,
              origItemY: pts[i].y,
              origPts: pts.map((p) => ({ ...p })),
              moved: false,
            };
            return;
          }
        }
        for (let i = 0; i < pts.length; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % pts.length];
          if (Math.hypot(b.x - a.x, b.y - a.y) < 28) continue;
          const mx = Math.round((a.x + b.x) / 2);
          const my = Math.round((a.y + b.y) / 2);
          if (Math.hypot(rawPt.x - mx, rawPt.y - my) <= 14) {
            pushHistory();
            const nextPts = [
              ...pts.slice(0, i + 1),
              { x: mx, y: my },
              ...pts.slice(i + 1),
            ];
            setCustomPatches((prev) =>
              prev.map((cp) =>
                cp.id === selPatch.id
                  ? { ...cp, ...computePatchBounds(nextPts), points: nextPts }
                  : cp
              )
            );
            dragRef.current = {
              kind: 'patch_vertex',
              itemId: selPatch.id,
              vertexIdx: i + 1,
              startScreenX: e.clientX,
              startScreenY: e.clientY,
              origPanX: pan.x,
              origPanY: pan.y,
              origItemX: mx,
              origItemY: my,
              origPts: nextPts.map((p) => ({ ...p })),
              moved: true,
            };
            showToast('已於線段中點新增節點！拖曳即可貼合牆角');
            return;
          }
        }
      }
    }

    // 9. Select & Move
    const hit = hitTestWorld(rawPt);
    if (hit && hit.kind === 'text') {
      const target = textAnnotations.find((t) => t.id === hit.id);
      if (target) {
        setSelectedId(target.id);
        dragRef.current = {
          kind: 'text',
          itemId: target.id,
          startScreenX: e.clientX,
          startScreenY: e.clientY,
          origPanX: pan.x,
          origPanY: pan.y,
          origItemX: target.x,
          origItemY: target.y,
          moved: false,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    } else if (hit && hit.kind === 'door') {
      const targetDoor = doors.find((d, i) => (d.id || `door-${i}`) === hit.id);
      setSelectedId(hit.id);
      if (targetDoor) {
        dragRef.current = {
          kind: 'door',
          itemId: hit.id,
          startScreenX: e.clientX,
          startScreenY: e.clientY,
          origPanX: pan.x,
          origPanY: pan.y,
          origItemX: targetDoor.hx,
          origItemY: targetDoor.hy,
          origDoor: { ...targetDoor },
          moved: false,
        };
      }
      return;
    } else if (hit && (hit.kind === 'dim' || hit.kind === 'curved')) {
      setSelectedId(hit.id);
      return;
    } else if (hit && hit.kind === 'furniture') {
      const target = furniture.find((f) => f.id === hit.id);
      if (target) {
        setSelectedId(target.id);
        dragRef.current = {
          kind: 'furniture',
          itemId: target.id,
          startScreenX: e.clientX,
          startScreenY: e.clientY,
          origPanX: pan.x,
          origPanY: pan.y,
          origItemX: target.x,
          origItemY: target.y,
          moved: false,
        };
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
    }

    if (hit && hit.kind === 'wall') {
      const targetWall = unit.walls.find((w) => w.id === hit.id);
      setSelectedId(hit.id);
      if (targetWall) {
        dragRef.current = {
          kind: 'wall',
          itemId: hit.id,
          startScreenX: e.clientX,
          startScreenY: e.clientY,
          origPanX: pan.x,
          origPanY: pan.y,
          origItemX: targetWall.x,
          origItemY: targetWall.y,
          origW: targetWall.w,
          origH: targetWall.h,
          moved: false,
        };
      }
      return;
    }

    if (hit && hit.kind === 'window') {
      const targetWin = unit.windows.find((w) => w.id === hit.id);
      setSelectedId(hit.id);
      if (targetWin) {
        dragRef.current = {
          kind: 'window',
          itemId: hit.id,
          startScreenX: e.clientX,
          startScreenY: e.clientY,
          origPanX: pan.x,
          origPanY: pan.y,
          origItemX: targetWin.x1,
          origItemY: targetWin.y1,
          origWin: { ...targetWin },
          moved: false,
        };
      }
      return;
    }

    if (hit && hit.kind === 'patch') {
      const targetPatch = customPatches.find((p) => p.id === hit.id && !p.locked);
      if (targetPatch) {
        const pts = getPatchPoints(targetPatch);
        setSelectedId(targetPatch.id);
        dragRef.current = {
          kind: 'patch_move',
          itemId: targetPatch.id,
          startScreenX: e.clientX,
          startScreenY: e.clientY,
          origPanX: pan.x,
          origPanY: pan.y,
          origItemX: targetPatch.x,
          origItemY: targetPatch.y,
          origPts: pts.map((p) => ({ ...p })),
          moved: false,
        };
        return;
      }
    }

    // Touch double-tap on empty canvas smoothly resets view
    if (e.pointerType === 'touch') {
      const now = Date.now();
      const prevTap = lastTapRef.current;
      if (
        prevTap &&
        now - prevTap.time < 280 &&
        Math.hypot(e.clientX - prevTap.x, e.clientY - prevTap.y) < 28
      ) {
        lastTapRef.current = null;
        setZoom(1);
        setPan({ x: 0, y: 0 });
        setSelectedId(null);
        return;
      }
      lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
    }

    // Pan canvas
    setSelectedId(null);
    dragRef.current = {
      kind: 'pan',
      startScreenX: e.clientX,
      startScreenY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
      origItemX: 0,
      origItemY: 0,
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // 1. Two-finger Pinch-to-Zoom + Two-Finger Pan (simultaneous, focal-point locked, rAF-throttled!)
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (activePointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(activePointersRef.current.values());
      const p = pinchRef.current;
      const curDist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const curMidX = (pts[0].x + pts[1].x) / 2;
      const curMidY = (pts[0].y + pts[1].y) / 2;
      const nextZoom = Math.max(0.4, Math.min(4.0, p.startZoom * (curDist / p.startDist)));
      const ratio = nextZoom / p.startZoom;
      const startRelX = p.startMidX - p.centerX;
      const startRelY = p.startMidY - p.centerY;
      const curRelX = curMidX - p.centerX;
      const curRelY = curMidY - p.centerY;
      const nextPanX = curRelX - (startRelX - p.startPanX) * ratio;
      const nextPanY = curRelY - (startRelY - p.startPanY) * ratio;
      scheduleGestureUpdate({ zoom: nextZoom, pan: { x: nextPanX, y: nextPanY } });
      return;
    }

    // Only compute hover / OSNAP when actively in a drafting/measuring mode (avoids redundant 60Hz React re-renders during pan/select!)
    const isDraftingTool =
      toolMode === 'measure' ||
      toolMode === 'calibrate' ||
      toolMode === 'draw_wall' ||
      toolMode === 'place_window' ||
      toolMode === 'place_door' ||
      toolMode === 'wall_cabinet_i' ||
      toolMode === 'wall_cabinet_l' ||
      toolMode === 'curved_cabinet';

    if (viewMode !== 'iso' && (isDraftingTool || pendingCatalogItem || draftWall || (toolMode === 'floor_patch' && patchStartRef.current))) {
      const wp = screenToWorld(e.clientX, e.clientY);
      if (isDraftingTool || pendingCatalogItem) {
        setHoverWorldPt(wp);
        if (pendingCatalogItem) {
          setOsnapPoint(null);
        } else if (toolMode === 'place_door' || toolMode === 'place_window') {
          const ws = findWallOpeningSnap(wp);
          setOsnapPoint(ws.snapped ? ws.pt : null);
        } else {
          setOsnapPoint(findOsnapPoint(wp, toolMode === 'measure'));
        }
      }

      if (draftWall) {
        if (draftWall.kind === 'window' || draftWall.kind === 'door') {
          const horiz =
            Math.abs(wp.x - draftWall.x1) >= Math.abs(wp.y - draftWall.y1);
          const SNAP_END = 18;
          let endX = wp.x;
          let endY = wp.y;
          let nextY1 = draftWall.y1;
          let nextX1 = draftWall.x1;
          let nextThick = draftWall.thick;
          const guides: SnapGuide[] = [];
          let lockPt: Point | null = null;

          if (horiz) {
            let bestDist = SNAP_END;
            let snappedX: number | null = null;
            let shortEdgeCenterY: number | null = null;
            let shortEdgeThick: number | null = null;
            let gFrom = draftWall.y1 - 30;
            let gTo = draftWall.y1 + 30;

            for (const w of unit.walls) {
              if (w.y + w.h >= draftWall.y1 - 28 && w.y <= draftWall.y1 + 28) {
                const isWallHoriz = w.w >= w.h;
                for (const ex of [w.x, w.x + w.w]) {
                  const dist = Math.abs(wp.x - ex);
                  if (dist < bestDist) {
                    bestDist = dist;
                    snappedX = ex;
                    gFrom = Math.min(draftWall.y1, w.y) - 18;
                    gTo = Math.max(draftWall.y1, w.y + w.h) + 18;
                    // If endpoint snaps to a horizontal wall's SHORT EDGE, auto-center Y & adopt thickness!
                    if (isWallHoriz) {
                      shortEdgeCenterY = w.y + w.h / 2;
                      shortEdgeThick = Math.max(8, Math.min(30, Math.round(w.h)));
                    } else {
                      shortEdgeCenterY = null;
                      shortEdgeThick = null;
                    }
                  }
                }
              }
            }

            if (snappedX !== null) {
              endX = Math.round(snappedX * 2) / 2;
              if (shortEdgeCenterY !== null) {
                nextY1 = Math.round(shortEdgeCenterY * 2) / 2;
                if (shortEdgeThick !== null) nextThick = shortEdgeThick;
                guides.push({
                  axis: 'y',
                  pos: nextY1,
                  from: Math.min(draftWall.x1, endX) - 20,
                  to: Math.max(draftWall.x1, endX) + 20,
                });
              }
              endY = nextY1;
              guides.push({ axis: 'x', pos: endX, from: gFrom, to: gTo });
              lockPt = { x: endX, y: nextY1 };
            } else {
              endX = Math.round(wp.x);
              endY = nextY1;
            }
          } else {
            let bestDist = SNAP_END;
            let snappedY: number | null = null;
            let shortEdgeCenterX: number | null = null;
            let shortEdgeThick: number | null = null;
            let gFrom = draftWall.x1 - 30;
            let gTo = draftWall.x1 + 30;

            for (const w of unit.walls) {
              if (w.x + w.w >= draftWall.x1 - 28 && w.x <= draftWall.x1 + 28) {
                const isWallVert = w.h > w.w;
                for (const ey of [w.y, w.y + w.h]) {
                  const dist = Math.abs(wp.y - ey);
                  if (dist < bestDist) {
                    bestDist = dist;
                    snappedY = ey;
                    gFrom = Math.min(draftWall.x1, w.x) - 18;
                    gTo = Math.max(draftWall.x1, w.x + w.w) + 18;
                    // If endpoint snaps to a vertical wall's SHORT EDGE, auto-center X & adopt thickness!
                    if (isWallVert) {
                      shortEdgeCenterX = w.x + w.w / 2;
                      shortEdgeThick = Math.max(8, Math.min(30, Math.round(w.w)));
                    } else {
                      shortEdgeCenterX = null;
                      shortEdgeThick = null;
                    }
                  }
                }
              }
            }

            if (snappedY !== null) {
              endY = Math.round(snappedY * 2) / 2;
              if (shortEdgeCenterX !== null) {
                nextX1 = Math.round(shortEdgeCenterX * 2) / 2;
                if (shortEdgeThick !== null) nextThick = shortEdgeThick;
                guides.push({
                  axis: 'x',
                  pos: nextX1,
                  from: Math.min(draftWall.y1, endY) - 20,
                  to: Math.max(draftWall.y1, endY) + 20,
                });
              }
              endX = nextX1;
              guides.push({ axis: 'y', pos: endY, from: gFrom, to: gTo });
              lockPt = { x: nextX1, y: endY };
            } else {
              endX = nextX1;
              endY = Math.round(wp.y);
            }
          }

          setSnapGuides(guides);
          setOsnapPoint(lockPt);
          setDraftWall((prev) =>
            prev
              ? {
                  ...prev,
                  x1: nextX1,
                  y1: nextY1,
                  x2: endX,
                  y2: endY,
                  thick: nextThick,
                }
              : prev
          );
          return;
        }

        const snapped = findOsnapPoint(wp, false) || wp;
        setDraftWall((prev) =>
          prev
            ? { ...prev, x2: Math.round(snapped.x), y2: Math.round(snapped.y) }
            : prev
        );
        return;
      }

      if (toolMode === 'floor_patch' && patchStartRef.current) {
        const sx = patchStartRef.current.x;
        const sy = patchStartRef.current.y;
        setDraftPatch({
          x: Math.min(sx, wp.x),
          y: Math.min(sy, wp.y),
          w: Math.abs(wp.x - sx),
          h: Math.abs(wp.y - sy),
        });
        return;
      }
    } else if (osnapPoint) {
      setOsnapPoint(null);
    }

    const dr = dragRef.current;
    if (!dr) return;
    const dxScreen = e.clientX - dr.startScreenX;
    const dyScreen = e.clientY - dr.startScreenY;

    if (dr.kind === 'pan') {
      scheduleGestureUpdate({
        pan: { x: dr.origPanX + dxScreen, y: dr.origPanY + dyScreen },
      });
      return;
    }

    const rect = canvasRef.current!.getBoundingClientRect();
    const { scale } = getViewportTransform(
      rect.width,
      rect.height,
      unit,
      showDims,
      zoom,
      pan.x,
      pan.y
    );

    if (
      (dr.kind === 'dim_end1' || dr.kind === 'dim_end2') &&
      dr.itemId
    ) {
      if (!dr.moved && Math.hypot(dxScreen, dyScreen) > 3) {
        dr.moved = true;
        pushHistory();
      }
      const rawPt = screenToWorld(e.clientX, e.clientY);
      const snapped = findOsnapPoint(rawPt, true);
      setOsnapPoint(snapped);
      const targetPt = snapped || rawPt;
      setDimLines((prev) =>
        prev.map((d) => {
          if (d.id !== dr.itemId) return d;
          return dr.kind === 'dim_end1'
            ? {
                ...d,
                x1: Math.round(targetPt.x),
                y1: Math.round(targetPt.y),
                customLabel: undefined, // Clear manual text so live cm recalculates immediately!
              }
            : {
                ...d,
                x2: Math.round(targetPt.x),
                y2: Math.round(targetPt.y),
                customLabel: undefined,
              };
        })
      );
      return;
    }

    if (
      (dr.kind === 'wall' || dr.kind === 'wall_start' || dr.kind === 'wall_end') &&
      dr.itemId
    ) {
      if (!dr.moved && Math.hypot(dxScreen, dyScreen) > 2) {
        dr.moved = true;
        pushHistory();
      }
      const dxW = Math.round((dxScreen / scale) * 2) / 2;
      const dyW = Math.round((dyScreen / scale) * 2) / 2;
      const ow = dr.origW ?? 15;
      const oh = dr.origH ?? 15;
      const horiz = ow >= oh;

      updateCurrentUnit((u) => ({
        ...u,
        walls: u.walls.map((w) => {
          if (w.id !== dr.itemId) return w;
          if (dr.kind === 'wall') {
            return {
              ...w,
              x: dr.origItemX + dxW,
              y: dr.origItemY + dyW,
            };
          }
          if (dr.kind === 'wall_start') {
            if (horiz) {
              const newX = Math.min(dr.origItemX + ow - 15, dr.origItemX + dxW);
              return { ...w, x: newX, w: Math.max(15, dr.origItemX + ow - newX) };
            }
            const newY = Math.min(dr.origItemY + oh - 15, dr.origItemY + dyW);
            return { ...w, y: newY, h: Math.max(15, dr.origItemY + oh - newY) };
          }
          // wall_end
          if (horiz) {
            return { ...w, w: Math.max(15, ow + dxW) };
          }
          return { ...w, h: Math.max(15, oh + dyW) };
        }),
      }));
      return;
    }

    if (dr.kind === 'door' && dr.itemId && dr.origDoor) {
      if (!dr.moved && Math.hypot(dxScreen, dyScreen) > 2) {
        dr.moved = true;
        pushHistory();
      }
      const dxW = Math.round((dxScreen / scale) * 2) / 2;
      const dyW = Math.round((dyScreen / scale) * 2) / 2;
      const od = dr.origDoor;
      setDoors((prev) =>
        prev.map((d, i) => {
          if ((d.id || `door-${i}`) !== dr.itemId) return d;
          return {
            ...d,
            hx: Math.round(od.hx + dxW),
            hy: Math.round(od.hy + dyW),
            jamb1: Math.round(od.jamb1 + (od.jambAxis === 'x' ? dxW : dyW)),
            jamb2: Math.round(od.jamb2 + (od.jambAxis === 'x' ? dxW : dyW)),
            jambPos: Math.round(od.jambPos + (od.jambAxis === 'x' ? dyW : dxW)),
          };
        })
      );
      return;
    }

    if (
      (dr.kind === 'window' || dr.kind === 'window_start' || dr.kind === 'window_end') &&
      dr.itemId &&
      dr.origWin
    ) {
      if (!dr.moved && Math.hypot(dxScreen, dyScreen) > 2) {
        dr.moved = true;
        pushHistory();
      }
      const dxW = Math.round((dxScreen / scale) * 2) / 2;
      const dyW = Math.round((dyScreen / scale) * 2) / 2;
      const ow = dr.origWin;

      // Auto-snap window endpoints (left/right or top/bottom) to adjacent wall edges, columns & OSNAP points!
      const snapWindowEndpoint = (rawCoord: number): number => {
        const SNAP_DIST = 14;
        const winMidOrtho = ow.horiz ? ow.y1 + ow.t / 2 : ow.x1 + ow.t / 2;
        let bestDist = SNAP_DIST;
        let bestCoord: number | null = null;
        let guideFrom = winMidOrtho - 50;
        let guideTo = winMidOrtho + 50;

        for (const w of unit.walls) {
          if (ow.horiz) {
            // Check walls overlapping or near the window's horizontal band (both collinear walls & perpendicular walls/columns)
            if (w.y + w.h >= ow.y1 - 30 && w.y <= ow.y1 + ow.t + 30) {
              const edges = [w.x, w.x + w.w];
              for (const ex of edges) {
                const dist = Math.abs(rawCoord - ex);
                if (dist < bestDist) {
                  bestDist = dist;
                  bestCoord = ex;
                  guideFrom = Math.min(ow.y1, w.y) - 18;
                  guideTo = Math.max(ow.y1 + ow.t, w.y + w.h) + 18;
                }
              }
            }
          } else {
            if (w.x + w.w >= ow.x1 - 30 && w.x <= ow.x1 + ow.t + 30) {
              const edges = [w.y, w.y + w.h];
              for (const ey of edges) {
                const dist = Math.abs(rawCoord - ey);
                if (dist < bestDist) {
                  bestDist = dist;
                  bestCoord = ey;
                  guideFrom = Math.min(ow.x1, w.x) - 18;
                  guideTo = Math.max(ow.x1 + ow.t, w.x + w.w) + 18;
                }
              }
            }
          }
        }

        // Also check vector/CAD OSNAP points
        const probePt = ow.horiz
          ? { x: rawCoord, y: winMidOrtho }
          : { x: winMidOrtho, y: rawCoord };
        const os = findOsnapPoint(probePt, false);
        if (os) {
          const osCoord = ow.horiz ? os.x : os.y;
          const dist = Math.abs(rawCoord - osCoord);
          if (dist < bestDist) {
            bestDist = dist;
            bestCoord = osCoord;
          }
        }

        if (bestCoord !== null) {
          setSnapGuides([
            {
              axis: ow.horiz ? 'x' : 'y',
              pos: bestCoord,
              from: guideFrom,
              to: guideTo,
            },
          ]);
          setOsnapPoint(
            ow.horiz
              ? { x: bestCoord, y: winMidOrtho }
              : { x: winMidOrtho, y: bestCoord }
          );
          return Math.round(bestCoord * 2) / 2;
        }
        setSnapGuides([]);
        setOsnapPoint(null);
        return Math.round(rawCoord);
      };

      let movedWin: { x1: number; y1: number; x2: number; y2: number } | null = null;
      if (dr.kind === 'window') {
        let nx1 = Math.round(ow.x1 + dxW);
        let ny1 = Math.round(ow.y1 + dyW);
        let nx2 = Math.round(ow.x2 + dxW);
        let ny2 = Math.round(ow.y2 + dyW);
        const guides: SnapGuide[] = [];
        let snapPt: Point | null = null;

        if (ow.horiz) {
          const winMidX = (nx1 + nx2) / 2;
          const winMidY = ny1 + ow.t / 2;
          let bestCenterDistY = 14;
          let snapY: number | null = null;
          let snapYFrom = nx1 - 24;
          let snapYTo = nx2 + 24;

          let bestMidDistX = 12;
          let snapMidX: number | null = null;
          let snapXFrom = ny1 - 24;
          let snapXTo = ny1 + ow.t + 24;

          for (const w of unit.walls) {
            const wMidX = w.x + w.w / 2;
            const wMidY = w.y + w.h / 2;
            // 1. Lock window centerline Y to nearby horizontal wall centerline Y
            if (nx2 >= w.x - 40 && nx1 <= w.x + w.w + 40) {
              const distY = Math.abs(winMidY - wMidY);
              if (distY < bestCenterDistY) {
                bestCenterDistY = distY;
                snapY = wMidY;
                snapYFrom = Math.min(nx1, w.x) - 18;
                snapYTo = Math.max(nx2, w.x + w.w) + 18;
              }
            }
            // 2. Lock window midpoint X to nearby wall midpoint X
            if (w.y + w.h >= ny1 - 36 && w.y <= ny1 + ow.t + 36) {
              const distX = Math.abs(winMidX - wMidX);
              if (distX < bestMidDistX) {
                bestMidDistX = distX;
                snapMidX = wMidX;
                snapXFrom = Math.min(ny1, w.y) - 18;
                snapXTo = Math.max(ny1 + ow.t, w.y + w.h) + 18;
              }
            }
          }

          if (snapY !== null) {
            const dySnap = Math.round((snapY - winMidY) * 2) / 2;
            ny1 = Math.round((ny1 + dySnap) * 2) / 2;
            ny2 = ny1;
            guides.push({ axis: 'y', pos: snapY, from: snapYFrom, to: snapYTo });
          }
          if (snapMidX !== null) {
            const dxSnap = Math.round((snapMidX - winMidX) * 2) / 2;
            nx1 = Math.round((nx1 + dxSnap) * 2) / 2;
            nx2 = Math.round((nx2 + dxSnap) * 2) / 2;
            guides.push({ axis: 'x', pos: snapMidX, from: snapXFrom, to: snapXTo });
          }
          if (snapY !== null || snapMidX !== null) {
            snapPt = {
              x: snapMidX ?? (nx1 + nx2) / 2,
              y: snapY ?? ny1 + ow.t / 2,
            };
          }
        } else {
          const winMidX = nx1 + ow.t / 2;
          const winMidY = (ny1 + ny2) / 2;
          let bestCenterDistX = 14;
          let snapX: number | null = null;
          let snapXFrom = ny1 - 24;
          let snapXTo = ny2 + 24;

          let bestMidDistY = 12;
          let snapMidY: number | null = null;
          let snapYFrom = nx1 - 24;
          let snapYTo = nx1 + ow.t + 24;

          for (const w of unit.walls) {
            const wMidX = w.x + w.w / 2;
            const wMidY = w.y + w.h / 2;
            // 1. Lock window centerline X to nearby vertical wall centerline X
            if (ny2 >= w.y - 40 && ny1 <= w.y + w.h + 40) {
              const distX = Math.abs(winMidX - wMidX);
              if (distX < bestCenterDistX) {
                bestCenterDistX = distX;
                snapX = wMidX;
                snapXFrom = Math.min(ny1, w.y) - 18;
                snapXTo = Math.max(ny2, w.y + w.h) + 18;
              }
            }
            // 2. Lock window midpoint Y to nearby wall midpoint Y
            if (w.x + w.w >= nx1 - 36 && w.x <= nx1 + ow.t + 36) {
              const distY = Math.abs(winMidY - wMidY);
              if (distY < bestMidDistY) {
                bestMidDistY = distY;
                snapMidY = wMidY;
                snapYFrom = Math.min(nx1, w.x) - 18;
                snapYTo = Math.max(nx1 + ow.t, w.x + w.w) + 18;
              }
            }
          }

          if (snapX !== null) {
            const dxSnap = Math.round((snapX - winMidX) * 2) / 2;
            nx1 = Math.round((nx1 + dxSnap) * 2) / 2;
            nx2 = nx1;
            guides.push({ axis: 'x', pos: snapX, from: snapXFrom, to: snapXTo });
          }
          if (snapMidY !== null) {
            const dySnap = Math.round((snapMidY - winMidY) * 2) / 2;
            ny1 = Math.round((ny1 + dySnap) * 2) / 2;
            ny2 = Math.round((ny2 + dySnap) * 2) / 2;
            guides.push({ axis: 'y', pos: snapMidY, from: snapYFrom, to: snapYTo });
          }
          if (snapX !== null || snapMidY !== null) {
            snapPt = {
              x: snapX ?? nx1 + ow.t / 2,
              y: snapMidY ?? (ny1 + ny2) / 2,
            };
          }
        }

        setSnapGuides(guides);
        setOsnapPoint(snapPt);
        movedWin = { x1: nx1, y1: ny1, x2: nx2, y2: ny2 };
      }

      const nextCoord =
        dr.kind === 'window_start'
          ? snapWindowEndpoint(ow.horiz ? ow.x1 + dxW : ow.y1 + dyW)
          : dr.kind === 'window_end'
            ? snapWindowEndpoint(ow.horiz ? ow.x2 + dxW : ow.y2 + dyW)
            : 0;

      updateCurrentUnit((u) => ({
        ...u,
        windows: u.windows.map((win) => {
          if (win.id !== dr.itemId) return win;
          if (dr.kind === 'window' && movedWin) {
            return {
              ...win,
              ...movedWin,
            };
          }
          if (dr.kind === 'window_start') {
            return ow.horiz
              ? { ...win, x1: Math.min(ow.x2 - 20, nextCoord) }
              : { ...win, y1: Math.min(ow.y2 - 20, nextCoord) };
          }
          return ow.horiz
            ? { ...win, x2: Math.max(ow.x1 + 20, nextCoord) }
            : { ...win, y2: Math.max(ow.y1 + 20, nextCoord) };
        }),
      }));
      return;
    }

    if (dr.kind === 'patch_vertex' && dr.itemId && dr.origPts && dr.vertexIdx !== undefined) {
      if (!dr.moved && Math.hypot(dxScreen, dyScreen) > 2) {
        dr.moved = true;
        pushHistory();
      }
      const rawPt = screenToWorld(e.clientX, e.clientY);
      const snapped = findOsnapPoint(rawPt, false);
      setOsnapPoint(snapped);
      const targetPt = snapped || rawPt;
      const idx = dr.vertexIdx;
      const nextPts = dr.origPts.map((p, i) =>
        i === idx ? { x: Math.round(targetPt.x), y: Math.round(targetPt.y) } : p
      );
      setCustomPatches((prev) =>
        prev.map((cp) =>
          cp.id === dr.itemId
            ? { ...cp, ...computePatchBounds(nextPts), points: nextPts }
            : cp
        )
      );
      return;
    }

    if (dr.kind === 'patch_move' && dr.itemId && dr.origPts) {
      if (!dr.moved && Math.hypot(dxScreen, dyScreen) > 3) {
        dr.moved = true;
        pushHistory();
      }
      const dxW = Math.round(dxScreen / scale);
      const dyW = Math.round(dyScreen / scale);
      const nextPts = dr.origPts.map((p) => ({ x: p.x + dxW, y: p.y + dyW }));
      setCustomPatches((prev) =>
        prev.map((cp) =>
          cp.id === dr.itemId
            ? { ...cp, ...computePatchBounds(nextPts), points: nextPts }
            : cp
        )
      );
      return;
    }

    if (dr.kind === 'text' && dr.itemId) {
      if (!dr.moved && Math.hypot(dxScreen, dyScreen) > 3) {
        dr.moved = true;
        pushHistory();
      }
      const nx = Math.round(dr.origItemX + dxScreen / scale);
      const ny = Math.round(dr.origItemY + dyScreen / scale);
      setTextAnnotations((prev) =>
        prev.map((t) => (t.id === dr.itemId ? { ...t, x: nx, y: ny } : t))
      );
      return;
    }

    if (dr.kind === 'furniture' && dr.itemId) {
      if (!dr.moved && Math.hypot(dxScreen, dyScreen) > 3) {
        dr.moved = true;
        pushHistory();
      }
      const rawX = dr.origItemX + dxScreen / scale;
      const rawY = dr.origItemY + dyScreen / scale;

      const movingItem = furniture.find((f) => f.id === dr.itemId);
      if (movingItem) {
        const snapped = applyWallSnap(movingItem, rawX, rawY);
        setSnapGuides(snapped.guides);
        setFurniture((prev) =>
          prev.map((f) =>
            f.id === dr.itemId
              ? { ...f, x: Math.round(snapped.x), y: Math.round(snapped.y) }
              : f
          )
        );
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (pinchRef.current) {
      if (activePointersRef.current.size < 2) {
        pinchRef.current = null;
        // If 1 finger remains down after pinching, seamlessly hand off to smooth single-finger pan!
        if (activePointersRef.current.size === 1) {
          const rem = Array.from(activePointersRef.current.values())[0];
          dragRef.current = {
            kind: 'pan',
            startScreenX: rem.x,
            startScreenY: rem.y,
            origPanX: pan.x,
            origPanY: pan.y,
            origItemX: 0,
            origItemY: 0,
            moved: true,
          };
        }
      }
      return;
    }

    setSnapGuides([]);
    if (
      dragRef.current?.kind === 'dim_end1' ||
      dragRef.current?.kind === 'dim_end2' ||
      dragRef.current?.kind === 'patch_vertex'
    ) {
      setOsnapPoint(null);
    }
    if (draftWall) {
      const dw = draftWall;
      setDraftWall(null);
      setSnapGuides([]);
      setOsnapPoint(null);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      const dxSpan = Math.abs(dw.x2 - dw.x1);
      const dySpan = Math.abs(dw.y2 - dw.y1);
      const horiz =
        dxSpan < 8 && dySpan < 8 && dw.snapHoriz !== undefined
          ? dw.snapHoriz
          : dxSpan >= dySpan;
      const len = Math.round(horiz ? dxSpan : dySpan);

      if (dw.kind === 'door') {
        pushHistory();
        const doorLabel =
          activeDoorType === 'sliding'
            ? '滑門'
            : activeDoorType === 'double_swing'
              ? '雙開門'
              : '單開門';
        const isDraggedSpan = len >= 32;
        const doorW = isDraggedSpan
          ? Math.max(50, Math.min(360, len))
          : activeDoorType === 'double_swing'
            ? 160
            : 90;
        const wt = dw.thick;
        const j1 = isDraggedSpan
          ? Math.round(horiz ? Math.min(dw.x1, dw.x2) : Math.min(dw.y1, dw.y2))
          : Math.round((horiz ? dw.x1 : dw.y1) - doorW / 2);
        const j2 = j1 + doorW;
        const newDoor: ArchDoor = horiz
          ? {
              id: uid('door'),
              doorType: activeDoorType,
              hx: j1,
              hy: Math.round(dw.y1),
              w: doorW,
              startDeg: 0,
              endDeg: 90,
              jambAxis: 'x',
              jamb1: j1,
              jamb2: j2,
              jambPos: Math.round(dw.y1 - wt / 2),
              wallT: wt,
              ccw: false,
            }
          : {
              id: uid('door'),
              doorType: activeDoorType,
              hx: Math.round(dw.x1),
              hy: j1,
              w: doorW,
              startDeg: 90,
              endDeg: 0,
              jambAxis: 'y',
              jamb1: j1,
              jamb2: j2,
              jambPos: Math.round(dw.x1 - wt / 2),
              wallT: wt,
              ccw: true,
            };
        setDoors((prev) => [...prev, newDoor]);
        setSelectedId(newDoor.id!);
        setToolMode('select');
        showToast(
          `已鎖牆建立 ${doorW}cm ${doorLabel}！可直接拖曳移動，或於下方切換門型、門寬與方向`
        );
        return;
      }

      if (len >= 15) {
        pushHistory();
        if (dw.kind === 'wall') {
          const newWall: ArchWall = {
            id: uid('wall'),
            x: Math.round(horiz ? Math.min(dw.x1, dw.x2) : dw.x1 - dw.thick / 2),
            y: Math.round(horiz ? dw.y1 - dw.thick / 2 : Math.min(dw.y1, dw.y2)),
            w: horiz ? len : dw.thick,
            h: horiz ? dw.thick : len,
            h3d: 96,
          };
          updateCurrentUnit((u) => ({ ...u, walls: [...u.walls, newWall] }));
          setSelectedId(newWall.id!);
          showToast(`已建立 ${len} cm 實心牆（厚 ${dw.thick} cm），支援貼牆吸附與 2.5D！`);
        } else {
          const newWin: ArchWindow = horiz
            ? {
                id: uid('win'),
                x1: Math.round(Math.min(dw.x1, dw.x2)),
                y1: Math.round(dw.y1 - dw.thick / 2),
                x2: Math.round(Math.max(dw.x1, dw.x2)),
                y2: Math.round(dw.y1 - dw.thick / 2),
                t: dw.thick,
                horiz: true,
                windowType: activeWindowType,
              }
            : {
                id: uid('win'),
                x1: Math.round(dw.x1 - dw.thick / 2),
                y1: Math.round(Math.min(dw.y1, dw.y2)),
                x2: Math.round(dw.x1 - dw.thick / 2),
                y2: Math.round(Math.max(dw.y1, dw.y2)),
                t: dw.thick,
                horiz: false,
                windowType: activeWindowType,
              };
          updateCurrentUnit((u) => ({ ...u, windows: [...u.windows, newWin] }));
          setSelectedId(newWin.id!);
          const winLabel =
            activeWindowType === 'fixed'
              ? '單片固定玻璃窗'
              : activeWindowType === 'awning'
                ? '外推窗'
                : '一般橫拉窗';
          showToast(`已鎖牆建立 ${len} cm ${winLabel}（厚 ${dw.thick} cm）`);
        }
      }
      return;
    }

    if (toolMode === 'floor_patch' && patchStartRef.current) {
      const startPt = patchStartRef.current;
      patchStartRef.current = null;
      const dp = draftPatch;
      setDraftPatch(null);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      if (dp && dp.w >= 20 && dp.h >= 20) {
        pushHistory();
        const rx = Math.round(dp.x);
        const ry = Math.round(dp.y);
        const rw = Math.round(dp.w);
        const rh = Math.round(dp.h);
        const newPatch: CustomFloorPatch = {
          id: uid('patch'),
          label: '獨立分區地坪',
          x: rx,
          y: ry,
          w: rw,
          h: rh,
          points: [
            { x: rx, y: ry },
            { x: rx + rw, y: ry },
            { x: rx + rw, y: ry + rh },
            { x: rx, y: ry + rh },
          ],
          material: activeZoneMat,
          zoneKind: 'independent',
          locked: false,
        };
        setCustomPatches((prev) => [...prev, newPatch]);
        setSelectedId(newPatch.id);
        setToolMode('select');
        showToast('已建立可調節點地坪！可拖曳角點或點綠＋新增節點，調好後點「鎖定地坪」');
      } else {
        const hitRoom = [...unit.roomZones]
          .sort((a, b) => a.w * a.h - b.w * b.h)
          .find(
            (rz) =>
              startPt.x >= rz.x &&
              startPt.x <= rz.x + rz.w &&
              startPt.y >= rz.y &&
              startPt.y <= rz.y + rz.h
          );
        if (hitRoom) {
          setRoomMaterials((prev) => ({
            ...prev,
            [hitRoom.id]: activeZoneMat,
          }));
          showToast(`已單獨更換「${hitRoom.name}」地板材質`);
        }
      }
      return;
    }

    if (dragRef.current) {
      dragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const factor = e.deltaY < 0 ? 1.1 : 1 / 1.1;
    const nextZoom = Math.max(0.4, Math.min(4.0, zoom * factor));
    const ratio = nextZoom / zoom;
    const relX = e.clientX - (rect.left + rect.width / 2);
    const relY = e.clientY - (rect.top + rect.height / 2);
    const nextPanX = relX - (relX - pan.x) * ratio;
    const nextPanY = relY - (relY - pan.y) * ratio;
    scheduleGestureUpdate({ zoom: nextZoom, pan: { x: nextPanX, y: nextPanY } });
  };

  const handleAddFurniture = (entry: FurnitureCatalogItem) => {
    if (pendingCatalogItem?.type === entry.type) {
      setPendingCatalogItem(null);
      setHoverWorldPt(null);
      showToast('已取消放置圖塊');
      return;
    }
    setPendingCatalogItem(entry);
    setSelectedId(null);
    setToolMode('select');
    setMobileDrawer('none');
    if (viewMode === 'iso') setViewMode('studio3d');
    showToast(`已選擇「${entry.label}」，請在畫布上點選欲放置的位置！`);
  };

  const handleFinishCurved = () => {
    if (draftPolyline.length < 2) {
      setDraftPolyline([]);
      setToolMode('select');
      return;
    }
    pushHistory();
    const cabDepth = 40;
    // Offset drawn wall polyline inward by depth/2 so the drawn line IS the wall-touching back edge!
    const segs: { p1: Point; p2: Point; tx: number; ty: number; nx: number; ny: number }[] = [];
    for (let i = 0; i < draftPolyline.length - 1; i++) {
      const dx = draftPolyline[i + 1].x - draftPolyline[i].x;
      const dy = draftPolyline[i + 1].y - draftPolyline[i].y;
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      const tx = dx / len;
      const ty = dy / len;
      segs.push({ p1: draftPolyline[i], p2: draftPolyline[i + 1], tx, ty, nx: -ty, ny: tx });
    }
    let finalPts = draftPolyline;
    if (segs.length > 0) {
      const isInsideWall = (px: number, py: number) =>
        unit.walls.some(
          (w) => px >= w.x + 0.5 && px <= w.x + w.w - 0.5 && py >= w.y + 0.5 && py <= w.y + w.h - 0.5
        );
      let plusHits = 0;
      let minusHits = 0;
      for (const s of segs) {
        const mx = (s.p1.x + s.p2.x) / 2;
        const my = (s.p1.y + s.p2.y) / 2;
        if (isInsideWall(mx + s.nx * 8, my + s.ny * 8)) plusHits++;
        if (isInsideWall(mx - s.nx * 8, my - s.ny * 8)) minusHits++;
      }
      let sideSign: 1 | -1 = 1;
      if (plusHits !== minusHits) {
        sideSign = plusHits < minusHits ? 1 : -1;
      } else if (segs.length >= 2) {
        const cross = segs[0].tx * segs[1].ty - segs[0].ty * segs[1].tx;
        if (Math.abs(cross) > 0.05) sideSign = cross > 0 ? 1 : -1;
      } else {
        const s = segs[0];
        const mx = (s.p1.x + s.p2.x) / 2;
        const my = (s.p1.y + s.p2.y) / 2;
        const dP = Math.hypot(mx + s.nx * 20 - unit.W / 2, my + s.ny * 20 - unit.H / 2);
        const dM = Math.hypot(mx - s.nx * 20 - unit.W / 2, my - s.ny * 20 - unit.H / 2);
        sideSign = dP <= dM ? 1 : -1;
      }
      const dHalf = cabDepth / 2;
      const oLines = segs.map((s) => ({
        ax: s.p1.x + sideSign * dHalf * s.nx,
        ay: s.p1.y + sideSign * dHalf * s.ny,
        bx: s.p2.x + sideSign * dHalf * s.nx,
        by: s.p2.y + sideSign * dHalf * s.ny,
        tx: s.tx,
        ty: s.ty,
      }));
      const out: Point[] = [
        { x: Math.round(oLines[0].ax * 2) / 2, y: Math.round(oLines[0].ay * 2) / 2 },
      ];
      for (let i = 0; i < oLines.length - 1; i++) {
        const l1 = oLines[i];
        const l2 = oLines[i + 1];
        const det = l1.tx * l2.ty - l1.ty * l2.tx;
        if (Math.abs(det) > 0.05) {
          const t = ((l2.ax - l1.ax) * l2.ty - (l2.ay - l1.ay) * l2.tx) / det;
          out.push({
            x: Math.round((l1.ax + t * l1.tx) * 2) / 2,
            y: Math.round((l1.ay + t * l1.ty) * 2) / 2,
          });
        } else {
          out.push({
            x: Math.round(((l1.bx + l2.ax) / 2) * 2) / 2,
            y: Math.round(((l1.by + l2.ay) / 2) * 2) / 2,
          });
        }
      }
      const last = oLines[oLines.length - 1];
      out.push({ x: Math.round(last.bx * 2) / 2, y: Math.round(last.by * 2) / 2 });
      finalPts = out;
    }

    const newCab: CurvedCabinetItem = {
      id: uid('cab'),
      label: '訂製圓弧邊櫃',
      points: finalPts,
      depth: cabDepth,
      cornerRadius: 32,
      color: '#D6C0A5',
      shadeColor: '#AE9476',
    };
    setCurvedCabinets((prev) => [...prev, newCab]);
    setSelectedId(newCab.id);
    setDraftPolyline([]);
    setOsnapPoint(null);
    setToolMode('select');
    showToast('已貼牆建立圓弧轉角邊櫃（靠牆側切齊線條）！可在下方調整深度與轉角弧度');
  };

  const buildExportState = () => ({
    projectName,
    unit,
    viewMode,
    isoQuarter,
    floorMat,
    tileMat,
    floorGridSize,
    tileGridSize,
    roomMaterials,
    customPatches,
    furniture,
    curvedCabinets,
    textAnnotations,
    dimLines,
    doors,
    showDims,
    showShadows,
    customInk,
    vectorUnderlay,
    inkImageCache: inkImgCacheRef.current,
  });

  const handleExportHighResPng = (preset: PngResolutionPreset) => {
    setFileMenuOpen(false);
    exportHighResPng(buildExportState(), preset);
    showToast(`正在匯出 ${preset.toUpperCase()} 高畫質無鋸齒 PNG...`);
  };

  const handleExportVectorSvg = () => {
    setFileMenuOpen(false);
    exportLayeredSvg(buildExportState());
    showToast('已匯出 Adobe Illustrator 分層向量檔 (.svg)');
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.();
    } else {
      document.exitFullscreen?.();
    }
  };

  // Active selected entities
  const selectedFurniture = useMemo(
    () => furniture.find((f) => f.id === selectedId) || null,
    [furniture, selectedId]
  );
  const selectedCurved = useMemo(
    () => curvedCabinets.find((c) => c.id === selectedId) || null,
    [curvedCabinets, selectedId]
  );
  const selectedText = useMemo(
    () => textAnnotations.find((t) => t.id === selectedId) || null,
    [textAnnotations, selectedId]
  );
  const selectedDim = useMemo(
    () => dimLines.find((d) => d.id === selectedId) || null,
    [dimLines, selectedId]
  );
  const selectedDoor = useMemo(
    () => doors.find((d, i) => (d.id || `door-${i}`) === selectedId) || null,
    [doors, selectedId]
  );
  const selectedWall = useMemo(
    () => unit.walls.find((w) => w.id && w.id === selectedId) || null,
    [unit.walls, selectedId]
  );
  const selectedWindow = useMemo(
    () => unit.windows.find((w) => w.id && w.id === selectedId) || null,
    [unit.windows, selectedId]
  );
  const selectedPatch = useMemo(
    () => customPatches.find((p) => p.id === selectedId) || null,
    [customPatches, selectedId]
  );

  const updateSelectedFurniture = (patch: Partial<FurnitureItem>) => {
    if (!selectedFurniture) return;
    setIsDirty(true);
    setFurniture((prev) =>
      prev.map((f) => (f.id === selectedFurniture.id ? { ...f, ...patch } : f))
    );
  };

  const updateSelectedCurved = (patch: Partial<CurvedCabinetItem>) => {
    if (!selectedCurved) return;
    setIsDirty(true);
    setCurvedCabinets((prev) =>
      prev.map((c) => (c.id === selectedCurved.id ? { ...c, ...patch } : c))
    );
  };

  const updateSelectedText = (patch: Partial<TextAnnotation>) => {
    if (!selectedText) return;
    setIsDirty(true);
    setTextAnnotations((prev) =>
      prev.map((t) => (t.id === selectedText.id ? { ...t, ...patch } : t))
    );
  };

  const updateSelectedDim = (patch: Partial<DimensionLineItem>) => {
    if (!selectedDim) return;
    setIsDirty(true);
    setDimLines((prev) =>
      prev.map((d) => (d.id === selectedDim.id ? { ...d, ...patch } : d))
    );
  };

  const updateSelectedDoor = (updater: (d: ArchDoor) => ArchDoor) => {
    if (!selectedDoor) return;
    pushHistory();
    setDoors((prev) =>
      prev.map((d, i) =>
        (d.id || `door-${i}`) === selectedId ? updater(d) : d
      )
    );
  };

  const updateSelectedWall = (patch: Partial<ArchWall>) => {
    if (!selectedWall?.id) return;
    setIsDirty(true);
    updateCurrentUnit((u) => ({
      ...u,
      walls: u.walls.map((w) =>
        w.id === selectedWall.id ? { ...w, ...patch } : w
      ),
    }));
  };

  const updateSelectedWindow = (updater: (w: ArchWindow) => ArchWindow) => {
    if (!selectedWindow?.id) return;
    setIsDirty(true);
    updateCurrentUnit((u) => ({
      ...u,
      windows: u.windows.map((win) =>
        win.id === selectedWindow.id ? updater(win) : win
      ),
    }));
  };

  const rotateSelectedDoor90 = () => {
    if (!selectedDoor) return;
    updateSelectedDoor((d) => {
      const cx =
        d.jambAxis === 'x'
          ? (d.jamb1 + d.jamb2) / 2
          : d.jambPos + d.wallT / 2;
      const cy =
        d.jambAxis === 'x'
          ? d.jambPos + d.wallT / 2
          : (d.jamb1 + d.jamb2) / 2;
      if (d.jambAxis === 'x') {
        return {
          ...d,
          jambAxis: 'y',
          hx: Math.round(cx),
          hy: Math.round(cy - d.w / 2),
          jamb1: Math.round(cy - d.w / 2),
          jamb2: Math.round(cy + d.w / 2),
          jambPos: Math.round(cx - d.wallT / 2),
          startDeg: 90,
          endDeg: 0,
          ccw: true,
        };
      }
      return {
        ...d,
        jambAxis: 'x',
        hx: Math.round(cx - d.w / 2),
        hy: Math.round(cy),
        jamb1: Math.round(cx - d.w / 2),
        jamb2: Math.round(cx + d.w / 2),
        jambPos: Math.round(cy - d.wallT / 2),
        startDeg: 0,
        endDeg: 90,
        ccw: false,
      };
    });
  };

  const updateSelectedPatch = (patch: Partial<CustomFloorPatch>) => {
    if (!selectedPatch) return;
    setIsDirty(true);
    setCustomPatches((prev) =>
      prev.map((cp) => (cp.id === selectedPatch.id ? { ...cp, ...patch } : cp))
    );
  };

  // 全室主地坪材質連動：僅同步標記為「主地坪 (floor)」的圖塊，絕不影響「獨立分區 (independent)」與「廚衛 (tile)」！
  const handleGlobalFloorMatChange = (nextMat: FloorMaterial) => {
    setFloorMat(nextMat);
    setIsDirty(true);
    setCustomPatches((prev) =>
      prev.map((cp) => {
        const role =
          cp.zoneKind ||
          (cp.label.includes('獨立') || cp.label.includes('自訂')
            ? 'independent'
            : 'floor');
        return role === 'floor' ? { ...cp, material: nextMat } : cp;
      })
    );
    setRoomMaterials((prev) => {
      const next = { ...prev };
      unit.roomZones.forEach((rz) => {
        const isTileRoom =
          rz.defaultMaterial === 'marble' ||
          rz.defaultMaterial === 'slate' ||
          rz.defaultMaterial === 'travertine';
        if (!isTileRoom) delete next[rz.id];
      });
      return next;
    });
  };

  // 全室廚衛／陽台磁磚連動：僅同步標記為「廚衛 (tile)」的圖塊，不影響獨立分區與主地坪
  const handleGlobalTileMatChange = (nextTile: TileMaterial) => {
    setTileMat(nextTile);
    setIsDirty(true);
    setCustomPatches((prev) =>
      prev.map((cp) =>
        cp.zoneKind === 'tile' ? { ...cp, material: nextTile } : cp
      )
    );
    setRoomMaterials((prev) => {
      const next = { ...prev };
      unit.roomZones.forEach((rz) => {
        const isTileRoom =
          rz.defaultMaterial === 'marble' ||
          rz.defaultMaterial === 'slate' ||
          rz.defaultMaterial === 'travertine';
        if (isTileRoom) delete next[rz.id];
      });
      return next;
    });
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    pushHistory();
    setFurniture((prev) => prev.filter((f) => f.id !== selectedId));
    setCurvedCabinets((prev) => prev.filter((c) => c.id !== selectedId));
    setTextAnnotations((prev) => prev.filter((t) => t.id !== selectedId));
    setDimLines((prev) => prev.filter((d) => d.id !== selectedId));
    setDoors((prev) => prev.filter((d, i) => (d.id || `door-${i}`) !== selectedId));
    setCustomPatches((prev) => prev.filter((p) => p.id !== selectedId));
    updateCurrentUnit((u) => ({
      ...u,
      walls: u.walls.filter((w) => w.id !== selectedId),
      windows: u.windows.filter((w) => w.id !== selectedId),
    }));
    setSelectedId(null);
  };

  const filteredCatalog = useMemo(
    () =>
      activeCategory === 'all'
        ? FURNITURE_CATALOG
        : FURNITURE_CATALOG.filter((c) => c.category === activeCategory),
    [activeCategory]
  );

  const thumbStyle: RenderStyle =
    viewMode === 'watercolor'
      ? 'watercolor'
      : viewMode === 'modern_luxe'
        ? 'modern_luxe'
        : viewMode === 'cad_bw'
          ? 'cad_bw'
          : 'studio3d';
  const selectedCatalog = selectedFurniture
    ? getCatalogItem(selectedFurniture.type)
    : null;
  const isDiningTable =
    selectedFurniture?.type === 'dining_set_round' ||
    selectedFurniture?.type === 'dining_set_rect';

  const isKitchenUnit =
    selectedFurniture?.type === 'kitchen_counter' ||
    selectedFurniture?.type === 'kitchen_island';

  const isSingleChair = selectedFurniture?.type === 'chair';

  const CHAIR_BACK_SWATCHES = [
    { name: '原木棕', hex: '#9B7249' },
    { name: '深胡桃', hex: '#63442A' },
    { name: '奶油白', hex: '#EDE6DB' },
    { name: '霧霾灰', hex: '#8F8A82' },
    { name: '森系綠', hex: '#5D7462' },
    { name: '炭黑鐵件', hex: '#3D3B38' },
  ];

  const diningLimits = useMemo(() => {
    if (!selectedFurniture || !isDiningTable) return null;
    return getDiningChairLimits(
      selectedFurniture.type as 'dining_set_round' | 'dining_set_rect',
      selectedFurniture.width,
      selectedFurniture.depth
    );
  }, [selectedFurniture, isDiningTable]);

  const allowedMaterials = useMemo(
    () => (selectedFurniture ? getAllowedMaterials(selectedFurniture.type) : []),
    [selectedFurniture]
  );

  const activeMatOption = useMemo(() => {
    if (!selectedFurniture || allowedMaterials.length === 0) return null;
    return (
      allowedMaterials.find((m) => m.id === selectedFurniture.tableMaterial) ||
      allowedMaterials[0]
    );
  }, [selectedFurniture, allowedMaterials]);

  const effectivePaletteKind =
    activeMatOption?.paletteKind || selectedCatalog?.paletteKind || 'wood';

  const activeSwatches =
    effectivePaletteKind === 'fabric'
      ? FABRIC_SWATCHES
      : effectivePaletteKind === 'stone'
        ? STONE_SWATCHES
        : effectivePaletteKind === 'appliance'
          ? APPLIANCE_SWATCHES
          : WOOD_SWATCHES;

  const toggleSmartGuide = (enabled: boolean) => {
    setShowSmartGuide(enabled);
    try {
      localStorage.setItem('planflow_smart_guide_enabled', enabled ? '1' : '0');
    } catch {
      // ignore
    }
  };

  // Context-Aware Smart Next-Step Assistant (100% client-side, instant, zero API cost)
  const smartGuideTip: SmartGuideTip | null = useMemo(() => {
    if (!showSmartGuide) return null;

    // 1. Active 2.5D mode
    if (viewMode === 'iso') {
      return {
        badge: '智慧引導・2.5D 立體模型屋',
        message: '可點「換一面」四向旋轉檢視 Low-Poly 立體空間，或返回 2D 繼續微調配置。',
        actions: [
          {
            label: '↻ 換一面',
            primary: true,
            onClick: () => setIsoQuarter((q) => (q + 1) % 4),
          },
          {
            label: '返回 2D 編輯',
            onClick: () => setViewMode('studio3d'),
          },
        ],
      };
    }

    // 1b. Active Click-to-Place catalog block
    if (pendingCatalogItem) {
      return {
        badge: `下一步提示・放置「${pendingCatalogItem.label}」`,
        message: '移動游標即可預覽 1:1 尺寸位置，在畫布上點一下即可落地創建（按 Esc 取消）。',
        actions: [
          {
            label: '取消放置',
            onClick: () => {
              setPendingCatalogItem(null);
              setHoverWorldPt(null);
            },
          },
        ],
      };
    }

    // 2. Active specialized drafting tools -> immediate step-by-step cue
    if (toolMode === 'draw_wall') {
      return {
        badge: '下一步提示・畫實牆',
        message: `按住拖曳拉出水平／垂直實牆（目前厚 ${wallThickness} cm），完成後可點牆線拉兩端微調。`,
        actions: [
          { label: '切回選取', onClick: () => setToolMode('select') },
        ],
      };
    }
    if (toolMode === 'place_door') {
      return {
        badge: '下一步提示・智慧放互動門',
        message: '可先於左側選「單開｜滑門｜雙開」，在兩道牆間拖拉跨距（或單點快放）即自動鎖牆並於牆短邊置中對齊！',
        actions: [
          { label: '切回選取', onClick: () => setToolMode('select') },
        ],
      };
    }
    if (toolMode === 'place_window') {
      return {
        badge: '下一步提示・智慧放窗戶',
        message: '可先於左側選「一般｜單片｜外推」，沿牆拖拉範圍即自動鎖兩側牆面並置中對齊牆短邊，完成後可再換窗型！',
        actions: [
          { label: '切回選取', onClick: () => setToolMode('select') },
        ],
      };
    }
    if (toolMode === 'wall_cabinet_i' || toolMode === 'wall_cabinet_l' || toolMode === 'curved_cabinet') {
      return {
        badge: '下一步提示・貼牆系統櫃',
        message: '沿牆鎖點點擊即可建立，櫃體靠牆背板會自動切齊您所繪的線條不吃進牆內！一字櫃可隨時切換「系統櫃｜衣櫥」。',
        actions: [
          { label: '切回選取', onClick: () => setToolMode('select') },
        ],
      };
    }
    if (toolMode === 'measure') {
      return {
        badge: '下一步提示・CAD 鎖點量尺',
        message: '靠近牆角或家具端點會亮起橘金色鎖點，依序點擊起點與終點建立可編輯尺寸線。',
        actions: [
          { label: '完成量尺', onClick: () => setToolMode('select') },
        ],
      };
    }
    if (toolMode === 'magic_floor' || toolMode === 'magic_tile') {
      return {
        badge: '下一步提示・魔術填地坪',
        message: '點一下房間空白處即建立可調節點多邊形地坪（拖白點改範圍、點綠＋新增節點）。',
        actions: [
          { label: '切回選取', onClick: () => setToolMode('select') },
        ],
      };
    }
    if (toolMode === 'floor_patch') {
      return {
        badge: '下一步提示・獨立分區地坪',
        message: '拖曳拉框建立獨立分區（如玄關落塵區），此區塊不會被全局全室地坪設定覆蓋。',
        actions: [
          { label: '切回選取', onClick: () => setToolMode('select') },
        ],
      };
    }
    if (toolMode === 'calibrate') {
      return null; // Calibration bar already shows top-center guidance
    }

    // 3. Context-aware workflow stage prediction
    const isBlankCustom =
      unit.id === 'CUSTOM' || unit.projectId === 'proj-custom';
    const customWalls = unit.walls.filter((w) => !!w.id);
    const hasUnlockedWalls = customWalls.some((w) => !w.locked);
    const hasUnlockedPatches = customPatches.some((p) => !p.locked);

    if (
      isBlankCustom &&
      !customInk &&
      !vectorUnderlay &&
      unit.walls.length === 0 &&
      furniture.length === 0
    ) {
      return {
        badge: '智慧引導・步驟 1 開始繪製',
        message:
          '可匯入單戶 CAD (.dxf)／向量 PDF／黑白圖片自動轉牆，或直接用「畫實牆」拉出格局！',
        actions: [
          {
            label: '匯入 DXF / PDF / 圖檔',
            primary: true,
            onClick: () => inkFileInputRef.current?.click(),
          },
          {
            label: '畫實牆',
            onClick: () => setToolMode('draw_wall'),
          },
        ],
      };
    }

    if (customInk && unit.walls.length === 0) {
      return {
        badge: '智慧引導・步驟 2 校準與偵測牆線',
        message:
          '墨線底圖已就緒！建議先用「1:1 校準」對齊實寸，再點「自動偵測牆體」即可啟用貼牆吸附與 2.5D。',
        actions: [
          {
            label: '1:1 校準',
            onClick: () => {
              setToolMode('calibrate');
              setCalibratePts([]);
            },
          },
          {
            label: '自動偵測牆體',
            primary: true,
            onClick: handleAutoDetectInkWalls,
          },
        ],
      };
    }

    if (hasUnlockedWalls && customPatches.length === 0) {
      return {
        badge: '智慧引導・步驟 3 鎖定牆線並填地坪',
        message:
          '牆線已建立！微調貼合後建議先「鎖定全部牆線」避免誤觸，接著用魔術棒填入木地板或磁磚。',
        actions: [
          {
            label: '🔒 鎖定全部牆線',
            primary: true,
            onClick: () => {
              updateCurrentUnit((u) => ({
                ...u,
                walls: u.walls.map((w) => (w.id ? { ...w, locked: true } : w)),
              }));
              setSelectedId(null);
              showToast('已鎖定全部自建牆線！');
            },
          },
          {
            label: '魔術填木紋',
            onClick: () => setToolMode('magic_floor'),
          },
        ],
      };
    }

    if (hasUnlockedPatches) {
      return {
        badge: '智慧引導・步驟 4 鎖定地坪防誤觸',
        message:
          '拖曳白色節點或點綠色「＋」新增節點來貼合房間，調好後建議先鎖定地坪再擺放家具！',
        actions: [
          {
            label: '🔒 鎖定全部地坪',
            primary: true,
            onClick: () => {
              setCustomPatches((prev) => prev.map((p) => ({ ...p, locked: true })));
              setSelectedId(null);
              showToast('已鎖定全部地坪圖塊，可以安心擺放家具了！');
            },
          },
        ],
      };
    }

    if (furniture.length < 3) {
      return {
        badge: '智慧引導・擺放家具與門窗',
        message:
          '空間結構已就緒！可點右側圖塊庫放置沙發、餐桌與床組（靠牆自動吸附），或補放互動門窗。',
        actions: [
          {
            label: '放互動門',
            onClick: () => setToolMode('place_door'),
          },
          {
            label: 'CAD 量尺',
            onClick: () => {
              setToolMode('measure');
              setMeasurePts([]);
            },
          },
        ],
      };
    }

    return {
      badge: '智慧引導・風格切換與成品輸出',
      message:
        '配置完成度很高了！建議切到「2.5D」檢查立體空間，或點「匯出」開啟無縫牆體全局預覽。',
      actions: [
        {
          label: '🏠 2.5D 檢視',
          onClick: () => setViewMode('iso'),
        },
        {
          label: '全局匯出預覽',
          primary: true,
          onClick: () => setShowExportModal(true),
        },
      ],
    };
  }, [
    showSmartGuide,
    pendingCatalogItem,
    viewMode,
    toolMode,
    wallThickness,
    unit.id,
    unit.projectId,
    unit.walls,
    customInk,
    vectorUnderlay,
    customPatches,
    furniture.length,
    updateCurrentUnit,
    showToast,
  ]);

  // Shared Tool Panel JSX
  const renderToolPanelContent = () => (
    <div className="flex flex-col gap-2.5">
      <div className="text-[11px] font-bold text-[#85786A] px-1">
        繪圖與 CAD 量尺
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button
          onClick={() => {
            setToolMode('select');
            setDraftPolyline([]);
            setMeasurePts([]);
            setOsnapPoint(null);
            setMobileDrawer('none');
          }}
          className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-xl border text-[11px] font-semibold cursor-pointer transition ${
            toolMode === 'select'
              ? 'bg-[#2A241F] text-white border-[#2A241F]'
              : 'bg-white border-[#E2DACB] text-[#3F362E] hover:bg-[#F5EFE6]'
          }`}
        >
          <MousePointer2 className="w-4 h-4" />
          選取移動
        </button>

        <button
          onClick={() => {
            setToolMode('measure');
            setMeasurePts([]);
            setDraftPolyline([]);
            setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
            setMobileDrawer('none');
            showToast('CAD 鎖點量尺：靠近牆角或物件端點自動鎖定，點兩點建立可改數值尺寸線');
          }}
          className={`flex flex-col items-center justify-center gap-1 py-2.5 px-1 rounded-xl border text-[11px] font-semibold cursor-pointer transition ${
            toolMode === 'measure'
              ? 'bg-[#C95B2B] text-white border-[#C95B2B]'
              : 'bg-white border-[#E2DACB] text-[#3F362E] hover:bg-[#F5EFE6]'
          }`}
        >
          <Ruler className="w-4 h-4" />
          CAD 量尺
        </button>

        <button
          onClick={() => {
            setToolMode('wall_cabinet_i');
            setDraftPolyline([]);
            setMeasurePts([]);
            setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
            setMobileDrawer('none');
            showToast('鎖牆畫一字櫃：點選牆面起點 → 終點即建立精準長度系統櫃');
          }}
          className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[10px] font-semibold cursor-pointer transition ${
            toolMode === 'wall_cabinet_i'
              ? 'bg-[#2A241F] text-white border-[#2A241F]'
              : 'bg-white border-[#E2DACB] text-[#3F362E] hover:bg-[#F5EFE6]'
          }`}
        >
          <span className="text-sm font-bold leading-none">━</span>
          鎖牆一字櫃
        </button>

        <button
          onClick={() => {
            setToolMode('wall_cabinet_l');
            setDraftPolyline([]);
            setMeasurePts([]);
            setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
            setMobileDrawer('none');
            showToast('鎖牆畫 L 型櫃：點選起點 → 轉角點 → 終點即建立 L 型系統櫃');
          }}
          className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[10px] font-semibold cursor-pointer transition ${
            toolMode === 'wall_cabinet_l'
              ? 'bg-[#2A241F] text-white border-[#2A241F]'
              : 'bg-white border-[#E2DACB] text-[#3F362E] hover:bg-[#F5EFE6]'
          }`}
        >
          <span className="text-sm font-bold leading-none">┗</span>
          鎖牆 L 型櫃
        </button>

        <button
          onClick={() => {
            setToolMode('curved_cabinet');
            setDraftPolyline([]);
            setMeasurePts([]);
            setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
            setMobileDrawer('none');
            showToast('圓弧邊櫃：沿牆鎖點依序點擊，完成後點上方「完成邊櫃」');
          }}
          className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[10px] font-semibold cursor-pointer transition ${
            toolMode === 'curved_cabinet'
              ? 'bg-[#2A241F] text-white border-[#2A241F]'
              : 'bg-white border-[#E2DACB] text-[#3F362E] hover:bg-[#F5EFE6]'
          }`}
        >
          <Spline className="w-3.5 h-3.5" />
          圓弧邊櫃
        </button>

        {toolMode === 'wall_cabinet_i' && (
          <div className="col-span-2 flex items-center justify-between gap-1 px-2 py-1.5 rounded-xl bg-[#F3EDE3] border border-[#DED2C0]">
            <span className="text-[10px] font-bold text-[#6E5B47]">櫃型</span>
            <div className="flex gap-1">
              {(
                [
                  { id: 'cabinet', label: '系統櫃' },
                  { id: 'wardrobe', label: '衣櫥' },
                ] as const
              ).map((ct) => (
                <button
                  key={ct.id}
                  onClick={() => setActiveWallCabinetType(ct.id)}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                    activeWallCabinetType === ct.id
                      ? 'bg-[#2A241F] text-white'
                      : 'bg-white text-[#5B5045] hover:bg-[#FAF7F2]'
                  }`}
                >
                  {ct.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <button
          onClick={() => {
            setToolMode('text');
            setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
            setMobileDrawer('none');
            showToast('點選畫布任意位置即可插入細黑體文字標註');
          }}
          className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[10px] font-semibold cursor-pointer transition ${
            toolMode === 'text'
              ? 'bg-[#2A241F] text-white border-[#2A241F]'
              : 'bg-white border-[#E2DACB] text-[#3F362E] hover:bg-[#F5EFE6]'
          }`}
        >
          <Type className="w-3.5 h-3.5" />
          輸入文字
        </button>

        <button
          onClick={() => {
            setShowClearance((v) => !v);
            setMobileDrawer('none');
          }}
          className={`col-span-2 flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer transition ${
            showClearance
              ? 'bg-[#D96B27] text-white border-[#D96B27]'
              : 'bg-[#F4ECE0] border-[#DECBB0] text-[#7A5329] hover:bg-[#EFE2CE]'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5" />
          智慧動線過窄檢查
        </button>

        <button
          onClick={() => {
            setToolMode('floor_patch');
            setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
            showToast('點一下房間換該房材質，或拖曳拉出特定區塊');
          }}
          className={`col-span-2 flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl border text-[11px] font-bold cursor-pointer transition ${
            toolMode === 'floor_patch'
              ? 'bg-[#2A241F] text-white border-[#2A241F]'
              : 'bg-white border-[#E2DACB] text-[#3F362E] hover:bg-[#F5EFE6]'
          }`}
        >
          <Paintbrush className="w-3.5 h-3.5" />
          分區地板／磁磚／石材
        </button>
      </div>

      {toolMode === 'floor_patch' && (
        <div className="p-2 rounded-xl bg-[#F3EDE3] border border-[#DED2C0] space-y-1.5">
          <div className="text-[10px] font-bold text-[#6E5B47]">
            選擇要套用的分區材質：
          </div>
          <select
            value={activeZoneMat}
            onChange={(e) => setActiveZoneMat(e.target.value as SurfaceMaterial)}
            className="w-full bg-white border border-[#D4C7B4] rounded-lg px-2 py-1 text-[11px] font-semibold text-[#2A241F] outline-none"
          >
            <optgroup label="木地板 / 磨石子">
              {FLOOR_MATERIALS.map((m) => (
                <option key={m.id} value={m.id}>
                  🪵 {m.label}
                </option>
              ))}
            </optgroup>
            <optgroup label="磁磚 / 天然石材">
              {TILE_MATERIALS.map((m) => (
                <option key={m.id} value={m.id}>
                  🪨 {m.label}
                </option>
              ))}
            </optgroup>
          </select>
          <div className="text-[10px] text-[#7D6E5E] leading-snug">
            • <b>單點房間</b>：獨立換該房材質
            <br />• <b>拖曳拉框</b>：新增特定區塊
          </div>
          {customPatches.length > 0 && (
            <button
              onClick={() => {
                pushHistory();
                setCustomPatches([]);
                setSelectedId(null);
              }}
              className="w-full py-1 rounded-lg bg-white border border-[#D8CEBE] text-[10px] font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
            >
              清除全部地坪圖塊 ({customPatches.length})
            </button>
          )}
        </div>
      )}

      {customPatches.length > 0 && (
        <div className="p-2 rounded-xl bg-[#F3EDE3] border border-[#DED2C0] space-y-1.5 text-[10px]">
          <div className="flex items-center justify-between font-bold text-[#5B452C]">
            <span>已建地坪圖塊 ({customPatches.length})</span>
            <button
              onClick={() => {
                const allLocked = customPatches.every((p) => p.locked);
                setCustomPatches((prev) =>
                  prev.map((p) => ({ ...p, locked: !allLocked }))
                );
                if (!allLocked && selectedPatch) setSelectedId(null);
              }}
              className="px-1.5 py-0.5 rounded-md bg-white border border-[#D4C7B4] text-[9px] font-bold cursor-pointer"
            >
              {customPatches.every((p) => p.locked) ? '全部解鎖' : '全部鎖定'}
            </button>
          </div>
          <div className="space-y-1 max-h-28 overflow-y-auto studio-scroll">
            {customPatches.map((cp, idx) => (
              <div
                key={cp.id}
                className={`flex items-center justify-between gap-1 px-1.5 py-1 rounded-lg border ${
                  selectedId === cp.id
                    ? 'bg-[#EFE5D7] border-[#BFA88B]'
                    : 'bg-white border-[#E5DDD0]'
                }`}
              >
                <button
                  onClick={() => {
                    if (cp.locked) {
                      setCustomPatches((prev) =>
                        prev.map((p) =>
                          p.id === cp.id ? { ...p, locked: false } : p
                        )
                      );
                    }
                    setSelectedId(cp.id);
                    setToolMode('select');
                  }}
                  className="flex-1 text-left font-semibold text-[#2A241F] truncate cursor-pointer"
                  title="點選編輯節點範圍（若已鎖定將自動解鎖）"
                >
                  {cp.zoneKind === 'tile'
                    ? '🚿 '
                    : cp.zoneKind === 'independent'
                      ? '✨ '
                      : '🏠 '}
                  {cp.label} {idx + 1}
                </button>
                <button
                  onClick={() => {
                    setCustomPatches((prev) =>
                      prev.map((p) =>
                        p.id === cp.id ? { ...p, locked: !p.locked } : p
                      )
                    );
                    if (!cp.locked && selectedId === cp.id) setSelectedId(null);
                  }}
                  className={`p-1 rounded-md cursor-pointer ${
                    cp.locked
                      ? 'bg-amber-100 text-amber-800'
                      : 'hover:bg-[#EFEAE0] text-[#5B5045]'
                  }`}
                  title={cp.locked ? '已鎖定（點擊解鎖）' : '點擊鎖定防誤觸'}
                >
                  {cp.locked ? (
                    <Lock className="w-3 h-3" />
                  ) : (
                    <Unlock className="w-3 h-3" />
                  )}
                </button>
                <button
                  onClick={() => {
                    pushHistory();
                    setCustomPatches((prev) => prev.filter((p) => p.id !== cp.id));
                    if (selectedId === cp.id) setSelectedId(null);
                  }}
                  className="p-1 rounded-md hover:bg-red-50 text-[#7A6D5F] hover:text-red-600 cursor-pointer"
                  title="刪除此地坪圖塊"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="h-px bg-[#E5DDD0]" />

      <div className="text-[11px] font-bold text-[#85786A] px-1">
        圖面匯入與建築補繪
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button
          onClick={() => inkFileInputRef.current?.click()}
          className="col-span-2 flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-[#EFE5D7] border border-[#CEB89B] text-[#5B4022] text-[11px] font-bold hover:bg-[#E7DAC6] cursor-pointer"
          title="支援 AutoCAD (.dxf)、向量 PDF (.pdf) 與黑白墨線圖片"
        >
          <Upload className="w-3.5 h-3.5" />
          匯入 DXF / PDF / 圖檔
        </button>

        <button
          onClick={() => {
            setToolMode('draw_wall');
            setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
            setMobileDrawer('none');
            showToast(`畫實牆（厚 ${wallThickness} cm）：拖曳拉出水平／垂直實心牆`);
          }}
          className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[10px] font-semibold cursor-pointer ${
            toolMode === 'draw_wall'
              ? 'bg-[#2A241F] text-white border-[#2A241F]'
              : 'bg-white border-[#E2DACB] text-[#3F362E] hover:bg-[#F5EFE6]'
          }`}
        >
          <span className="text-xs font-black leading-none">▬</span>
          畫實牆
        </button>

        <button
          onClick={() => {
            setToolMode('place_door');
            setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
            setMobileDrawer('none');
            showToast('放互動門：可於下方選擇「單開 / 滑門 / 雙開」，再點一下牆面門洞位置放置');
          }}
          className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[10px] font-semibold cursor-pointer ${
            toolMode === 'place_door'
              ? 'bg-[#246D8A] text-white border-[#246D8A]'
              : 'bg-white border-[#E2DACB] text-[#3F362E] hover:bg-[#F5EFE6]'
          }`}
        >
          <span className="text-xs font-bold leading-none">◔</span>
          放互動門
        </button>

        <button
          onClick={() => {
            setToolMode('place_window');
            setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
            setMobileDrawer('none');
            showToast('放窗戶：拖曳拉出標準雙線玻璃窗');
          }}
          className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[10px] font-semibold cursor-pointer ${
            toolMode === 'place_window'
              ? 'bg-[#4B6B7A] text-white border-[#4B6B7A]'
              : 'bg-white border-[#E2DACB] text-[#3F362E] hover:bg-[#F5EFE6]'
          }`}
        >
          <span className="text-xs font-bold leading-none">═</span>
          放窗戶
        </button>

        <button
          onClick={() => {
            if (!customInk && !vectorUnderlay) {
              showToast('請先匯入 DXF / PDF / 墨線圖');
              return;
            }
            setToolMode('calibrate');
            setCalibratePts([]);
            setMobileDrawer('none');
            showToast('1:1 比例校準：點選圖上兩端點（如門寬 90cm）即可校準');
          }}
          className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[10px] font-semibold cursor-pointer ${
            toolMode === 'calibrate'
              ? 'bg-[#B84A24] text-white border-[#B84A24]'
              : 'bg-white border-[#E2DACB] text-[#3F362E] hover:bg-[#F5EFE6]'
          }`}
        >
          <Ruler className="w-3.5 h-3.5" />
          1:1 校準
        </button>

        {toolMode === 'draw_wall' && (
          <div className="col-span-2 flex items-center justify-between gap-1 px-2 py-1.5 rounded-xl bg-[#F3EDE3] border border-[#DED2C0]">
            <span className="text-[10px] font-bold text-[#6E5B47]">牆厚</span>
            <div className="flex gap-1">
              {([12, 15, 20] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => setWallThickness(t)}
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                    wallThickness === t
                      ? 'bg-[#2A241F] text-white'
                      : 'bg-white text-[#5B5045]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
        )}

        {toolMode === 'place_door' && (
          <div className="col-span-2 flex items-center justify-between gap-1 px-2 py-1.5 rounded-xl bg-[#EBF3F7] border border-[#C6DCE6]">
            <span className="text-[10px] font-bold text-[#246D8A]">門型</span>
            <div className="flex gap-1">
              {(
                [
                  { id: 'swing', label: '單開' },
                  { id: 'sliding', label: '滑門' },
                  { id: 'double_swing', label: '雙開' },
                ] as const
              ).map((dt) => (
                <button
                  key={dt.id}
                  onClick={() => setActiveDoorType(dt.id)}
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                    activeDoorType === dt.id
                      ? 'bg-[#246D8A] text-white'
                      : 'bg-white text-[#3F535E] hover:bg-[#F5FAFC]'
                  }`}
                >
                  {dt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {toolMode === 'place_window' && (
          <div className="col-span-2 flex items-center justify-between gap-1 px-2 py-1.5 rounded-xl bg-[#EDF3F6] border border-[#CADAE2]">
            <span className="text-[10px] font-bold text-[#3C5B6A]">窗型</span>
            <div className="flex gap-1">
              {(
                [
                  { id: 'sliding', label: '一般' },
                  { id: 'fixed', label: '單片' },
                  { id: 'awning', label: '外推' },
                ] as const
              ).map((wt) => (
                <button
                  key={wt.id}
                  onClick={() => setActiveWindowType(wt.id)}
                  className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold cursor-pointer ${
                    activeWindowType === wt.id
                      ? 'bg-[#4B6B7A] text-white'
                      : 'bg-white text-[#3F535E] hover:bg-[#F5FAFC]'
                  }`}
                >
                  {wt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {unit.walls.some((w) => !!w.id) && (() => {
          const customWalls = unit.walls.filter((w) => !!w.id);
          const allLocked = customWalls.every((w) => w.locked);
          const lockedCnt = customWalls.filter((w) => w.locked).length;
          return (
            <div className="col-span-2 flex items-center justify-between gap-1 px-2 py-1.5 rounded-xl bg-[#F3EDE3] border border-[#DED2C0] text-[10px]">
              <span className="font-bold text-[#5B452C] truncate">
                自建牆線 ({customWalls.length})
                {lockedCnt > 0 && `・已鎖 ${lockedCnt}`}
              </span>
              <button
                onClick={() => {
                  const nextLock = !allLocked;
                  updateCurrentUnit((u) => ({
                    ...u,
                    walls: u.walls.map((w) =>
                      w.id ? { ...w, locked: nextLock } : w
                    ),
                  }));
                  if (nextLock && selectedWall) setSelectedId(null);
                  showToast(
                    nextLock
                      ? '已鎖定全部自建牆線，編輯家具不再誤點！'
                      : '已解鎖全部自建牆線，可重新拖曳或微調'
                  );
                }}
                className={`flex items-center gap-1 px-2 py-0.5 rounded-lg border font-bold cursor-pointer shrink-0 ${
                  allLocked
                    ? 'bg-amber-100 border-amber-300 text-amber-900'
                    : 'bg-white border-[#D4C7B4] text-[#2A241F] hover:bg-[#FAF7F2]'
                }`}
              >
                {allLocked ? (
                  <>
                    <Unlock className="w-3 h-3" />
                    全部解鎖
                  </>
                ) : (
                  <>
                    <Lock className="w-3 h-3" />
                    全部鎖定
                  </>
                )}
              </button>
            </div>
          );
        })()}

        {customInk && (
          <>
            <button
              onClick={handleAutoDetectInkWalls}
              className="col-span-2 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl bg-[#2A241F] text-white text-[11px] font-bold hover:opacity-90 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-300" />
              自動偵測牆體＆鎖點
            </button>
            <button
              onClick={() => {
                setToolMode('magic_floor');
                setMobileDrawer('none');
                showToast('魔術棒：點一下房間空白處自動填木地板分層');
              }}
              className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-xl border text-[10px] font-semibold cursor-pointer ${
                toolMode === 'magic_floor'
                  ? 'bg-[#8A5A2B] text-white border-[#8A5A2B]'
                  : 'bg-white border-[#E2DACB] text-[#3F362E]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              魔術填木紋
            </button>
            <button
              onClick={() => {
                setToolMode('magic_tile');
                setMobileDrawer('none');
                showToast('魔術棒：點一下廚衛空白處自動填磁磚分層');
              }}
              className={`flex flex-col items-center justify-center gap-1 py-1.5 px-1 rounded-xl border text-[10px] font-semibold cursor-pointer ${
                toolMode === 'magic_tile'
                  ? 'bg-[#4B6B7A] text-white border-[#4B6B7A]'
                  : 'bg-white border-[#E2DACB] text-[#3F362E]'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              魔術填磁磚
            </button>
            <div className="col-span-2 px-1.5 py-1 rounded-xl bg-[#F3EDE3] space-y-1">
              <div className="flex justify-between text-[10px] font-semibold text-[#6E5B47]">
                <span>底圖透明度</span>
                <span>{Math.round(customInk.opacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={Math.round(customInk.opacity * 100)}
                onChange={(e) =>
                  setCustomInk((prev) =>
                    prev ? { ...prev, opacity: Number(e.target.value) / 100 } : prev
                  )
                }
                className="w-full accent-[#2A241F]"
              />
            </div>
          </>
        )}

        {vectorUnderlay && (
          <div className="col-span-2 p-2 rounded-xl bg-[#F3EDE3] border border-[#DED2C0] space-y-1.5 text-[10px]">
            <div className="flex items-center justify-between font-bold text-[#5B452C]">
              <span>
                {vectorUnderlay.sourceType === 'dxf' ? 'CAD 向量底線' : 'PDF 向量底線'}
              </span>
              <button
                onClick={() =>
                  setVectorUnderlay((prev) =>
                    prev ? { ...prev, visible: !prev.visible } : prev
                  )
                }
                className="px-1.5 py-0.5 rounded-md bg-white border border-[#D4C7B4] cursor-pointer"
              >
                {vectorUnderlay.visible ? '顯示中' : '已隱藏'}
              </button>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(vectorUnderlay.opacity * 100)}
              onChange={(e) =>
                setVectorUnderlay((prev) =>
                  prev ? { ...prev, opacity: Number(e.target.value) / 100 } : prev
                )
              }
              className="w-full accent-[#2A241F]"
            />
            {vectorUnderlay.layers.length > 1 && (
              <div className="flex flex-wrap gap-1 pt-0.5 max-h-16 overflow-y-auto studio-scroll">
                {vectorUnderlay.layers.slice(0, 12).map((ly) => {
                  const isHidden = vectorUnderlay.hiddenLayers.includes(ly);
                  return (
                    <button
                      key={ly}
                      onClick={() =>
                        setVectorUnderlay((prev) => {
                          if (!prev) return prev;
                          const next = isHidden
                            ? prev.hiddenLayers.filter((x) => x !== ly)
                            : [...prev.hiddenLayers, ly];
                          return { ...prev, hiddenLayers: next };
                        })
                      }
                      className={`px-1.5 py-0.5 rounded-md text-[9px] font-semibold cursor-pointer ${
                        isHidden
                          ? 'bg-white/50 text-[#9C9082] line-through'
                          : 'bg-[#2A241F] text-white'
                      }`}
                    >
                      {ly}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="h-px bg-[#E5DDD0]" />

      <div className="space-y-1.5 px-1 text-[11px] text-[#5B4D3E]">
        <label className="flex items-center justify-between cursor-pointer">
          <span className="font-semibold">貼牆自動吸附</span>
          <input
            type="checkbox"
            checked={snapToWalls}
            onChange={(e) => setSnapToWalls(e.target.checked)}
            className="accent-[#2A241F]"
          />
        </label>
        <label className="flex items-center justify-between cursor-pointer">
          <span className="font-semibold">顯示尺寸標註</span>
          <input
            type="checkbox"
            checked={showDims}
            onChange={(e) => setShowDims(e.target.checked)}
            className="accent-[#2A241F]"
          />
        </label>
        <label className="flex items-center justify-between cursor-pointer">
          <span className="font-semibold">顯示立體陰影</span>
          <input
            type="checkbox"
            checked={showShadows}
            onChange={(e) => setShowShadows(e.target.checked)}
            className="accent-[#2A241F]"
          />
        </label>
        <label className="flex items-center justify-between cursor-pointer">
          <span className="font-semibold">顯示智慧引導</span>
          <input
            type="checkbox"
            checked={showSmartGuide}
            onChange={(e) => toggleSmartGuide(e.target.checked)}
            className="accent-[#2A241F]"
          />
        </label>
      </div>
    </div>
  );

  // Shared Catalog Panel JSX
  const renderCatalogPanelContent = () => (
    <div className="flex flex-col gap-2 h-full min-h-0">
      <div className="flex items-center justify-between px-1 shrink-0">
        <span className="text-xs font-bold text-[#2A241F]">
          全系列家具與植栽圖塊
        </span>
        <span className="text-[11px] text-[#8C7D6E]">點選放置</span>
      </div>
      <div className="flex flex-wrap gap-1 text-[11px] font-semibold shrink-0">
        {FURNITURE_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            onClick={() => setActiveCategory(cat.id)}
            className={`px-2 py-1 rounded-lg cursor-pointer transition ${
              activeCategory === cat.id
                ? 'bg-[#2A241F] text-white'
                : 'bg-[#EFEAE0] text-[#5C5044] hover:bg-[#E4DCCF]'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto studio-scroll pr-0.5">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-2 pb-4">
          {filteredCatalog.map((entry) => {
            const isPending = pendingCatalogItem?.type === entry.type;
            return (
              <button
                key={entry.type}
                onClick={() => handleAddFurniture(entry)}
                className={`rounded-xl border p-1.5 flex flex-col items-center transition cursor-pointer ${
                  isPending
                    ? 'border-[#246D8A] bg-[#EEF6FA] ring-2 ring-[#246D8A]/30 shadow-xs'
                    : 'border-[#E3DACB] bg-white hover:border-[#B59876] hover:shadow-sm'
                }`}
              >
                <FurnitureThumb item={entry} styleMode={thumbStyle} />
                <span className="text-[11px] font-semibold text-[#3B332B] mt-1">
                  {entry.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <div className="h-[100dvh] w-screen flex flex-col bg-[#EDE9E0] text-[#2A241F] overflow-hidden select-none">
      {showSplash && <SplashLoader onDone={() => setShowSplash(false)} />}

      {/* Hidden File Inputs */}
      <input
        ref={inkFileInputRef}
        type="file"
        accept=".dxf,.pdf,image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleUploadInk}
      />
      <input
        ref={projectFileInputRef}
        type="file"
        accept=".pflow,.atplan,application/json"
        className="hidden"
        onChange={handleOpenProjectFile}
      />

      {/* TOP RESPONSIVE HORIZONTALLY-SCROLLABLE TOOLBAR (All controls always accessible, zero hiding/overlap!) */}
      <header className="relative shrink-0 bg-[#FAF8F4] border-b border-[#DDD5C7] z-30">
        <div
          onWheel={(e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
              e.currentTarget.scrollLeft += e.deltaY;
            }
          }}
          className="h-[56px] lg:h-[60px] px-2.5 lg:px-3.5 flex items-center justify-between gap-2.5 overflow-x-auto overflow-y-hidden studio-scroll-x whitespace-nowrap"
        >
          {/* GROUP 1 & 2 (Left): Brand + Project Name | Project & Unit Cluster */}
          <div className="flex items-center gap-2 shrink-0">
            {/* Brand Logo + Inline Editable Project Name */}
            <div className="flex items-center gap-2 shrink-0">
              <StudioLogo sheen className="w-8 h-8 lg:w-9 lg:h-9 shrink-0 shadow-xs" />
              <div className="flex flex-col leading-tight w-[115px] sm:w-[140px] lg:w-[160px] shrink-0">
                <input
                  type="text"
                  value={projectName}
                  onChange={(e) => {
                    setProjectName(e.target.value);
                    setIsDirty(true);
                  }}
                  title="點擊直接修改當下專案名稱"
                  className="w-full bg-transparent hover:bg-[#EFEAE0]/70 focus:bg-white border border-transparent focus:border-[#D8CEBE] rounded-md px-1 -ml-1 text-xs font-bold text-[#26201B] outline-none truncate"
                />
                <div className="text-[10px] text-[#7D7165] flex items-center gap-1">
                  <span>PlanFlow Studio</span>
                  {isDirty && (
                    <span className="text-amber-600 font-semibold">• 未存檔</span>
                  )}
                </div>
              </div>
            </div>

            <div className="h-5 w-px bg-[#DFD6C7] shrink-0" />

            {/* Unified Project & Unit Buttons */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => {
                  setFileMenuOpen((v) => !v);
                  setUnitMenuOpen(false);
                }}
                title={isDirty ? '檔案管理（有尚未儲存的變更）' : '檔案與專案管理'}
                className={`relative flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition shrink-0 ${
                  fileMenuOpen
                    ? 'bg-[#2A241F] text-[#FAF7F2] border-[#2A241F]'
                    : 'bg-white border-[#D8CEBE] hover:bg-[#F3EDE3] text-[#2A241F]'
                }`}
              >
                <span>檔案</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                {isDirty && (
                  <span className="w-2 h-2 rounded-full bg-amber-500 absolute -top-0.5 -right-0.5 ring-2 ring-white" />
                )}
              </button>

              <button
                onClick={() => {
                  setUnitMenuOpen((v) => !v);
                  setFileMenuOpen(false);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs cursor-pointer max-w-[180px] transition shrink-0 ${
                  unitMenuOpen
                    ? 'bg-[#2A241F] text-[#FAF7F2] border-[#2A241F]'
                    : 'bg-[#F2EDE4] hover:bg-[#EAE2D5] border-[#DFD6C7] text-[#2A241F]'
                }`}
              >
                <span className="text-[11px] font-bold opacity-70 shrink-0">
                  戶型
                </span>
                <span className="font-bold truncate">{unit.name}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70 shrink-0" />
              </button>
            </div>
          </div>

          {/* GROUP 3 (Center): 4 Render Style / View Mode Switcher (+ inline Iso Rotate) */}
          <div className="flex items-center gap-1 bg-[#EFEAE0] p-1 rounded-2xl border border-[#DFD6C7] shrink-0">
            <span className="text-[11px] font-bold text-[#85786A] pl-2 pr-1 shrink-0">
              渲染風格
            </span>
            <button
              onClick={() => setViewMode('studio3d')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition shrink-0 ${
                viewMode === 'studio3d'
                  ? 'bg-[#2A241F] text-[#FAF7F2] shadow-xs'
                  : 'text-[#5B5045] hover:bg-white/70'
              }`}
            >
              ☀️ 暖陽
            </button>
            <button
              onClick={() => setViewMode('modern_luxe')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition shrink-0 ${
                viewMode === 'modern_luxe'
                  ? 'bg-[#2A241F] text-[#FAF7F2] shadow-xs'
                  : 'text-[#5B5045] hover:bg-white/70'
              }`}
              title="沉穩內斂現代輕奢風（純白底圖＋深石灰牆體＋煙燻木紋）"
            >
              🖤 沉穩
            </button>
            <button
              onClick={() => setViewMode('watercolor')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition shrink-0 ${
                viewMode === 'watercolor'
                  ? 'bg-[#2A241F] text-[#FAF7F2] shadow-xs'
                  : 'text-[#5B5045] hover:bg-white/70'
              }`}
            >
              🎨 水彩
            </button>
            <button
              onClick={() => setViewMode('cad_bw')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition shrink-0 ${
                viewMode === 'cad_bw'
                  ? 'bg-[#1A1A1A] text-white shadow-xs'
                  : 'text-[#5B5045] hover:bg-white/70'
              }`}
              title="2D 純黑白 CAD 線圖風格（所有圖塊與地坪僅保留黑白灰階線條，無材質色塊填充）"
            >
              📐 黑白
            </button>
            <button
              onClick={() => setViewMode('iso')}
              className={`px-2.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition shrink-0 ${
                viewMode === 'iso'
                  ? 'bg-[#2A241F] text-[#FAF7F2] shadow-xs'
                  : 'text-[#5B5045] hover:bg-white/70'
              }`}
            >
              🏠 2.5D
            </button>
            {viewMode === 'iso' && (
              <>
                <div className="h-4 w-px bg-[#D5C9B6] mx-0.5 shrink-0" />
                <button
                  onClick={() => setIsoQuarter((q) => (q + 1) % 4)}
                  className="flex items-center gap-1 px-2 py-1.5 rounded-xl bg-white text-[#5B4126] text-xs font-bold hover:bg-[#FAF7F2] cursor-pointer shadow-2xs shrink-0"
                  title="旋轉 2.5D 視角 90°"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                  <span>換一面</span>
                </button>
              </>
            )}
          </div>

          {/* GROUP 4 (Right): Undo | Export | Utilities */}
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              onClick={handleUndo}
              disabled={history.length === 0}
              className="flex items-center justify-center w-8 h-8 rounded-xl bg-white border border-[#DDD5C7] text-[#473E35] hover:bg-[#F3EDE3] disabled:opacity-40 cursor-pointer shrink-0"
              title="復原上一步 (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>

            <div className="h-5 w-px bg-[#DFD6C7] shrink-0" />

            <button
              onClick={() => setShowExportModal(true)}
              className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#2A241F] text-[#FAF7F2] text-xs font-bold hover:opacity-90 cursor-pointer shrink-0"
              title="匯出高解析 PNG 或 Adobe Illustrator 向量圖檔"
            >
              <Download className="w-3.5 h-3.5" />
              <span>匯出</span>
            </button>

            <div className="h-5 w-px bg-[#DFD6C7] shrink-0" />

            <div className="flex items-center gap-1 shrink-0">
              <button
                onClick={() => setShowHelpModal(true)}
                className="flex items-center justify-center w-8 h-8 rounded-xl bg-white border border-[#DDD5C7] text-[#8A5A2B] hover:bg-[#F3EDE3] cursor-pointer shrink-0"
                title="基本使用教學 (幫助)"
              >
                <HelpCircle className="w-4 h-4" />
              </button>
              <button
                onClick={toggleFullscreen}
                className="flex items-center justify-center w-8 h-8 rounded-xl bg-white border border-[#DDD5C7] text-[#473E35] hover:bg-[#F3EDE3] cursor-pointer shrink-0"
                title="切換全螢幕"
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* FLOATING DROPDOWNS RENDERED OUTSIDE HORIZONTAL SCROLL CONTAINER SO THEY NEVER CLIP */}
        {fileMenuOpen && (
          <div className="fixed left-3 top-[60px] lg:top-[64px] w-60 bg-[#FAF8F4] border border-[#D8CEBE] rounded-2xl shadow-2xl p-1.5 z-50 text-xs space-y-0.5">
            <button
              onClick={handleSaveProjectFile}
              className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl bg-emerald-50/80 hover:bg-emerald-100/80 text-left font-bold text-[#1F4A34] cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <Save className="w-4 h-4 text-emerald-700" />
                儲存專案檔 (.pflow)
              </span>
              {isDirty && (
                <span className="text-[10px] px-1.5 py-0.5 rounded-full bg-amber-500 text-white font-bold">
                  未存
                </span>
              )}
            </button>
            <div className="h-px bg-[#EAE2D5] my-1" />
            <button
              onClick={handleNewBlankProject}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl hover:bg-[#EFEAE0] text-left font-semibold cursor-pointer"
            >
              <FilePlus2 className="w-4 h-4 text-[#8A5A2B]" />
              開新空白專案
            </button>
            <button
              onClick={() => {
                setFileMenuOpen(false);
                projectFileInputRef.current?.click();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl hover:bg-[#EFEAE0] text-left font-semibold cursor-pointer"
            >
              <FolderOpen className="w-4 h-4 text-[#246D8A]" />
              開啟本機舊檔 (.pflow)
            </button>
            <button
              onClick={() => {
                setFileMenuOpen(false);
                setShowStartHub(true);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl hover:bg-[#EFEAE0] text-left font-semibold cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-[#A0703B]" />
              開啟啟動大廳 (Start Hub)
            </button>
            <div className="h-px bg-[#EAE2D5] my-1" />
            <button
              onClick={() => {
                setFileMenuOpen(false);
                handleResetSample();
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl hover:bg-[#EFEAE0] text-left font-semibold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4 text-[#8A5A2B]" />
              還原此戶型預設範例
            </button>
            <button
              onClick={() => {
                setFileMenuOpen(false);
                setShowBom(true);
              }}
              className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl hover:bg-[#EFEAE0] text-left font-semibold cursor-pointer"
            >
              <ClipboardList className="w-4 h-4 text-[#5B5045]" />
              尺寸台尺清單 (BOM .csv)
            </button>
          </div>
        )}

        {unitMenuOpen && (
          <div className="fixed left-3 sm:left-48 top-[60px] lg:top-[64px] w-80 max-w-[92vw] bg-[#FAF8F4] border border-[#D8CEBE] rounded-2xl shadow-2xl p-2 z-50 text-xs space-y-1.5">
            <div className="flex items-center justify-between px-2 py-1 border-b border-[#EAE2D5]">
              <span className="font-bold text-[#6E5B47]">
                專案戶型管理 ({units.length})
              </span>
              <button
                onClick={handleAddBlankUnit}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#2A241F] text-[#FAF7F2] text-[11px] font-bold hover:opacity-90 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                新增戶型
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto studio-scroll space-y-1">
              {units.map((u) => {
                const isEditing = editingUnitId === u.id;
                const isCurrent = u.id === unitId;
                if (isEditing) {
                  return (
                    <div
                      key={u.id}
                      className="p-2 rounded-xl bg-white border border-[#BFA88B] space-y-1.5"
                    >
                      <input
                        type="text"
                        value={editUnitName}
                        onChange={(e) => setEditUnitName(e.target.value)}
                        placeholder="輸入戶型名稱 (如 A1 戶・3房)"
                        className="w-full px-2 py-1 rounded-lg border border-[#D8CEBE] bg-[#FAF8F4] font-bold text-xs outline-none"
                      />
                      <input
                        type="text"
                        value={editUnitSub}
                        onChange={(e) => setEditUnitSub(e.target.value)}
                        placeholder="輸入戶型備註 / 坪數說明"
                        className="w-full px-2 py-1 rounded-lg border border-[#D8CEBE] bg-[#FAF8F4] text-[11px] outline-none"
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          onClick={() => setEditingUnitId(null)}
                          className="px-2 py-1 rounded-lg bg-[#EFEAE0] text-[#5B5045] font-semibold cursor-pointer"
                        >
                          取消
                        </button>
                        <button
                          onClick={() => handleSaveEditUnit(u.id)}
                          className="px-2.5 py-1 rounded-lg bg-[#2A241F] text-white font-bold cursor-pointer"
                        >
                          儲存
                        </button>
                      </div>
                    </div>
                  );
                }
                return (
                  <div
                    key={u.id}
                    className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border transition ${
                      isCurrent
                        ? 'bg-[#EFE5D7] border-[#C9B396]'
                        : 'bg-white border-transparent hover:bg-[#F3EDE3]'
                    }`}
                  >
                    <button
                      onClick={() => switchUnit(u.id)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="font-bold text-[#2A241F] truncate">
                        {u.name}
                      </div>
                      <div className="text-[10px] text-[#7A6D5F] truncate">
                        {u.subtitle || '無備註'}
                      </div>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => handleStartEditUnit(u)}
                        className="p-1.5 rounded-lg hover:bg-white text-[#5B5045] cursor-pointer"
                        title="編輯名稱與備註"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDeleteUnit(u.id)}
                        className="p-1.5 rounded-lg hover:bg-red-50 text-[#7A6D5F] hover:text-red-600 cursor-pointer"
                        title="刪除此戶型"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* MAIN RESPONSIVE WORKSPACE */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* DESKTOP LEFT TOOL DOCK */}
        <aside className="hidden lg:flex w-[166px] shrink-0 bg-[#FAF8F4] border-r border-[#DDD5C7] p-2.5 flex-col gap-2.5 overflow-y-auto studio-scroll">
          {renderToolPanelContent()}

          {/* Whole-room Floor & Tile Material Controls (Desktop Left Dock: Separate Main Floor Grid vs Kitchen/Bath Tile Grid!) */}
          <div className="h-px bg-[#E5DDD0] shrink-0" />
          <div className="space-y-2.5 pb-2">
            <div className="text-[11px] font-bold text-[#85786A] px-1">
              全室主地坪
            </div>
            <div className="space-y-1.5">
              <select
                value={floorMat}
                onChange={(e) =>
                  handleGlobalFloorMatChange(e.target.value as FloorMaterial)
                }
                className="w-full bg-white border border-[#DDD5C7] rounded-xl px-2 py-1.5 text-[11px] font-semibold text-[#2A241F] cursor-pointer outline-none"
              >
                {FLOOR_MATERIALS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-[#7A6B5C] px-1">
                  主地坪分割 (cm)
                </label>
                <div className="grid grid-cols-2 gap-1">
                  {TILE_GRID_SIZES.map((g) => (
                    <button
                      key={`f-${g.size}`}
                      onClick={() => {
                        setFloorGridSize(g.size);
                        setIsDirty(true);
                      }}
                      className={`py-1 px-1 rounded-lg border text-[10px] font-bold cursor-pointer transition ${
                        floorGridSize === g.size
                          ? 'bg-[#2A241F] text-white border-[#2A241F]'
                          : 'bg-white border-[#DDD5C7] text-[#4A4036] hover:bg-[#F3EDE3]'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="h-px bg-[#E5DDD0]" />

            <div className="text-[11px] font-bold text-[#85786A] px-1">
              廚衛／陽台磁磚
            </div>
            <div className="space-y-1.5">
              <select
                value={tileMat}
                onChange={(e) =>
                  handleGlobalTileMatChange(e.target.value as TileMaterial)
                }
                className="w-full bg-white border border-[#DDD5C7] rounded-xl px-2 py-1.5 text-[11px] font-semibold text-[#2A241F] cursor-pointer outline-none"
              >
                {TILE_MATERIALS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <div className="space-y-1">
                <label className="text-[10px] font-semibold text-[#7A6B5C] px-1">
                  廚衛磚縫分割 (cm)
                </label>
                <div className="grid grid-cols-2 gap-1">
                  {TILE_GRID_SIZES.map((g) => (
                    <button
                      key={`t-${g.size}`}
                      onClick={() => {
                        setTileGridSize(g.size);
                        setIsDirty(true);
                      }}
                      className={`py-1 px-1 rounded-lg border text-[10px] font-bold cursor-pointer transition ${
                        tileGridSize === g.size
                          ? 'bg-[#2A241F] text-white border-[#2A241F]'
                          : 'bg-white border-[#DDD5C7] text-[#4A4036] hover:bg-[#F3EDE3]'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </aside>

        {/* CENTER INTERACTIVE CANVAS + FIXED CORNER HUD */}
        <main className="flex-1 min-w-0 relative bg-[#F4F1EA] overflow-hidden">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            onDoubleClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            className={`w-full h-full touch-none ${
              toolMode === 'select'
                ? 'cursor-grab active:cursor-grabbing'
                : 'cursor-crosshair'
            }`}
          />

          {/* SMART CONTEXTUAL NEXT-STEP GUIDE BUBBLE (With Colloquial Search & 1-Click Guidance!) */}
          {smartGuideTip && !showStartHub && !showSplash && (
            <SmartGuideBubble
              tip={smartGuideTip}
              onRunCommand={(cmd: SmartGuideCommandId) => {
                const openCatalog = (cat: FurnitureCategory) => {
                  setActiveCategory(cat);
                  if (window.innerWidth < 1024) setMobileDrawer('catalog');
                  showToast('已為您切換至對應圖塊分類，點擊或拖曳即可放入平面圖！');
                };
                switch (cmd) {
                  case 'import_plan':
                    inkFileInputRef.current?.click();
                    break;
                  case 'calibrate':
                    if (!customInk && !vectorUnderlay) {
                      showToast('請先匯入底圖或 CAD 檔再進行 1:1 比例校準');
                    } else {
                      setToolMode('calibrate');
                      setCalibratePts([]);
                      showToast('請點選圖上兩端點（如門寬 90cm）校準 1:1 比例');
                    }
                    break;
                  case 'detect_walls':
                    handleAutoDetectInkWalls();
                    break;
                  case 'draw_wall':
                    setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
                    setToolMode('draw_wall');
                    showToast(`畫實牆模式（厚 ${wallThickness} cm）：拖曳即可拉出實牆`);
                    break;
                  case 'place_door_swing':
                    setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
                    setActiveDoorType('swing');
                    setToolMode('place_door');
                    showToast('放單開門：點一下牆面門洞即可自動鎖牆放置');
                    break;
                  case 'place_door_sliding':
                    setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
                    setActiveDoorType('sliding');
                    setToolMode('place_door');
                    showToast('放滑門：點一下牆面門洞即可放置透明單片滑門');
                    break;
                  case 'place_door_double':
                    setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
                    setActiveDoorType('double_swing');
                    setToolMode('place_door');
                    showToast('放雙開門：點一下牆面門洞即可放置對開雙開門');
                    break;
                  case 'place_window':
                    setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
                    setToolMode('place_window');
                    showToast('放窗戶：沿著牆面拖曳即可拉出標準雙軌玻璃窗');
                    break;
                  case 'magic_floor':
                    setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
                    setToolMode('magic_floor');
                    showToast('魔術棒鋪木地板：點一下房間空白處自動填滿主地坪');
                    break;
                  case 'magic_tile':
                    setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
                    setToolMode('magic_tile');
                    showToast('魔術棒鋪磁磚：點一下浴室或廚房空白處自動鋪磚');
                    break;
                  case 'floor_patch':
                    setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
                    setToolMode('floor_patch');
                    showToast('手拉分區地坪：拖曳拉出區域，建立後可自由拖曳節點塑形');
                    break;
                  case 'wall_cabinet_i':
                    setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
                    setToolMode('wall_cabinet_i');
                    showToast('一字牆櫃：沿牆拖曳拉出精準長度系統櫃');
                    break;
                  case 'wall_cabinet_l':
                    setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
                    setToolMode('wall_cabinet_l');
                    showToast('L 型牆櫃：點 3 個轉折點繪製 L 型系統櫃');
                    break;
                  case 'curved_cabinet':
                    setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
                    setToolMode('curved_cabinet');
                    showToast('圓弧系統櫃：依序點選轉折點，點兩下完成圓弧倒角櫃');
                    break;
                  case 'cat_bathroom':
                    openCatalog('bathroom');
                    break;
                  case 'cat_living':
                    openCatalog('living');
                    break;
                  case 'cat_bedroom':
                    openCatalog('bedroom');
                    break;
                  case 'cat_dining':
                    openCatalog('dining');
                    break;
                  case 'cat_cabinet':
                    openCatalog('cabinet');
                    break;
                  case 'cat_decor':
                    openCatalog('decor');
                    break;
                  case 'cat_appliance':
                    openCatalog('appliance');
                    break;
                  case 'measure':
                    setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
                    setToolMode('measure');
                    setMeasurePts([]);
                    showToast('CAD 尺寸標註：點選起點與終點即可建立可編輯尺寸線');
                    break;
                  case 'text':
                    setViewMode((m) => (m === 'iso' ? 'studio3d' : m));
                    setToolMode('text');
                    showToast('新增文字標註：在畫布任一位置點一下即可輸入文字');
                    break;
                  case 'style_cad_bw':
                    setViewMode('cad_bw');
                    showToast('已切換至「📐 黑白」2D 純線圖風格');
                    break;
                  case 'style_studio3d':
                    setViewMode('studio3d');
                    break;
                  case 'style_modern_luxe':
                    setViewMode('modern_luxe');
                    break;
                  case 'style_watercolor':
                    setViewMode('watercolor');
                    break;
                  case 'view_iso':
                    setViewMode('iso');
                    showToast('已切換至 2.5D 立體模式！');
                    break;
                  case 'open_export':
                    setShowExportModal(true);
                    break;
                  case 'open_help':
                    setShowHelpModal(true);
                    break;
                  case 'new_project':
                    handleNewBlankProject();
                    break;
                }
              }}
              onDismiss={() => {
                toggleSmartGuide(false);
                showToast('已關閉智慧引導（隨時可於左側「顯示智慧引導」重新開啟）');
              }}
            />
          )}

          {/* TOP-CENTER 1:1 CALIBRATION WIZARD BAR */}
          {toolMode === 'calibrate' && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 flex flex-wrap items-center justify-center gap-2 px-3.5 py-2 rounded-2xl bg-[#2A241F] text-[#FAF7F2] shadow-xl text-xs z-20 max-w-[94%]">
              <Ruler className="w-4 h-4 text-amber-400 shrink-0" />
              {calibratePts.length < 2 ? (
                <span>
                  {calibratePts.length === 0
                    ? '1:1 比例校準：請點選起點（建議選房門寬或已知牆長）'
                    : '已鎖定起點，請點選終點'}
                </span>
              ) : (
                <>
                  <span className="font-semibold text-amber-300">這兩點實際長度：</span>
                  {[
                    { cm: 90, label: '房門 90' },
                    { cm: 100, label: '大門 100' },
                    { cm: 300, label: '牆 300' },
                  ].map((preset) => (
                    <button
                      key={preset.cm}
                      onClick={() => applyCalibration(preset.cm)}
                      className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 font-bold cursor-pointer"
                    >
                      {preset.label}cm
                    </button>
                  ))}
                  <div className="flex items-center gap-1">
                    <FreeNumberInput
                      value={calibrateTargetCm}
                      min={10}
                      max={3000}
                      onCommit={(val) => setCalibrateTargetCm(val)}
                      className="w-16 px-2 py-0.5 rounded-lg bg-white text-[#2A241F] font-mono font-bold text-center outline-none"
                    />
                    <span>cm</span>
                    <button
                      onClick={() => applyCalibration(calibrateTargetCm)}
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold cursor-pointer"
                    >
                      套用
                    </button>
                  </div>
                </>
              )}
              <button
                onClick={() => {
                  setCalibratePts([]);
                  setToolMode('select');
                }}
                className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                取消
              </button>
            </div>
          )}

          {/* TOP-CENTER PENDING CATALOG BLOCK PLACEMENT BAR */}
          {pendingCatalogItem && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[#246D8A] text-white shadow-xl text-xs z-20 max-w-[92%]">
              <span className="font-bold truncate">
                準備放置「{pendingCatalogItem.label}」({pendingCatalogItem.defaultWidth}×{pendingCatalogItem.defaultDepth} cm) — 請點擊畫布位置
              </span>
              <button
                onClick={() => {
                  setPendingCatalogItem(null);
                  setHoverWorldPt(null);
                }}
                className="px-2 py-0.5 rounded-lg bg-white/20 hover:bg-white/30 text-[11px] font-bold cursor-pointer shrink-0"
              >
                取消
              </button>
            </div>
          )}

          {/* TOP-CENTER CONTEXT BAR FOR CURVED / WALL CABINET DRAFTING */}
          {toolMode === 'curved_cabinet' && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3.5 py-2 rounded-2xl bg-[#2A241F] text-[#FAF7F2] shadow-lg text-xs z-20">
              <span>已點 {draftPolyline.length} 點</span>
              <button
                onClick={handleFinishCurved}
                disabled={draftPolyline.length < 2}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-bold disabled:opacity-40 cursor-pointer"
              >
                ✓ 完成邊櫃
              </button>
              <button
                onClick={() => setDraftPolyline((p) => p.slice(0, -1))}
                disabled={draftPolyline.length === 0}
                className="px-2 py-1 rounded-lg bg-white/15 hover:bg-white/25 cursor-pointer"
              >
                退一步
              </button>
              <button
                onClick={() => {
                  setDraftPolyline([]);
                  setOsnapPoint(null);
                  setToolMode('select');
                }}
                className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                取消
              </button>
            </div>
          )}

          {/* TOAST */}
          {toast && (
            <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 px-3.5 py-1.5 rounded-full bg-[#2A241F]/92 text-[#FAF7F2] text-xs font-semibold shadow-lg z-30 whitespace-nowrap max-w-[92%] truncate">
              {toast}
            </div>
          )}

          {/* FIXED TOP-RIGHT HUD: North Arrow + CNS 1:1 Spec Badge */}
          <div className="pointer-events-none absolute top-2.5 right-2.5 sm:top-3 sm:right-3 flex items-center gap-2 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl sm:rounded-2xl bg-white/90 backdrop-blur-md border border-[#DFD6C7] shadow-sm">
            <svg
              width="24"
              height="24"
              viewBox="0 0 32 32"
              className="shrink-0 sm:w-7 sm:h-7"
            >
              <circle
                cx="16"
                cy="17"
                r="11"
                fill="none"
                stroke="#4A4036"
                strokeWidth="1.3"
              />
              <polygon points="16,7 20,21 16,17.5" fill="#2A241F" />
              <polygon
                points="16,7 12,21 16,17.5"
                fill="none"
                stroke="#2A241F"
                strokeWidth="1"
              />
              <text
                x="16"
                y="5.5"
                textAnchor="middle"
                fontSize="6.5"
                fontWeight="700"
                fill="#2A241F"
              >
                N
              </text>
            </svg>
            <div className="leading-tight border-l border-[#E4DBCC] pl-2">
              <div className="text-[10px] sm:text-[11px] font-bold text-[#2A241F]">
                CNS 建築標準
              </div>
              <div className="text-[9px] sm:text-[10px] text-[#7A6D5F] font-mono">
                1:1 公分座標
              </div>
              <div className="hidden sm:block text-[10px] font-semibold text-[#8A5A2B]">
                {unit.pingSummary}
              </div>
            </div>
          </div>

          {/* BOTTOM-CENTER FLOATING PROPERTY PANEL: FURNITURE (with FreeNumberInput!) */}
          {selectedFurniture && viewMode !== 'iso' && (
            <div className="absolute bottom-14 left-1/2 -translate-x-1/2 bg-white/96 backdrop-blur-md border border-[#D8CEBE] rounded-2xl shadow-xl px-3.5 py-2.5 flex flex-col gap-2 w-[94%] sm:w-auto max-w-[95%] z-20">
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                <span className="font-bold text-[#7A5329]">
                  {selectedFurniture.label}
                </span>
                {selectedCatalog?.sizePresets.map((sp) => (
                  <button
                    key={sp.label}
                    onClick={() => {
                      pushHistory();
                      updateSelectedFurniture({
                        width: sp.width,
                        depth: sp.depth,
                        ...(isDiningTable ? { chairCount: undefined } : {}),
                        ...(selectedFurniture.type === 'sofa_i' ||
                        selectedFurniture.type === 'sofa_l'
                          ? { sofaSeats: undefined }
                          : {}),
                      });
                    }}
                    className="px-2 py-0.5 rounded-full bg-[#F3EDE3] hover:bg-[#E7DAC6] text-[10px] sm:text-[11px] font-semibold text-[#5B452C] cursor-pointer"
                  >
                    {sp.label}
                  </button>
                ))}
              </div>

              {/* Smart Context-Aware Material Switcher (Only Physically Valid Materials per Furniture!) + Dining Chairs */}
              {(allowedMaterials.length > 0 || (isDiningTable && diningLimits)) && (
                <div className="flex flex-wrap items-center gap-2 pt-0.5 pb-0.5 border-y border-[#EFEAE0] text-xs">
                  {allowedMaterials.length > 0 && (
                    <div className="inline-flex items-center gap-0.5 p-0.5 rounded-lg bg-[#EFEAE0] border border-[#DFD6C7]">
                      {allowedMaterials.map((m) => {
                        const active =
                          (selectedFurniture.tableMaterial ||
                            allowedMaterials[0].id) === m.id;
                        return (
                          <button
                            key={m.id}
                            onClick={() => {
                              pushHistory();
                              updateSelectedFurniture({
                                tableMaterial: m.id,
                                ...(m.defaultColor
                                  ? { color: m.defaultColor }
                                  : {}),
                                ...(m.defaultShade
                                  ? { shadeColor: m.defaultShade }
                                  : {}),
                              });
                            }}
                            className={`px-2 py-0.5 rounded-md text-[11px] cursor-pointer transition ${
                              active
                                ? 'bg-[#2A241F] text-white font-bold'
                                : 'text-[#5B5045] hover:bg-white/70'
                            }`}
                          >
                            {m.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {isKitchenUnit && (
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="flex items-center gap-1">
                        <span className="text-[11px] font-semibold text-[#5B5045]">
                          水槽
                        </span>
                        <div className="inline-flex p-0.5 rounded-lg bg-[#EFEAE0] border border-[#DFD6C7]">
                          {(
                            [
                              { id: 'left', label: '左' },
                              { id: 'center', label: '中' },
                              { id: 'right', label: '右' },
                              { id: 'none', label: '無' },
                            ] as const
                          ).map((sp) => {
                            const curSink =
                              selectedFurniture.sinkPos ??
                              (selectedFurniture.type === 'kitchen_island'
                                ? 'center'
                                : 'left');
                            return (
                              <button
                                key={sp.id}
                                onClick={() => {
                                  pushHistory();
                                  updateSelectedFurniture({ sinkPos: sp.id });
                                }}
                                className={`px-1.5 py-0.5 rounded-md text-[10px] cursor-pointer transition ${
                                  curSink === sp.id
                                    ? 'bg-[#2A241F] text-white font-bold'
                                    : 'text-[#5B5045]'
                                }`}
                              >
                                {sp.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center gap-1">
                        <span className="text-[11px] font-semibold text-[#5B5045]">
                          瓦斯/IH爐
                        </span>
                        <div className="inline-flex p-0.5 rounded-lg bg-[#EFEAE0] border border-[#DFD6C7]">
                          {(
                            [
                              { b: 0, label: '無' },
                              { b: 1, label: '單口' },
                              { b: 2, label: '雙口' },
                              { b: 3, label: '三口' },
                            ] as const
                          ).map((st) => {
                            const curB =
                              selectedFurniture.stoveBurners ??
                              (selectedFurniture.type === 'kitchen_island'
                                ? 0
                                : 2);
                            return (
                              <button
                                key={st.b}
                                onClick={() => {
                                  pushHistory();
                                  updateSelectedFurniture({ stoveBurners: st.b });
                                }}
                                className={`px-1.5 py-0.5 rounded-md text-[10px] cursor-pointer transition ${
                                  curB === st.b
                                    ? 'bg-[#2A241F] text-white font-bold'
                                    : 'text-[#5B5045]'
                                }`}
                              >
                                {st.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {isDiningTable && diningLimits && (() => {
                    const currentChairs = Math.min(
                      diningLimits.maxCount,
                      selectedFurniture.chairCount ?? diningLimits.autoCount
                    );
                    const atMax = currentChairs >= diningLimits.maxCount;
                    return (
                      <div className="flex items-center gap-1.5">
                        <span className="text-[11px] font-semibold text-[#5B5045]">
                          座椅
                        </span>
                        <button
                          onClick={() => {
                            pushHistory();
                            updateSelectedFurniture({
                              chairCount: Math.max(0, currentChairs - 1),
                            });
                          }}
                          disabled={currentChairs <= 0}
                          className="w-6 h-6 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DAC6] font-bold disabled:opacity-35 cursor-pointer"
                        >
                          −
                        </button>
                        <span className="font-mono font-bold text-[#2A241F] min-w-[34px] text-center">
                          {currentChairs} 張
                        </span>
                        <button
                          onClick={() => {
                            if (atMax) return;
                            pushHistory();
                            updateSelectedFurniture({
                              chairCount: Math.min(
                                diningLimits.maxCount,
                                currentChairs + 1
                              ),
                            });
                          }}
                          disabled={atMax}
                          title={
                            atMax
                              ? `已達此桌尺寸不重疊上限 (${diningLimits.maxCount} 張)`
                              : '增加 1 張座椅'
                          }
                          className="w-6 h-6 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DAC6] font-bold disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                        >
                          ＋
                        </button>
                        <span className="text-[10px] text-[#8C7D6E]">
                          {atMax
                            ? `已達上限 ${diningLimits.maxCount}`
                            : `上限 ${diningLimits.maxCount}`}
                        </span>
                        {selectedFurniture.chairCount !== undefined && (
                          <button
                            onClick={() =>
                              updateSelectedFurniture({ chairCount: undefined })
                            }
                            className="px-1.5 py-0.5 rounded-md bg-[#EFEAE0] hover:bg-[#E4DCCF] text-[10px] font-semibold text-[#5B452C] cursor-pointer"
                            title="恢復依桌子大小自動計算"
                          >
                            自動
                          </button>
                        )}
                        <div className="h-3.5 w-px bg-[#DFD6C7] mx-0.5" />
                        <span className="text-[11px] font-semibold text-[#5B5045]">
                          椅面
                        </span>
                        <div className="inline-flex p-0.5 rounded-lg bg-[#EFEAE0] border border-[#DFD6C7]">
                          {(
                            [
                              { id: 'fabric', label: '布面' },
                              { id: 'leather', label: '真皮' },
                              { id: 'wood', label: '實木' },
                            ] as const
                          ).map((cm) => {
                            const active =
                              (selectedFurniture.chairMaterial || 'fabric') ===
                              cm.id;
                            return (
                              <button
                                key={cm.id}
                                onClick={() => {
                                  pushHistory();
                                  updateSelectedFurniture({
                                    chairMaterial: cm.id,
                                  });
                                }}
                                className={`px-1.5 py-0.5 rounded-md text-[10px] cursor-pointer transition ${
                                  active
                                    ? 'bg-[#2A241F] text-white font-bold'
                                    : 'text-[#5B5045]'
                                }`}
                              >
                                {cm.label}
                              </button>
                            );
                          })}
                        </div>

                        {/* Chair Single/Dual Tone + Seat & Back Color Pickers */}
                        <div className="inline-flex p-0.5 rounded-lg bg-[#EFEAE0] border border-[#DFD6C7]">
                          {(
                            [
                              { id: 'dual', label: '雙色' },
                              { id: 'single', label: '單色' },
                            ] as const
                          ).map((modeOpt) => {
                            const active =
                              (selectedFurniture.chairColorMode || 'dual') ===
                              modeOpt.id;
                            return (
                              <button
                                key={modeOpt.id}
                                onClick={() =>
                                  updateSelectedFurniture({
                                    chairColorMode: modeOpt.id,
                                  })
                                }
                                className={`px-1.5 py-0.5 rounded-md text-[10px] cursor-pointer transition ${
                                  active
                                    ? 'bg-[#2A241F] text-white font-bold'
                                    : 'text-[#5B5045]'
                                }`}
                              >
                                {modeOpt.label}
                              </button>
                            );
                          })}
                        </div>

                        <div className="flex items-center gap-1" title="椅墊顏色">
                          <span className="text-[10px] text-[#7A6D5F]">墊</span>
                          {FABRIC_SWATCHES.map((sw) => (
                            <button
                              key={`dseat-${sw.name}`}
                              title={`椅墊：${sw.name}`}
                              onClick={() =>
                                updateSelectedFurniture({
                                  chairSeatColor: sw.color,
                                })
                              }
                              style={{ backgroundColor: sw.color }}
                              className={`w-3.5 h-3.5 rounded-full border cursor-pointer ${
                                selectedFurniture.chairSeatColor === sw.color
                                  ? 'ring-2 ring-[#2A241F] border-white'
                                  : 'border-[#A69A8C]'
                              }`}
                            />
                          ))}
                        </div>

                        {(selectedFurniture.chairColorMode || 'dual') ===
                          'dual' && (
                          <div className="flex items-center gap-1" title="椅背顏色">
                            <span className="text-[10px] text-[#7A6D5F]">背</span>
                            {CHAIR_BACK_SWATCHES.map((sw) => (
                              <button
                                key={`dback-${sw.name}`}
                                title={`椅背：${sw.name}`}
                                onClick={() =>
                                  updateSelectedFurniture({
                                    chairBackColor: sw.hex,
                                  })
                                }
                                style={{ backgroundColor: sw.hex }}
                                className={`w-3.5 h-3.5 rounded-full border cursor-pointer ${
                                  selectedFurniture.chairBackColor === sw.hex
                                    ? 'ring-2 ring-[#2A241F] border-white'
                                    : 'border-[#A69A8C]'
                                }`}
                              />
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })()}

                  {/* Standalone Single Chair: Dual-Tone / Single-Tone & Backrest Color */}
                  {isSingleChair && (
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="inline-flex p-0.5 rounded-lg bg-[#EFEAE0] border border-[#DFD6C7]">
                        {(
                          [
                            { id: 'dual', label: '椅背椅墊雙色' },
                            { id: 'single', label: '單色一體' },
                          ] as const
                        ).map((modeOpt) => {
                          const active =
                            (selectedFurniture.chairColorMode || 'dual') ===
                            modeOpt.id;
                          return (
                            <button
                              key={modeOpt.id}
                              onClick={() =>
                                updateSelectedFurniture({
                                  chairColorMode: modeOpt.id,
                                })
                              }
                              className={`px-2 py-0.5 rounded-md text-[10px] cursor-pointer transition ${
                                active
                                  ? 'bg-[#2A241F] text-white font-bold'
                                  : 'text-[#5B5045]'
                              }`}
                            >
                              {modeOpt.label}
                            </button>
                          );
                        })}
                      </div>

                      {(selectedFurniture.chairColorMode || 'dual') === 'dual' && (
                        <div className="flex items-center gap-1">
                          <span className="text-[10px] font-semibold text-[#5B5045]">
                            椅背色
                          </span>
                          {CHAIR_BACK_SWATCHES.map((sw) => (
                            <button
                              key={`sback-${sw.name}`}
                              title={`椅背：${sw.name}`}
                              onClick={() =>
                                updateSelectedFurniture({
                                  chairBackColor: sw.hex,
                                })
                              }
                              style={{ backgroundColor: sw.hex }}
                              className={`w-4 h-4 rounded-full border cursor-pointer ${
                                selectedFurniture.chairBackColor === sw.hex
                                  ? 'ring-2 ring-[#2A241F] border-white'
                                  : 'border-[#A69A8C]'
                              }`}
                            />
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <label className="flex items-center gap-1 text-[#5B5045]">
                  寬
                  <FreeNumberInput
                    value={selectedFurniture.width}
                    min={10}
                    max={999}
                    onCommit={(val) =>
                      updateSelectedFurniture({ width: Math.max(10, val) })
                    }
                    className="w-14 px-1.5 py-0.5 rounded-lg border border-[#D8CEBE] font-mono text-center bg-[#FAF8F4] outline-none focus:border-[#2A241F]"
                  />
                </label>
                <label className="flex items-center gap-1 text-[#5B5045]">
                  深
                  <FreeNumberInput
                    value={selectedFurniture.depth}
                    min={10}
                    max={999}
                    onCommit={(val) =>
                      updateSelectedFurniture({ depth: Math.max(10, val) })
                    }
                    className="w-14 px-1.5 py-0.5 rounded-lg border border-[#D8CEBE] font-mono text-center bg-[#FAF8F4] outline-none focus:border-[#2A241F]"
                  />
                </label>

                <label className="flex items-center gap-1 text-[#5B5045]">
                  <span className="font-mono text-[11px] w-7">
                    {Math.round(selectedFurniture.rotation)}°
                  </span>
                  <input
                    type="range"
                    min={0}
                    max={359}
                    value={selectedFurniture.rotation}
                    onChange={(e) =>
                      updateSelectedFurniture({
                        rotation: Number(e.target.value),
                      })
                    }
                    className="w-16 sm:w-20 accent-[#2A241F]"
                  />
                </label>

                <button
                  onClick={() =>
                    updateSelectedFurniture({
                      rotation: (selectedFurniture.rotation + 90) % 360,
                    })
                  }
                  className="p-1.5 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DAC6] cursor-pointer"
                  title="旋轉 90°"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() =>
                    updateSelectedFurniture({ flipX: !selectedFurniture.flipX })
                  }
                  className="p-1.5 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DAC6] cursor-pointer"
                  title="左右鏡射"
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() =>
                    updateSelectedFurniture({ flipY: !selectedFurniture.flipY })
                  }
                  className="p-1.5 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DAC6] cursor-pointer"
                  title="上下鏡射"
                >
                  <FlipVertical2 className="w-3.5 h-3.5" />
                </button>

                {(selectedFurniture.type === 'cabinet' ||
                  selectedFurniture.type === 'wardrobe') && (
                  <div
                    className="flex items-center gap-0.5 bg-[#F3EDE3] p-0.5 rounded-xl border border-[#DED2C0]"
                    title="即時切換為一般收納系統櫃或衣櫥"
                  >
                    {(
                      [
                        { id: 'cabinet', label: '系統櫃', depth: 42, h3d: 36, name: '一字系統櫃' },
                        { id: 'wardrobe', label: '衣櫥', depth: 60, h3d: 64, name: '一字衣櫥' },
                      ] as const
                    ).map((ct) => (
                      <button
                        key={ct.id}
                        onClick={() =>
                          updateSelectedFurniture({
                            type: ct.id,
                            label: ct.name,
                            depth: ct.depth,
                            height3d: ct.h3d,
                          })
                        }
                        className={`px-2 py-0.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                          selectedFurniture.type === ct.id
                            ? 'bg-[#2A241F] text-white shadow-xs'
                            : 'text-[#5B5045] hover:bg-white/80'
                        }`}
                      >
                        {ct.label}
                      </button>
                    ))}
                  </div>
                )}

                {(selectedFurniture.type === 'sofa_i' ||
                  selectedFurniture.type === 'sofa_l') && (() => {
                  const isL = selectedFurniture.type === 'sofa_l';
                  const autoSeats = isL
                    ? selectedFurniture.width >= 310
                      ? 5
                      : selectedFurniture.width >= 270
                        ? 4
                        : 3
                    : selectedFurniture.width >= 290
                      ? 5
                      : selectedFurniture.width >= 235
                        ? 4
                        : selectedFurniture.width >= 190
                          ? 3
                          : 2;
                  const curSeats = selectedFurniture.sofaSeats ?? autoSeats;
                  const defaultChaiseW = Math.round(
                    Math.min(125, Math.max(72, selectedFurniture.width * 0.38))
                  );
                  const curChaiseW = Math.round(
                    selectedFurniture.chaiseWidth ?? defaultChaiseW
                  );
                  return (
                    <div className="flex flex-wrap items-center gap-1.5 px-2 py-0.5 rounded-xl bg-[#F3EDE3] border border-[#DED2C0] text-[11px] text-[#5B452C]">
                      <span className="font-bold">座數</span>
                      <div className="flex items-center gap-0.5">
                        {([2, 3, 4, 5] as const).map((cnt) => (
                          <button
                            key={cnt}
                            onClick={() =>
                              updateSelectedFurniture({ sofaSeats: cnt })
                            }
                            className={`px-1.5 py-0.5 rounded-md font-bold cursor-pointer ${
                              curSeats === cnt
                                ? 'bg-[#2A241F] text-white'
                                : 'bg-white text-[#5B5045] hover:bg-[#FAF7F2]'
                            }`}
                          >
                            {cnt}人
                          </button>
                        ))}
                      </div>
                      {isL && (
                        <label className="flex items-center gap-1 font-semibold ml-1">
                          貴妃寬
                          <FreeNumberInput
                            value={curChaiseW}
                            min={55}
                            max={Math.max(60, Math.round(selectedFurniture.width - 36))}
                            onCommit={(val) =>
                              updateSelectedFurniture({
                                chaiseWidth: Math.max(
                                  55,
                                  Math.min(
                                    Math.round(selectedFurniture.width - 36),
                                    val
                                  )
                                ),
                              })
                            }
                            className="w-11 px-1 py-0.5 rounded-md border border-[#D8CEBE] bg-white font-mono text-center text-[#2A241F]"
                          />
                        </label>
                      )}
                    </div>
                  );
                })()}

                {selectedFurniture.type === 'bath_shower_swing' && (() => {
                  const curDoorW = Math.min(
                    Math.max(45, selectedFurniture.doorWidth ?? 65),
                    Math.max(45, selectedFurniture.width)
                  );
                  const curFixedW = Math.max(0, Math.round(selectedFurniture.width - curDoorW));
                  return (
                    <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-xl bg-[#EBF3F7] border border-[#C6DCE6] text-[11px] text-[#24586E]">
                      <label className="flex items-center gap-1 font-semibold">
                        固定玻璃
                        <FreeNumberInput
                          value={curFixedW}
                          min={0}
                          max={260}
                          onCommit={(val) => {
                            const nextFixed = Math.max(0, Math.min(260, val));
                            updateSelectedFurniture({
                              doorWidth: curDoorW,
                              width: Math.max(45, curDoorW + nextFixed),
                            });
                          }}
                          className="w-11 px-1 py-0.5 rounded-md border border-[#B5D0DD] bg-white font-mono text-center text-[#1F2C33]"
                        />
                      </label>
                      <label className="flex items-center gap-1 font-semibold">
                        門片寬
                        <FreeNumberInput
                          value={Math.round(curDoorW)}
                          min={45}
                          max={95}
                          onCommit={(val) => {
                            const nextDoor = Math.max(45, Math.min(95, val));
                            updateSelectedFurniture({
                              doorWidth: nextDoor,
                              width: Math.max(nextDoor, nextDoor + curFixedW),
                            });
                          }}
                          className="w-11 px-1 py-0.5 rounded-md border border-[#B5D0DD] bg-white font-mono text-center text-[#1F2C33]"
                        />
                      </label>
                    </div>
                  );
                })()}

                <div className="flex items-center gap-1">
                  {activeSwatches.map((sw) => (
                    <button
                      key={sw.name}
                      title={sw.name}
                      onClick={() =>
                        updateSelectedFurniture({
                          color: sw.color,
                          shadeColor: sw.shade,
                        })
                      }
                      style={{ backgroundColor: sw.color }}
                      className={`w-4 h-4 rounded-full border cursor-pointer transition hover:scale-110 ${
                        selectedFurniture.color === sw.color
                          ? 'ring-2 ring-[#2A241F] border-white'
                          : 'border-[#A69A8C]'
                      }`}
                    />
                  ))}
                </div>

                <button
                  onClick={handleCopySelected}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DAC6] text-[11px] font-semibold cursor-pointer"
                  title="複製到剪貼簿 (Ctrl+C)"
                >
                  <Copy className="w-3.5 h-3.5" />
                  複製
                </button>
                {clipboard && (
                  <button
                    onClick={handlePasteClipboard}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EFE5D7] hover:bg-[#E7DAC6] text-[11px] font-bold text-[#5B4126] cursor-pointer"
                    title="貼上相同尺寸物件 (Ctrl+V)"
                  >
                    <Clipboard className="w-3.5 h-3.5" />
                    貼上
                  </button>
                )}
                <button
                  onClick={deleteSelected}
                  className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                  title="刪除"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* BOTTOM-CENTER FLOATING PROPERTY PANEL: INTERACTIVE DOOR TYPE, DIRECTION, WIDTH & POSITION NUDGE */}
          {selectedDoor && viewMode !== 'iso' && (() => {
            const curDoorType = selectedDoor.doorType || 'swing';
            return (
            <div className="absolute bottom-14 left-1/2 -translate-x-1/2 bg-white/96 backdrop-blur-md border border-[#D8CEBE] rounded-2xl shadow-xl px-3.5 py-2 flex flex-wrap items-center justify-center gap-2 text-xs max-w-[95%] z-20">
              <span className="font-bold text-[#246D8A]">門扇設定</span>
              <div
                className="flex items-center gap-0.5 bg-[#EBF3F7] p-0.5 rounded-xl border border-[#C6DCE6]"
                title="即時切換單開門、滑門或雙開門"
              >
                {(
                  [
                    { id: 'swing', label: '單開' },
                    { id: 'sliding', label: '滑門' },
                    { id: 'double_swing', label: '雙開' },
                  ] as const
                ).map((dt) => (
                  <button
                    key={dt.id}
                    onClick={() =>
                      updateSelectedDoor((d) => {
                        const prevType = d.doorType || 'swing';
                        if (prevType === dt.id) return d;
                        const center = (d.jamb1 + d.jamb2) / 2;
                        let nextW = d.w;
                        if (prevType !== 'double_swing' && dt.id === 'double_swing' && d.w <= 105) {
                          nextW = 160;
                        } else if (prevType === 'double_swing' && dt.id !== 'double_swing' && d.w >= 140) {
                          nextW = 90;
                        }
                        const j1 = Math.round(center - nextW / 2);
                        const j2 = j1 + nextW;
                        return {
                          ...d,
                          doorType: dt.id,
                          w: nextW,
                          jamb1: j1,
                          jamb2: j2,
                          hx: d.jambAxis === 'x' ? j1 : d.hx,
                          hy: d.jambAxis === 'y' ? j1 : d.hy,
                        };
                      })
                    }
                    className={`px-2 py-0.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      curDoorType === dt.id
                        ? 'bg-[#246D8A] text-white shadow-xs'
                        : 'text-[#3F535E] hover:bg-white/80'
                    }`}
                  >
                    {dt.label}
                  </button>
                ))}
              </div>
              {curDoorType === 'swing' && (
                <>
                  <button
                    onClick={() => updateSelectedDoor(flipDoorHinge)}
                    className="flex items-center gap-1 px-2 py-1 rounded-xl bg-[#F3EDE3] hover:bg-[#E7DAC6] font-bold text-[#3F362E] cursor-pointer"
                  >
                    <FlipHorizontal2 className="w-3.5 h-3.5" />
                    左／右開
                  </button>
                  <button
                    onClick={() => updateSelectedDoor(flipDoorSwingInOut)}
                    className="flex items-center gap-1 px-2 py-1 rounded-xl bg-[#F3EDE3] hover:bg-[#E7DAC6] font-bold text-[#3F362E] cursor-pointer"
                  >
                    <FlipVertical2 className="w-3.5 h-3.5" />
                    內／外開
                  </button>
                </>
              )}
              {curDoorType === 'sliding' && (
                <button
                  onClick={() => updateSelectedDoor((d) => ({ ...d, ccw: !d.ccw }))}
                  className="flex items-center gap-1 px-2 py-1 rounded-xl bg-[#F3EDE3] hover:bg-[#E7DAC6] font-bold text-[#3F362E] cursor-pointer"
                  title="切換前後軌道與滑動箭頭方向"
                >
                  <FlipHorizontal2 className="w-3.5 h-3.5" />
                  翻轉滑向
                </button>
              )}
              {curDoorType === 'double_swing' && (
                <button
                  onClick={() => updateSelectedDoor(flipDoorSwingInOut)}
                  className="flex items-center gap-1 px-2 py-1 rounded-xl bg-[#F3EDE3] hover:bg-[#E7DAC6] font-bold text-[#3F362E] cursor-pointer"
                >
                  <FlipVertical2 className="w-3.5 h-3.5" />
                  內／外開
                </button>
              )}
              <button
                onClick={rotateSelectedDoor90}
                className="flex items-center gap-1 px-2 py-1 rounded-xl bg-[#F3EDE3] hover:bg-[#E7DAC6] font-bold text-[#3F362E] cursor-pointer"
                title="切換橫牆／直牆方向"
              >
                <RotateCw className="w-3.5 h-3.5" />
                橫／直
              </button>
              <label className="flex items-center gap-1 text-[#5B5045]">
                門寬
                <FreeNumberInput
                  value={selectedDoor.w}
                  min={50}
                  max={360}
                  onCommit={(val) =>
                    updateSelectedDoor((d) => {
                      const nextW = Math.max(50, Math.min(360, val));
                      return {
                        ...d,
                        w: nextW,
                        jamb2: d.jamb1 + nextW,
                      };
                    })
                  }
                  className="w-12 px-1.5 py-0.5 rounded-lg border border-[#D8CEBE] font-mono text-center bg-[#FAF8F4]"
                />
              </label>
              <div
                className="flex items-center gap-0.5 bg-[#EFEAE0] p-0.5 rounded-xl border border-[#DFD6C7]"
                title="每次精準微調 1 cm（也可直接拖曳門扇移動）"
              >
                {(
                  [
                    { dx: -1, dy: 0, label: '←' },
                    { dx: 0, dy: -1, label: '↑' },
                    { dx: 0, dy: 1, label: '↓' },
                    { dx: 1, dy: 0, label: '→' },
                  ] as const
                ).map((n) => (
                  <button
                    key={n.label}
                    onClick={() =>
                      updateSelectedDoor((d) => ({
                        ...d,
                        hx: d.hx + n.dx,
                        hy: d.hy + n.dy,
                        jamb1: d.jamb1 + (d.jambAxis === 'x' ? n.dx : n.dy),
                        jamb2: d.jamb2 + (d.jambAxis === 'x' ? n.dx : n.dy),
                        jambPos: d.jambPos + (d.jambAxis === 'x' ? n.dy : n.dx),
                      }))
                    }
                    className="w-6 h-6 rounded-lg bg-white hover:bg-[#FAF7F2] font-bold cursor-pointer"
                  >
                    {n.label}
                  </button>
                ))}
              </div>
              <button
                onClick={handleCopySelected}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DAC6] text-[#3F362E] font-bold cursor-pointer"
                title="複製此門扇 (Ctrl+C)"
              >
                <Copy className="w-3.5 h-3.5" />
                複製
              </button>
              {clipboard && (
                <button
                  onClick={handlePasteClipboard}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EBF3F7] hover:bg-[#D7E8F0] text-[#246D8A] font-bold cursor-pointer"
                  title="貼上已複製物件 (Ctrl+V)"
                >
                  <Clipboard className="w-3.5 h-3.5" />
                  貼上
                </button>
              )}
              <button
                onClick={deleteSelected}
                className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                title="刪除此門扇"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
            );
          })()}

          {/* BOTTOM-CENTER FLOATING PROPERTY PANEL: SELECTED FLOOR PATCH (Polygon Nodes + Lock + Delete!) */}
          {selectedPatch && viewMode !== 'iso' && (() => {
            const pts = getPatchPoints(selectedPatch);
            return (
              <div className="absolute bottom-14 left-1/2 -translate-x-1/2 bg-white/96 backdrop-blur-md border border-[#D8CEBE] rounded-2xl shadow-xl px-3.5 py-2 flex flex-wrap items-center justify-center gap-2 text-xs max-w-[95%] z-20">
                <span className="font-bold text-[#7A5329]">
                  地坪範圍 ({pts.length} 節點)
                </span>
                <span className="text-[10px] text-[#7D6E5E] hidden sm:inline">
                  (拖曳白點調範圍・點綠＋加節點)
                </span>
                <div className="inline-flex p-0.5 rounded-lg bg-[#EFEAE0] border border-[#DFD6C7]" title="設定此地坪是否跟隨全局材質連動">
                  {(
                    [
                      { id: 'floor', label: '🏠 主地坪' },
                      { id: 'tile', label: '🚿 廚衛' },
                      { id: 'independent', label: '✨ 獨立' },
                    ] as const
                  ).map((r) => {
                    const curRole = selectedPatch.zoneKind || 'floor';
                    return (
                      <button
                        key={r.id}
                        onClick={() => updateSelectedPatch({ zoneKind: r.id })}
                        className={`px-1.5 py-0.5 rounded-md text-[10px] cursor-pointer transition ${
                          curRole === r.id
                            ? 'bg-[#2A241F] text-white font-bold'
                            : 'text-[#5B5045] hover:bg-white/70'
                        }`}
                      >
                        {r.label}
                      </button>
                    );
                  })}
                </div>
                <select
                  value={selectedPatch.material}
                  onChange={(e) =>
                    updateSelectedPatch({
                      material: e.target.value as SurfaceMaterial,
                    })
                  }
                  className="px-2 py-1 rounded-lg border border-[#D8CEBE] bg-[#FAF8F4] text-xs font-semibold text-[#2A241F] outline-none cursor-pointer"
                >
                  <optgroup label="木地板 / 磨石子 / 石材">
                    {FLOOR_MATERIALS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="廚衛磁磚">
                    {TILE_MATERIALS.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                  </optgroup>
                </select>
                {pts.length > 3 && (
                  <button
                    onClick={() => {
                      pushHistory();
                      const nextPts = pts.slice(0, -1);
                      updateSelectedPatch({
                        ...computePatchBounds(nextPts),
                        points: nextPts,
                      });
                    }}
                    className="px-2 py-1 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DAC6] text-[11px] font-semibold text-[#5B452C] cursor-pointer"
                    title="移除最後一個多邊形節點"
                  >
                    − 刪末節點
                  </button>
                )}
                <button
                  onClick={handleCopySelected}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DAC6] text-[#3F362E] font-bold cursor-pointer"
                  title="複製此地坪圖塊 (Ctrl+C)"
                >
                  <Copy className="w-3.5 h-3.5" />
                  複製
                </button>
                {clipboard && (
                  <button
                    onClick={handlePasteClipboard}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EBF3F7] hover:bg-[#D7E8F0] text-[#246D8A] font-bold cursor-pointer"
                    title="貼上已複製物件 (Ctrl+V)"
                  >
                    <Clipboard className="w-3.5 h-3.5" />
                    貼上
                  </button>
                )}
                <button
                  onClick={() => {
                    updateSelectedPatch({ locked: true });
                    setSelectedId(null);
                    showToast('已鎖定此地坪圖塊！編輯家具不再誤點（可於左側「已建地坪圖塊」隨時解鎖）');
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2A241F] text-white text-[11px] font-bold hover:opacity-90 cursor-pointer"
                  title="鎖定後點擊穿透，避免移動家具時誤點地坪"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-300" />
                  鎖定地坪
                </button>
                <button
                  onClick={deleteSelected}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 font-bold cursor-pointer"
                  title="刪除此地坪圖塊"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  刪除
                </button>
              </div>
            );
          })()}

          {/* BOTTOM-CENTER FLOATING PROPERTY PANEL: SELECTED CUSTOM WALL (Move / Resize / Nudge!) / WINDOW */}
          {selectedWall && viewMode !== 'iso' && (() => {
            const horiz = selectedWall.w >= selectedWall.h;
            const lenCm = Math.round(horiz ? selectedWall.w : selectedWall.h);
            const thickCm = Math.round(horiz ? selectedWall.h : selectedWall.w);
            return (
              <div className="absolute bottom-14 left-1/2 -translate-x-1/2 bg-white/96 backdrop-blur-md border border-[#D8CEBE] rounded-2xl shadow-xl px-3.5 py-2 flex flex-wrap items-center justify-center gap-2 text-xs max-w-[95%] z-20">
                <span className="font-bold text-[#2A241F]">建築實牆微調</span>
                <label className="flex items-center gap-1 text-[#5B5045]">
                  長
                  <FreeNumberInput
                    value={lenCm}
                    min={15}
                    max={2500}
                    onCommit={(val) =>
                      updateSelectedWall(horiz ? { w: Math.max(15, val) } : { h: Math.max(15, val) })
                    }
                    className="w-14 px-1.5 py-0.5 rounded-lg border border-[#D8CEBE] font-mono text-center bg-[#FAF8F4]"
                  />
                </label>
                <label className="flex items-center gap-1 text-[#5B5045]">
                  厚
                  <FreeNumberInput
                    value={thickCm}
                    min={5}
                    max={60}
                    onCommit={(val) =>
                      updateSelectedWall(horiz ? { h: Math.max(5, val) } : { w: Math.max(5, val) })
                    }
                    className="w-12 px-1.5 py-0.5 rounded-lg border border-[#D8CEBE] font-mono text-center bg-[#FAF8F4]"
                  />
                </label>
                <div className="flex items-center gap-0.5 bg-[#EFEAE0] p-0.5 rounded-xl border border-[#DFD6C7]" title="每次精準微調 1 cm（也可直接拖曳牆身或兩端圓點）">
                  <button
                    onClick={() => updateSelectedWall({ x: selectedWall.x - 1 })}
                    className="w-6 h-6 rounded-lg bg-white hover:bg-[#FAF7F2] font-bold cursor-pointer"
                  >
                    ←
                  </button>
                  <button
                    onClick={() => updateSelectedWall({ y: selectedWall.y - 1 })}
                    className="w-6 h-6 rounded-lg bg-white hover:bg-[#FAF7F2] font-bold cursor-pointer"
                  >
                    ↑
                  </button>
                  <button
                    onClick={() => updateSelectedWall({ y: selectedWall.y + 1 })}
                    className="w-6 h-6 rounded-lg bg-white hover:bg-[#FAF7F2] font-bold cursor-pointer"
                  >
                    ↓
                  </button>
                  <button
                    onClick={() => updateSelectedWall({ x: selectedWall.x + 1 })}
                    className="w-6 h-6 rounded-lg bg-white hover:bg-[#FAF7F2] font-bold cursor-pointer"
                  >
                    →
                  </button>
                </div>
                <button
                  onClick={handleCopySelected}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DAC6] text-[#3F362E] font-bold cursor-pointer"
                  title="複製此牆線 (Ctrl+C)"
                >
                  <Copy className="w-3.5 h-3.5" />
                  複製
                </button>
                {clipboard && (
                  <button
                    onClick={handlePasteClipboard}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EBF3F7] hover:bg-[#D7E8F0] text-[#246D8A] font-bold cursor-pointer"
                    title="貼上已複製物件 (Ctrl+V)"
                  >
                    <Clipboard className="w-3.5 h-3.5" />
                    貼上
                  </button>
                )}
                <button
                  onClick={() => {
                    updateSelectedWall({ locked: true });
                    setSelectedId(null);
                    showToast('已鎖定此牆線！編輯家具不再誤點（可於左側「自建牆線」一鍵解鎖）');
                  }}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#2A241F] text-white text-[11px] font-bold hover:opacity-90 cursor-pointer"
                  title="鎖定後點擊穿透，避免移動家具時誤點牆線"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-300" />
                  鎖定牆線
                </button>
                <button
                  onClick={deleteSelected}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 font-bold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  刪除
                </button>
              </div>
            );
          })()}

          {selectedWindow && viewMode !== 'iso' && (() => {
            const curWinType = selectedWindow.windowType || 'sliding';
            const winLen = Math.round(
              selectedWindow.horiz
                ? Math.abs(selectedWindow.x2 - selectedWindow.x1)
                : Math.abs(selectedWindow.y2 - selectedWindow.y1)
            );
            return (
              <div className="absolute bottom-14 left-1/2 -translate-x-1/2 bg-white/96 backdrop-blur-md border border-[#D8CEBE] rounded-2xl shadow-xl px-3.5 py-2 flex flex-wrap items-center justify-center gap-2 text-xs max-w-[95%] z-20">
                <span className="font-bold text-[#4B6B7A]">窗戶微調</span>
                <div
                  className="flex items-center gap-0.5 bg-[#EDF3F6] p-0.5 rounded-xl border border-[#CADAE2]"
                  title="即時切換一般橫拉窗、單片固定玻璃或外推窗"
                >
                  {(
                    [
                      { id: 'sliding', label: '一般窗' },
                      { id: 'fixed', label: '單片玻璃' },
                      { id: 'awning', label: '外推窗' },
                    ] as const
                  ).map((wt) => (
                    <button
                      key={wt.id}
                      onClick={() =>
                        updateSelectedWindow((win) => ({
                          ...win,
                          windowType: wt.id,
                        }))
                      }
                      className={`px-2 py-0.5 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                        curWinType === wt.id
                          ? 'bg-[#4B6B7A] text-white shadow-xs'
                          : 'text-[#3F535E] hover:bg-white/80'
                      }`}
                    >
                      {wt.label}
                    </button>
                  ))}
                </div>
                {curWinType === 'awning' && (
                  <>
                    <button
                      onClick={() =>
                        updateSelectedWindow((win) => ({
                          ...win,
                          flipHinge: !win.flipHinge,
                        }))
                      }
                      className="flex items-center gap-1 px-2 py-1 rounded-xl bg-[#F3EDE3] hover:bg-[#E7DAC6] font-bold text-[#3F362E] cursor-pointer"
                      title="切換外推窗左／右鉸鏈側"
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5" />
                      左／右開
                    </button>
                    <button
                      onClick={() =>
                        updateSelectedWindow((win) => ({ ...win, flip: !win.flip }))
                      }
                      className="flex items-center gap-1 px-2 py-1 rounded-xl bg-[#F3EDE3] hover:bg-[#E7DAC6] font-bold text-[#3F362E] cursor-pointer"
                      title="切換外推窗內／外開方向"
                    >
                      <FlipVertical2 className="w-3.5 h-3.5" />
                      內／外開
                    </button>
                  </>
                )}
                <label className="flex items-center gap-1 text-[#5B5045]">
                  寬
                  <FreeNumberInput
                    value={winLen}
                    min={20}
                    max={1000}
                    onCommit={(val) =>
                      updateSelectedWindow((win) =>
                        win.horiz
                          ? { ...win, x2: win.x1 + Math.max(20, val) }
                          : { ...win, y2: win.y1 + Math.max(20, val) }
                      )
                    }
                    className="w-14 px-1.5 py-0.5 rounded-lg border border-[#D8CEBE] font-mono text-center bg-[#FAF8F4]"
                  />
                </label>
                <label className="flex items-center gap-1 text-[#5B5045]">
                  厚
                  <FreeNumberInput
                    value={Math.round(selectedWindow.t)}
                    min={6}
                    max={40}
                    onCommit={(val) =>
                      updateSelectedWindow((win) => ({ ...win, t: Math.max(6, val) }))
                    }
                    className="w-12 px-1.5 py-0.5 rounded-lg border border-[#D8CEBE] font-mono text-center bg-[#FAF8F4]"
                  />
                </label>
                <div
                  className="flex items-center gap-0.5 bg-[#EFEAE0] p-0.5 rounded-xl border border-[#DFD6C7]"
                  title="每次精準微調 1 cm（也可直接拖曳窗身或兩端圓點）"
                >
                  {(
                    [
                      { dx: -1, dy: 0, label: '←' },
                      { dx: 0, dy: -1, label: '↑' },
                      { dx: 0, dy: 1, label: '↓' },
                      { dx: 1, dy: 0, label: '→' },
                    ] as const
                  ).map((n) => (
                    <button
                      key={n.label}
                      onClick={() =>
                        updateSelectedWindow((win) => ({
                          ...win,
                          x1: win.x1 + n.dx,
                          y1: win.y1 + n.dy,
                          x2: win.x2 + n.dx,
                          y2: win.y2 + n.dy,
                        }))
                      }
                      className="w-6 h-6 rounded-lg bg-white hover:bg-[#FAF7F2] font-bold cursor-pointer"
                    >
                      {n.label}
                    </button>
                  ))}
                </div>
                <button
                  onClick={handleCopySelected}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DAC6] text-[#3F362E] font-bold cursor-pointer"
                  title="複製此窗戶 (Ctrl+C)"
                >
                  <Copy className="w-3.5 h-3.5" />
                  複製
                </button>
                {clipboard && (
                  <button
                    onClick={handlePasteClipboard}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EBF3F7] hover:bg-[#D7E8F0] text-[#246D8A] font-bold cursor-pointer"
                    title="貼上已複製物件 (Ctrl+V)"
                  >
                    <Clipboard className="w-3.5 h-3.5" />
                    貼上
                  </button>
                )}
                <button
                  onClick={deleteSelected}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 font-bold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  刪除
                </button>
              </div>
            );
          })()}

          {/* BOTTOM-CENTER FLOATING PROPERTY PANEL: EDITABLE DIMENSION LINE */}
          {selectedDim && viewMode !== 'iso' && (
            <div className="absolute bottom-14 left-1/2 -translate-x-1/2 bg-white/96 backdrop-blur-md border border-[#D8CEBE] rounded-2xl shadow-xl px-4 py-2.5 flex flex-wrap items-center gap-2.5 text-xs max-w-[94%] z-20">
              <span className="font-bold text-[#246D8A]">尺寸標註編輯</span>
              <span className="text-[10px] text-[#7D6E5E] hidden sm:inline">
                (拖曳兩端圓點可重鎖位置)
              </span>
              <label className="flex items-center gap-1.5 text-[#5B5045]">
                顯示數值
                <input
                  type="text"
                  value={
                    selectedDim.customLabel ??
                    `${Math.round(
                      Math.hypot(
                        selectedDim.x2 - selectedDim.x1,
                        selectedDim.y2 - selectedDim.y1
                      )
                    )} cm`
                  }
                  onChange={(e) =>
                    updateSelectedDim({ customLabel: e.target.value })
                  }
                  className="w-28 px-2 py-1 rounded-lg border border-[#D8CEBE] font-mono bg-[#FAF8F4] text-[#2A241F] outline-none"
                />
              </label>
              <label className="flex items-center gap-1.5 text-[#5B5045]">
                偏移
                <input
                  type="range"
                  min={-60}
                  max={60}
                  value={selectedDim.offset}
                  onChange={(e) =>
                    updateSelectedDim({ offset: Number(e.target.value) })
                  }
                  className="w-20 accent-[#246D8A]"
                />
              </label>
              <button
                onClick={handleCopySelected}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DAC6] text-[#3F362E] font-bold cursor-pointer"
                title="複製此尺寸線 (Ctrl+C)"
              >
                <Copy className="w-3.5 h-3.5" />
                複製
              </button>
              {clipboard && (
                <button
                  onClick={handlePasteClipboard}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EBF3F7] hover:bg-[#D7E8F0] text-[#246D8A] font-bold cursor-pointer"
                  title="貼上已複製物件 (Ctrl+V)"
                >
                  <Clipboard className="w-3.5 h-3.5" />
                  貼上
                </button>
              )}
              <button
                onClick={deleteSelected}
                className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                title="刪除此尺寸線"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* BOTTOM-CENTER FLOATING PROPERTY PANEL: TEXT ANNOTATION */}
          {selectedText && viewMode !== 'iso' && (
            <div className="absolute bottom-14 left-1/2 -translate-x-1/2 bg-white/96 backdrop-blur-md border border-[#D8CEBE] rounded-2xl shadow-xl px-3.5 py-2.5 flex flex-col gap-2 w-[94%] sm:w-auto max-w-[95%] z-20">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-[#7A5329] shrink-0">文字標註</span>
                <input
                  type="text"
                  value={selectedText.text}
                  onChange={(e) => updateSelectedText({ text: e.target.value })}
                  placeholder="輸入空間名稱或備註..."
                  className="flex-1 min-w-[140px] px-2.5 py-1 rounded-lg border border-[#D8CEBE] bg-[#FAF8F4] text-xs text-[#2A241F] outline-none"
                />
                <select
                  value={selectedText.fontFamily}
                  onChange={(e) =>
                    updateSelectedText({
                      fontFamily: e.target.value as TextFontFamily,
                    })
                  }
                  className="px-2 py-1 rounded-lg border border-[#D8CEBE] bg-white text-xs font-semibold text-[#3F362E] outline-none cursor-pointer"
                >
                  {FONT_OPTIONS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <div className="inline-flex p-0.5 rounded-lg bg-[#EFEAE0] border border-[#DFD6C7]">
                  {(
                    [
                      { w: 300, label: '細體 (預設)' },
                      { w: 500, label: '加粗一級' },
                      { w: 700, label: '粗體' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.w}
                      onClick={() => updateSelectedText({ fontWeight: opt.w })}
                      className={`px-2 py-0.5 rounded-md text-[11px] cursor-pointer transition ${
                        selectedText.fontWeight === opt.w
                          ? 'bg-[#2A241F] text-white font-semibold'
                          : 'text-[#5B5045]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>

                <label className="flex items-center gap-1 text-[#5B5045]">
                  字級
                  <FreeNumberInput
                    value={selectedText.fontSize}
                    min={8}
                    max={64}
                    onCommit={(val) =>
                      updateSelectedText({ fontSize: Math.max(8, val) })
                    }
                    className="w-12 px-1 py-0.5 rounded-lg border border-[#D8CEBE] font-mono text-center bg-[#FAF8F4]"
                  />
                </label>

                <div className="flex items-center gap-1">
                  {TEXT_COLORS.map((tc) => (
                    <button
                      key={tc.hex}
                      title={tc.name}
                      onClick={() => updateSelectedText({ color: tc.hex })}
                      style={{ backgroundColor: tc.hex }}
                      className={`w-4 h-4 rounded-full border cursor-pointer ${
                        selectedText.color === tc.hex
                          ? 'ring-2 ring-[#2A241F] border-white'
                          : 'border-[#A69A8C]'
                      }`}
                    />
                  ))}
                </div>

                <button
                  onClick={handleCopySelected}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DAC6] text-[11px] font-semibold cursor-pointer"
                  title="複製文字 (Ctrl+C)"
                >
                  <Copy className="w-3.5 h-3.5" />
                  複製
                </button>
                {clipboard && (
                  <button
                    onClick={handlePasteClipboard}
                    className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EFE5D7] hover:bg-[#E7DAC6] text-[11px] font-bold text-[#5B4126] cursor-pointer"
                    title="貼上物件 (Ctrl+V)"
                  >
                    <Clipboard className="w-3.5 h-3.5" />
                    貼上
                  </button>
                )}
                <button
                  onClick={deleteSelected}
                  className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                  title="刪除文字"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* BOTTOM-CENTER FLOATING PROPERTY PANEL: CURVED / L-SHAPE WALL CABINET */}
          {selectedCurved && viewMode !== 'iso' && (
            <div className="absolute bottom-14 left-1/2 -translate-x-1/2 bg-white/96 backdrop-blur-md border border-[#D8CEBE] rounded-2xl shadow-xl px-4 py-2.5 flex flex-wrap items-center gap-3 text-xs max-w-[94%] z-20">
              <span className="font-bold text-[#7A5329]">
                {selectedCurved.label}
              </span>
              <label className="flex items-center gap-1.5">
                深度 (cm)
                <FreeNumberInput
                  value={selectedCurved.depth}
                  min={10}
                  max={120}
                  onCommit={(val) =>
                    updateSelectedCurved({ depth: Math.max(10, val) })
                  }
                  className="w-14 px-1.5 py-0.5 rounded-lg border border-[#D8CEBE] font-mono text-center bg-[#FAF8F4]"
                />
              </label>
              <label className="flex items-center gap-1.5">
                轉角弧度 (0=直角)
                <FreeNumberInput
                  value={selectedCurved.cornerRadius}
                  min={0}
                  max={90}
                  onCommit={(val) =>
                    updateSelectedCurved({ cornerRadius: Math.max(0, val) })
                  }
                  className="w-12 px-1 py-0.5 rounded-lg border border-[#D8CEBE] font-mono text-center bg-[#FAF8F4]"
                />
              </label>
              <div className="flex items-center gap-1">
                {WOOD_SWATCHES.map((sw) => (
                  <button
                    key={sw.name}
                    title={sw.name}
                    onClick={() =>
                      updateSelectedCurved({
                        color: sw.color,
                        shadeColor: sw.shade,
                      })
                    }
                    style={{ backgroundColor: sw.color }}
                    className="w-4 h-4 rounded-full border border-[#A69A8C] cursor-pointer"
                  />
                ))}
              </div>
              <button
                onClick={handleCopySelected}
                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DAC6] text-[11px] font-semibold cursor-pointer"
                title="複製櫃體 (Ctrl+C)"
              >
                <Copy className="w-3.5 h-3.5" />
                複製
              </button>
              {clipboard && (
                <button
                  onClick={handlePasteClipboard}
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-[#EFE5D7] hover:bg-[#E7DAC6] text-[11px] font-bold text-[#5B4126] cursor-pointer"
                  title="貼上物件 (Ctrl+V)"
                >
                  <Clipboard className="w-3.5 h-3.5" />
                  貼上
                </button>
              )}
              <button
                onClick={deleteSelected}
                className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
                title="刪除"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* FIXED BOTTOM-LEFT HUD: Dynamic Scale Bar */}
          <div className="pointer-events-none absolute bottom-2.5 left-2.5 sm:bottom-3 sm:left-3 flex items-center gap-2.5 px-2.5 py-1.5 sm:px-3 sm:py-2 rounded-xl bg-white/90 backdrop-blur-md border border-[#DFD6C7] shadow-sm">
            <div>
              <div className="flex justify-between text-[9px] sm:text-[10px] font-mono font-bold text-[#4A4036] mb-0.5">
                <span>0</span>
                <span>100</span>
                <span>200cm</span>
              </div>
              <div
                className="h-1.5 sm:h-2 flex border border-[#2A241F] rounded-[2px] overflow-hidden"
                style={{ width: `${scaleBarPx}px` }}
              >
                <div className="w-1/4 h-full bg-[#2A241F]" />
                <div className="w-1/4 h-full bg-[#FAF7F2]" />
                <div className="w-1/4 h-full bg-[#2A241F]" />
                <div className="w-1/4 h-full bg-[#FAF7F2]" />
              </div>
            </div>
            <div className="text-[10px] text-[#7A6D5F] border-l border-[#E4DBCC] pl-2.5 leading-tight hidden md:block">
              專案：{projectName}
              <br />
              {showClearance
                ? warnings.length > 0
                  ? `⚠ ${warnings.length} 處過窄走道`
                  : '✓ 動線淨寬充足'
                : '點門扇改開向・點尺寸改字'}
            </div>
          </div>

          {/* FIXED BOTTOM-RIGHT HUD: Zoom & Reset Controls */}
          <div className="absolute bottom-2.5 right-2.5 sm:bottom-3 sm:right-3 flex items-center gap-0.5 sm:gap-1 bg-white/94 backdrop-blur-md p-1 sm:p-1.5 rounded-xl border border-[#DFD6C7] shadow-sm text-xs font-bold text-[#3F362E]">
            <button
              onClick={() => setZoom((z) => Math.max(0.45, z / 1.18))}
              className="w-7 h-7 rounded-lg hover:bg-[#EFEAE0] cursor-pointer"
              title="縮小"
            >
              −
            </button>
            <span className="px-1 min-w-[38px] sm:min-w-[44px] text-center text-[10px] sm:text-[11px] font-mono text-[#5B4F43]">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom((z) => Math.min(3.5, z * 1.18))}
              className="w-7 h-7 rounded-lg hover:bg-[#EFEAE0] cursor-pointer"
              title="放大"
            >
              ＋
            </button>
            <div className="w-px h-4 bg-[#E2DACB] mx-0.5" />
            <button
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
              }}
              className="flex items-center gap-1 px-1.5 sm:px-2 h-7 rounded-lg hover:bg-[#EFEAE0] text-[10px] sm:text-[11px] cursor-pointer"
              title="置中全覽"
            >
              <RotateCcw className="w-3 h-3" />
              <span className="hidden sm:inline">置中</span>
            </button>
          </div>
        </main>

        {/* DESKTOP RIGHT FURNITURE LIBRARY */}
        <aside className="hidden lg:flex w-[248px] shrink-0 bg-[#FAF8F4] border-l border-[#DDD5C7] p-2.5 flex-col overflow-hidden">
          {renderCatalogPanelContent()}
        </aside>

        {/* MOBILE / TABLET SLIDE-UP DRAWER */}
        {mobileDrawer !== 'none' && (
          <div className="lg:hidden fixed inset-0 z-40 bg-black/35 backdrop-blur-[1px] flex flex-col justify-end">
            <div className="flex-1" onClick={() => setMobileDrawer('none')} />
            <div className="bg-[#FAF8F4] border-t border-[#DDD5C7] rounded-t-3xl shadow-2xl max-h-[72dvh] flex flex-col overflow-hidden">
              <div className="px-4 py-3 border-b border-[#E4DBCC] flex items-center justify-between shrink-0">
                <span className="text-sm font-bold text-[#2A241F]">
                  {mobileDrawer === 'tools'
                    ? '繪圖、CAD 量尺與文字工具箱'
                    : mobileDrawer === 'catalog'
                      ? '全系列家具與植栽圖塊庫'
                      : '戶型切換與材質設定'}
                </span>
                <button
                  onClick={() => setMobileDrawer('none')}
                  className="w-8 h-8 rounded-xl bg-[#EFEAE0] flex items-center justify-center text-[#4A4036] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="p-3.5 overflow-y-auto studio-scroll flex-1 min-h-0">
                {mobileDrawer === 'tools' && renderToolPanelContent()}
                {mobileDrawer === 'catalog' && renderCatalogPanelContent()}
                {mobileDrawer === 'settings' && (
                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block font-bold text-[#6E5B47] mb-1">
                        切換建案戶型
                      </label>
                      <select
                        value={unitId}
                        onChange={(e) => {
                          switchUnit(e.target.value);
                          setMobileDrawer('none');
                        }}
                        className="w-full bg-white border border-[#D8CEBE] rounded-xl px-3 py-2 font-bold text-[#2A241F]"
                      >
                        {units.map((u) => (
                          <option key={u.id} value={u.id}>
                            {u.name}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="block font-bold text-[#6E5B47] mb-1">
                          全室主地坪
                        </label>
                        <select
                          value={floorMat}
                          onChange={(e) =>
                            handleGlobalFloorMatChange(e.target.value as FloorMaterial)
                          }
                          className="w-full bg-white border border-[#D8CEBE] rounded-xl px-2 py-2 font-semibold"
                        >
                          {FLOOR_MATERIALS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold text-[#6E5B47] mb-1">
                          主地坪分割
                        </label>
                        <select
                          value={floorGridSize}
                          onChange={(e) => {
                            setFloorGridSize(Number(e.target.value) as TileGridSize);
                            setIsDirty(true);
                          }}
                          className="w-full bg-white border border-[#D8CEBE] rounded-xl px-2 py-2 font-semibold"
                        >
                          {TILE_GRID_SIZES.map((g) => (
                            <option key={g.size} value={g.size}>
                              {g.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold text-[#6E5B47] mb-1">
                          廚衛磁磚
                        </label>
                        <select
                          value={tileMat}
                          onChange={(e) =>
                            handleGlobalTileMatChange(e.target.value as TileMaterial)
                          }
                          className="w-full bg-white border border-[#D8CEBE] rounded-xl px-2 py-2 font-semibold"
                        >
                          {TILE_MATERIALS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block font-bold text-[#6E5B47] mb-1">
                          廚衛磚縫分割
                        </label>
                        <select
                          value={tileGridSize}
                          onChange={(e) => {
                            setTileGridSize(Number(e.target.value) as TileGridSize);
                            setIsDirty(true);
                          }}
                          className="w-full bg-white border border-[#D8CEBE] rounded-xl px-2 py-2 font-semibold"
                        >
                          {TILE_GRID_SIZES.map((g) => (
                            <option key={g.size} value={g.size}>
                              {g.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#E5DDD0]">
                      <button
                        onClick={() => {
                          handleResetSample();
                          setMobileDrawer('none');
                        }}
                        className="py-2 rounded-xl bg-white border border-[#DDD5C7] font-bold text-[#4A4036] cursor-pointer"
                      >
                        ✨ 範例配置
                      </button>
                      <button
                        onClick={() => {
                          setShowBom(true);
                          setMobileDrawer('none');
                        }}
                        className="py-2 rounded-xl bg-white border border-[#DDD5C7] font-bold text-[#4A4036] cursor-pointer"
                      >
                        📐 尺寸清單
                      </button>
                      <button
                        onClick={() => {
                          handleClearAll();
                          setMobileDrawer('none');
                        }}
                        className="py-2 rounded-xl bg-red-50 border border-red-200 font-bold text-red-600 cursor-pointer"
                      >
                        🗑 清空
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MOBILE / TABLET BOTTOM NAVIGATION DOCK */}
      <nav className="lg:hidden h-[58px] shrink-0 bg-[#FAF8F4] border-t border-[#DDD5C7] px-3 grid grid-cols-3 gap-2 items-center z-30">
        <button
          onClick={() =>
            setMobileDrawer((d) => (d === 'tools' ? 'none' : 'tools'))
          }
          className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
            mobileDrawer === 'tools'
              ? 'bg-[#2A241F] text-white'
              : 'bg-[#EFEAE0] text-[#3F362E]'
          }`}
        >
          <Wrench className="w-4 h-4" />
          工具與量尺
        </button>
        <button
          onClick={() =>
            setMobileDrawer((d) => (d === 'catalog' ? 'none' : 'catalog'))
          }
          className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
            mobileDrawer === 'catalog'
              ? 'bg-[#2A241F] text-white'
              : 'bg-[#EFEAE0] text-[#3F362E]'
          }`}
        >
          <Sofa className="w-4 h-4" />
          家具圖塊
        </button>
        <button
          onClick={() =>
            setMobileDrawer((d) => (d === 'settings' ? 'none' : 'settings'))
          }
          className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition ${
            mobileDrawer === 'settings'
              ? 'bg-[#2A241F] text-white'
              : 'bg-[#EFEAE0] text-[#3F362E]'
          }`}
        >
          <SlidersHorizontal className="w-4 h-4" />
          戶型材質
        </button>
      </nav>

      {/* START HUB MODAL (Shown right after Splash Loader, no longer forces sample!) */}
      {!showSplash && showStartHub && (
        <StartHubModal
          draft={savedDraftMeta}
          onRestoreDraft={handleRestoreDraft}
          onNewBlank={handleNewBlankProject}
          onUploadInk={() => {
            setShowStartHub(false);
            inkFileInputRef.current?.click();
          }}
          onOpenProjectFile={() => {
            setShowStartHub(false);
            projectFileInputRef.current?.click();
          }}
          onOpenSample={(id) => {
            const restored = UNIT_PRESETS.map((u) => ({
              ...u,
              walls: u.walls.map((w) => ({ ...w })),
              windows: u.windows.map((win) => ({ ...win })),
            }));
            setUnits(restored);
            switchUnit(id, restored);
            setShowStartHub(false);
            setIsDirty(false);
          }}
          onClose={() => setShowStartHub(false)}
        />
      )}

      {/* PROFESSIONAL EXPORT MODAL (Global Seamless Preview + 2K/4K/6K PNG + Illustrator Layered SVG) */}
      {showExportModal && (
        <ExportModal
          projectName={projectName}
          exportState={buildExportState()}
          onExportPng={handleExportHighResPng}
          onExportSvg={handleExportVectorSvg}
          onSaveProject={handleSaveProjectFile}
          onOpenBom={() => setShowBom(true)}
          onClose={() => setShowExportModal(false)}
        />
      )}

      {/* CAD (.dxf) & VECTOR PDF IMPORT SETTINGS MODAL */}
      {pendingCadImport && (
        <CadImportModal
          pending={pendingCadImport}
          onConfirmDxf={handleConfirmDxf}
          onConfirmPdf={handleConfirmPdf}
          onClose={() => setPendingCadImport(null)}
        />
      )}

      {/* HELP / BASIC TUTORIAL FLOATING MODAL */}
      {showHelpModal && <HelpModal onClose={() => setShowHelpModal(false)} />}

      {/* BOM MODAL */}
      {showBom && (
        <BomModal
          unitName={`${projectName} (${unit.code})`}
          rows={bomData.rows}
          totalCabinetTaiChi={bomData.totalCabinetTaiChi}
          onClose={() => setShowBom(false)}
        />
      )}
    </div>
  );
}
