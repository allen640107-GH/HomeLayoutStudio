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
  Upload,
  Wrench,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BomModal } from './components/BomModal';
import { ExportModal } from './components/ExportModal';
import { FreeNumberInput } from './components/FreeNumberInput';
import { FurnitureThumb } from './components/FurnitureThumb';
import { HelpModal } from './components/HelpModal';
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
  extractTransparentInk,
  generateMagicZoneMask,
  loadImage,
} from './engine/inkProcessor';
import type {
  ArchDoor,
  AtelierProjectFile,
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
    | null
  >(null);
  const pasteCountRef = useRef<number>(0);

  const [fileMenuOpen, setFileMenuOpen] = useState(false);
  const [floorMenuOpen, setFloorMenuOpen] = useState(false);
  const [mobileDrawer, setMobileDrawer] = useState<
    'none' | 'tools' | 'catalog' | 'settings'
  >('none');

  // Camera zoom & pan
  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [scaleBarPx, setScaleBarPx] = useState<number>(110);

  // Drafting states
  const [draftPolyline, setDraftPolyline] = useState<Point[]>([]);
  const [measurePts, setMeasurePts] = useState<Point[]>([]);
  const [calibratePts, setCalibratePts] = useState<Point[]>([]);

  // Custom Uploaded Ink Layer
  const [customInk, setCustomInk] = useState<CustomInkLayer | null>(null);
  const inkImgCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const [toast, setToast] = useState<string | null>(null);
  const [showBom, setShowBom] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const inkFileInputRef = useRef<HTMLInputElement | null>(null);
  const projectFileInputRef = useRef<HTMLInputElement | null>(null);

  const dragRef = useRef<{
    kind: 'pan' | 'furniture' | 'text' | 'dim_end1' | 'dim_end2';
    itemId?: string;
    startScreenX: number;
    startScreenY: number;
    origPanX: number;
    origPanY: number;
    origItemX: number;
    origItemY: number;
    moved: boolean;
  } | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 3000);
  }, []);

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
      },
    ]);
  }, [furniture, curvedCabinets, textAnnotations, dimLines, doors]);

  const handleUndo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setFurniture(last.furniture);
      setCurvedCabinets(last.curvedCabinets);
      setTextAnnotations(last.textAnnotations || []);
      setDimLines(last.dimLines || []);
      setDoors(last.doors || []);
      setSelectedId(null);
      return prev.slice(0, -1);
    });
  }, []);

  const switchUnit = (nextId: string) => {
    const next = units.find((u) => u.id === nextId);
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
        tileGridSize,
        roomMaterials,
        customPatches,
        furniture,
        curvedCabinets,
        textAnnotations,
        dimLines,
        doors,
        customInk,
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
      setTileGridSize(parsed.tileGridSize || 60);
      setRoomMaterials(parsed.roomMaterials || {});
      setCustomPatches(parsed.customPatches || []);
      setFurniture(parsed.furniture || []);
      setCurvedCabinets(parsed.curvedCabinets || []);
      setTextAnnotations(parsed.textAnnotations || []);
      setDimLines(parsed.dimLines || []);
      setDoors(parsed.doors || []);
      setCustomInk(parsed.customInk || null);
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
    setUnitId('CUSTOM');
    setProjectName(name.trim() || '未命名專案');
    setViewMode('studio3d');
    setFurniture([]);
    setCurvedCabinets([]);
    setTextAnnotations([]);
    setDimLines([]);
    setDoors([]);
    setRoomMaterials({});
    setCustomPatches([]);
    setCustomInk(null);
    setHistory([]);
    setSelectedId(null);
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setFileMenuOpen(false);
    setShowStartHub(false);
    setIsDirty(false);
    showToast('已建立空白專案！可上傳客戶墨線圖或直接開始繪製配置');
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
    [unit, furniture]
  );

  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);

    if (viewMode === 'iso') {
      renderIsoScene({
        ctx,
        canvasW: rect.width,
        canvasH: rect.height,
        unit,
        floorMat,
        tileMat,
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
        zoom,
        panX: pan.x,
        panY: pan.y,
        customInk,
        inkImageCache: inkImgCacheRef.current,
        draftPolyline,
        measurePts,
        calibratePts,
        warnings,
        showClearance,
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
    isoQuarter,
    zoom,
    pan,
    customInk,
    draftPolyline,
    measurePts,
    calibratePts,
    warnings,
    showClearance,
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
    }
  }, [selectedId, furniture, curvedCabinets, textAnnotations, showToast]);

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
    }
  }, [clipboard, pushHistory, showToast]);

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
  ): { kind: 'text' | 'dim' | 'door' | 'furniture' | 'curved'; id: string } | null => {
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

    // 3. Interactive Doors (click on door swing area or door leaf!)
    for (let i = 0; i < doors.length; i++) {
      const d = doors[i];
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

  const handleUploadInk = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = String(reader.result);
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
      setViewMode('studio3d');
      setFurniture([]);
      setCurvedCabinets([]);
      setTextAnnotations([]);
      setDimLines([]);
      setDoors([]);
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
      setShowStartHub(false);
      setIsDirty(true);
      setMobileDrawer('none');
      showToast('已自動去白底分層！可用「兩點校準」與「魔術棒」填木地板／磁磚');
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

  // --- CANVAS POINTER HANDLERS ---
  const handlePointerDown = async (e: React.PointerEvent<HTMLCanvasElement>) => {
    setFileMenuOpen(false);
    setUnitMenuOpen(false);
    setFloorMenuOpen(false);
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
      e.currentTarget.setPointerCapture(e.pointerId);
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

    // 2. Wall-Locked Straight Cabinet (I-Shape: 2 OSNAP clicks -> exact cabinet!)
    if (toolMode === 'wall_cabinet_i') {
      const snappedPt = findOsnapPoint(rawPt, false) || rawPt;
      if (draftPolyline.length === 0) {
        setDraftPolyline([snappedPt]);
        showToast('已鎖定起點，請點選牆面終點建立一字型系統櫃');
      } else {
        const p1 = draftPolyline[0];
        let p2 = snappedPt;
        if (Math.abs(p2.x - p1.x) < 12) p2 = { x: p1.x, y: p2.y };
        if (Math.abs(p2.y - p1.y) < 12) p2 = { x: p2.x, y: p1.y };
        const len = Math.round(Math.hypot(p2.x - p1.x, p2.y - p1.y));
        if (len >= 20) {
          pushHistory();
          const deg = Math.round(
            ((Math.atan2(p2.y - p1.y, p2.x - p1.x) * 180) / Math.PI + 360) % 360
          );
          const newCab: FurnitureItem = {
            id: uid('f'),
            type: 'wardrobe',
            label: '沿牆一字櫃',
            x: Math.round((p1.x + p2.x) / 2),
            y: Math.round((p1.y + p2.y) / 2),
            width: len,
            depth: 58,
            height3d: 64,
            rotation: deg,
            color: '#DAC8B2',
            shadeColor: '#B59E84',
            zLayer: 'furniture',
          };
          setFurniture((prev) => [...prev, newCab]);
          setSelectedId(newCab.id);
          showToast(`已沿牆建立 ${len} cm 一字型系統櫃！可拖曳微調貼牆側與深度`);
        }
        setDraftPolyline([]);
        setOsnapPoint(null);
        setToolMode('select');
      }
      return;
    }

    // 3. Wall-Locked L-Shape Cabinet (3 OSNAP clicks -> crisp L-corner cabinet!)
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
            ? '請點選 L 型轉角端點'
            : '請點選 L 型終點（自動完成直角轉角櫃）'
        );
      } else {
        pushHistory();
        const newLCab: CurvedCabinetItem = {
          id: uid('cab'),
          label: '沿牆 L 型轉角櫃',
          kind: 'cabinet',
          points: nextPts,
          depth: 45,
          cornerRadius: 0, // 預設直角 L 型，使用者可拉弧度變圓弧！
          color: '#D6C0A5',
          shadeColor: '#AE9476',
        };
        setCurvedCabinets((prev) => [...prev, newLCab]);
        setSelectedId(newLCab.id);
        setDraftPolyline([]);
        setOsnapPoint(null);
        setToolMode('select');
        showToast('已鎖牆建立 L 型轉角櫃！下方可自由調深度或轉圓弧');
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

    // 5. Magic Wand Floor / Tile Zone Fill
    if (
      (toolMode === 'magic_floor' || toolMode === 'magic_tile') &&
      unitId === 'CUSTOM'
    ) {
      if (!customInk) {
        showToast('請先點「上傳墨線圖去背」匯入平面圖');
        return;
      }
      const clickPx = (rawPt.x - customInk.offsetX) * customInk.pxPerCm;
      const clickPy = (rawPt.y - customInk.offsetY) * customInk.pxPerCm;
      const maskUrl = await generateMagicZoneMask(
        customInk.transparentInkDataUrl,
        clickPx,
        clickPy
      );
      if (!maskUrl) {
        showToast('無法辨識封閉房間邊界（請點在封閉牆線內空白處）');
        return;
      }
      const maskImg = await loadImage(maskUrl);
      inkImgCacheRef.current.set(maskUrl, maskImg);
      const surface = toolMode === 'magic_floor' ? 'wood' : 'tile';
      setCustomInk((prev) =>
        prev
          ? {
              ...prev,
              zoneMasks: [
                ...prev.zoneMasks,
                { id: uid('zone'), surface, maskDataUrl: maskUrl },
              ],
            }
          : prev
      );
      showToast(surface === 'wood' ? '已建立木地板分層' : '已建立廚衛磁磚分層');
      return;
    }

    // 6. Two-point 1:1 Scale Calibration
    if (toolMode === 'calibrate') {
      if (!customInk) {
        showToast('請先上傳墨線圖再進行 1:1 比例校準');
        return;
      }
      if (calibratePts.length === 0) {
        setCalibratePts([rawPt]);
      } else {
        const p1 = calibratePts[0];
        const distCmCurrent = Math.hypot(rawPt.x - p1.x, rawPt.y - p1.y);
        const input = window.prompt(
          '請輸入這兩點之間的實際建築長度（單位：公分 cm，例如 300）：',
          '300'
        );
        const realCm = Number(input);
        if (realCm > 10 && distCmCurrent > 5) {
          const factor = distCmCurrent / realCm;
          setCustomInk((prev) =>
            prev ? { ...prev, pxPerCm: prev.pxPerCm * factor } : prev
          );
          showToast(`已完成 1:1 比例校準（基準 ${realCm} cm）`);
        }
        setCalibratePts([]);
        setToolMode('select');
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
    } else if (hit && (hit.kind === 'dim' || hit.kind === 'door' || hit.kind === 'curved')) {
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
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (viewMode !== 'iso') {
      const wp = screenToWorld(e.clientX, e.clientY);
      setHoverWorldPt(wp);

      // Update live CAD OSNAP indicator when in Measure or Wall-Cabinet drafting modes!
      if (
        toolMode === 'measure' ||
        toolMode === 'wall_cabinet_i' ||
        toolMode === 'wall_cabinet_l' ||
        toolMode === 'curved_cabinet'
      ) {
        setOsnapPoint(findOsnapPoint(wp, toolMode === 'measure'));
      } else if (osnapPoint) {
        setOsnapPoint(null);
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
    }

    const dr = dragRef.current;
    if (!dr) return;
    const dxScreen = e.clientX - dr.startScreenX;
    const dyScreen = e.clientY - dr.startScreenY;

    if (dr.kind === 'pan') {
      setPan({ x: dr.origPanX + dxScreen, y: dr.origPanY + dyScreen });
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
    setSnapGuides([]);
    if (
      dragRef.current?.kind === 'dim_end1' ||
      dragRef.current?.kind === 'dim_end2'
    ) {
      setOsnapPoint(null);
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
        const newPatch: CustomFloorPatch = {
          id: uid('patch'),
          label: '自訂地板區塊',
          x: Math.round(dp.x),
          y: Math.round(dp.y),
          w: Math.round(dp.w),
          h: Math.round(dp.h),
          material: activeZoneMat,
        };
        setCustomPatches((prev) => [...prev, newPatch]);
        showToast('已建立自訂地板材質區塊');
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
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setZoom((z) => Math.max(0.45, Math.min(3.5, z * factor)));
  };

  const handleAddFurniture = (entry: FurnitureCatalogItem) => {
    pushHistory();
    const newItem: FurnitureItem = {
      id: uid('f'),
      type: entry.type,
      label: entry.label,
      x: Math.round(unit.W / 2 + (Math.random() - 0.5) * 60),
      y: Math.round(unit.H / 2 + (Math.random() - 0.5) * 60),
      width: entry.defaultWidth,
      depth: entry.defaultDepth,
      height3d: entry.height3d,
      rotation: 0,
      color: entry.defaultColor,
      shadeColor: entry.defaultShade,
      zLayer: entry.zLayer,
    };
    setFurniture((prev) => [...prev, newItem]);
    setSelectedId(newItem.id);
    setToolMode('select');
    setMobileDrawer('none');
    if (viewMode === 'iso') setViewMode('studio3d');
  };

  const handleFinishCurved = () => {
    if (draftPolyline.length < 2) {
      setDraftPolyline([]);
      setToolMode('select');
      return;
    }
    pushHistory();
    const newCab: CurvedCabinetItem = {
      id: uid('cab'),
      label: '訂製圓弧邊櫃',
      points: draftPolyline,
      depth: 40,
      cornerRadius: 32,
      color: '#D6C0A5',
      shadeColor: '#AE9476',
    };
    setCurvedCabinets((prev) => [...prev, newCab]);
    setSelectedId(newCab.id);
    setDraftPolyline([]);
    setOsnapPoint(null);
    setToolMode('select');
    showToast('已建立圓弧轉角邊櫃！可在下方調整深度與轉角弧度');
  };

  const buildExportState = () => ({
    projectName,
    unit,
    viewMode,
    isoQuarter,
    floorMat,
    tileMat,
    tileGridSize,
    roomMaterials,
    customPatches,
    furniture,
    curvedCabinets,
    textAnnotations,
    dimLines,
    doors,
    showDims,
    customInk,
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

  const duplicateSelected = () => {
    if (selectedFurniture) {
      pushHistory();
      const copy: FurnitureItem = {
        ...selectedFurniture,
        id: uid('f'),
        x: selectedFurniture.x + 28,
        y: selectedFurniture.y + 28,
      };
      setFurniture((prev) => [...prev, copy]);
      setSelectedId(copy.id);
    } else if (selectedText) {
      pushHistory();
      const copy: TextAnnotation = {
        ...selectedText,
        id: uid('txt'),
        x: selectedText.x + 24,
        y: selectedText.y + 24,
      };
      setTextAnnotations((prev) => [...prev, copy]);
      setSelectedId(copy.id);
    }
  };

  const deleteSelected = () => {
    if (!selectedId) return;
    pushHistory();
    setFurniture((prev) => prev.filter((f) => f.id !== selectedId));
    setCurvedCabinets((prev) => prev.filter((c) => c.id !== selectedId));
    setTextAnnotations((prev) => prev.filter((t) => t.id !== selectedId));
    setDimLines((prev) => prev.filter((d) => d.id !== selectedId));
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
              onClick={() => setCustomPatches([])}
              className="w-full py-1 rounded-lg bg-white border border-[#D8CEBE] text-[10px] font-semibold text-red-600 hover:bg-red-50 cursor-pointer"
            >
              清除自訂區塊 ({customPatches.length})
            </button>
          )}
        </div>
      )}

      <div className="h-px bg-[#E5DDD0]" />

      <div className="text-[11px] font-bold text-[#85786A] px-1">
        客戶墨線圖分層
      </div>
      <div className="grid grid-cols-2 gap-1.5">
        <button
          onClick={() => inkFileInputRef.current?.click()}
          className="col-span-2 flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl bg-[#EFE5D7] border border-[#CEB89B] text-[#5B4022] text-[11px] font-bold hover:bg-[#E7DAC6] cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          上傳墨線圖去背
        </button>
        <button
          onClick={() => {
            if (!customInk) {
              showToast('請先上傳墨線圖');
              return;
            }
            setToolMode('calibrate');
            setCalibratePts([]);
            setMobileDrawer('none');
            showToast('請在墨線圖上點選兩個端點進行 1:1 比例校準');
          }}
          className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[10px] font-semibold cursor-pointer ${
            toolMode === 'calibrate'
              ? 'bg-[#B84A24] text-white border-[#B84A24]'
              : 'bg-white border-[#E2DACB] text-[#3F362E]'
          }`}
        >
          <Ruler className="w-3.5 h-3.5" />
          兩點校準
        </button>
        <button
          onClick={() => {
            if (!customInk) {
              showToast('請先上傳墨線圖');
              return;
            }
            setToolMode('magic_floor');
            setMobileDrawer('none');
            showToast('魔術棒：點一下房間空白處自動填木地板分層');
          }}
          className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl border text-[10px] font-semibold cursor-pointer ${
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
            if (!customInk) {
              showToast('請先上傳墨線圖');
              return;
            }
            setToolMode('magic_tile');
            setMobileDrawer('none');
            showToast('魔術棒：點一下廚衛空白處自動填磁磚分層');
          }}
          className={`col-span-2 flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xl border text-[11px] font-semibold cursor-pointer ${
            toolMode === 'magic_tile'
              ? 'bg-[#4B6B7A] text-white border-[#4B6B7A]'
              : 'bg-white border-[#E2DACB] text-[#3F362E]'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          魔術填廚衛磁磚
        </button>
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
          {filteredCatalog.map((entry) => (
            <button
              key={entry.type}
              onClick={() => handleAddFurniture(entry)}
              className="rounded-xl border border-[#E3DACB] bg-white p-1.5 flex flex-col items-center hover:border-[#B59876] hover:shadow-sm transition cursor-pointer"
            >
              <FurnitureThumb item={entry} styleMode={thumbStyle} />
              <span className="text-[11px] font-semibold text-[#3B332B] mt-1">
                {entry.label}
              </span>
            </button>
          ))}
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
        accept="image/png,image/jpeg,image/webp"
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

      {/* TOP RESPONSIVE TOOLBAR (Consolidated, Zero Duplicates, Logical Grouping) */}
      <header className="h-[56px] lg:h-[60px] shrink-0 bg-[#FAF8F4] border-b border-[#DDD5C7] px-2.5 lg:px-3.5 flex items-center justify-between gap-2 z-30">
        {/* GROUP 1 & 2 (Left): Brand + Project Name | Project / Unit / Floor Consolidated Cluster */}
        <div className="flex items-center gap-2 min-w-0">
          {/* Brand Logo + Inline Editable Project Name */}
          <div className="flex items-center gap-2 shrink-0">
            <StudioLogo sheen className="w-8 h-8 lg:w-9 lg:h-9 shrink-0 shadow-xs" />
            <div className="hidden sm:flex flex-col leading-tight max-w-[130px] lg:max-w-[165px]">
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

          <div className="hidden sm:block h-5 w-px bg-[#DFD6C7] shrink-0" />

          {/* Unified Project / Unit / Floor Material Dropdown Cluster */}
          <div className="flex items-center gap-1.5">
            {/* 1. File / Project Menu (No duplicate Save/Export!) */}
            <div className="relative">
              <button
                onClick={() => {
                  setFileMenuOpen((v) => !v);
                  setUnitMenuOpen(false);
                  setFloorMenuOpen(false);
                }}
                className={`flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition ${
                  fileMenuOpen
                    ? 'bg-[#2A241F] text-[#FAF7F2] border-[#2A241F]'
                    : 'bg-white border-[#D8CEBE] hover:bg-[#F3EDE3] text-[#2A241F]'
                }`}
              >
                <span>檔案</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </button>
              {fileMenuOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-56 bg-[#FAF8F4] border border-[#D8CEBE] rounded-2xl shadow-xl p-1.5 z-50 text-xs space-y-0.5">
                  {/* Mobile-only project name fallback (hidden on sm+ to avoid duplicating header input) */}
                  <div className="sm:hidden px-2.5 py-1.5 border-b border-[#EAE2D5] mb-1">
                    <div className="text-[10px] text-[#8C7E70] mb-0.5">專案名稱</div>
                    <input
                      type="text"
                      value={projectName}
                      onChange={(e) => {
                        setProjectName(e.target.value);
                        setIsDirty(true);
                      }}
                      className="w-full bg-white border border-[#DDD5C7] rounded-lg px-2 py-1 text-xs font-bold text-[#2A241F] outline-none"
                    />
                  </div>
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
            </div>

            {/* 2. Editable Multi-Unit Manager Dropdown */}
            <div className="hidden md:block relative">
              <button
                onClick={() => {
                  setUnitMenuOpen((v) => !v);
                  setFileMenuOpen(false);
                  setFloorMenuOpen(false);
                }}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs cursor-pointer max-w-[195px] transition ${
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

              {unitMenuOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-80 bg-[#FAF8F4] border border-[#D8CEBE] rounded-2xl shadow-2xl p-2 z-50 text-xs space-y-1.5">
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
            </div>

            {/* 3. Consolidated Floor & Tile Material Popover (Replaces 3 separate selects!) */}
            <div className="hidden md:block relative">
              <button
                onClick={() => {
                  setFloorMenuOpen((v) => !v);
                  setFileMenuOpen(false);
                  setUnitMenuOpen(false);
                }}
                title="設定全室主地坪、廚衛磁磚與磚縫分割尺寸"
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold cursor-pointer transition ${
                  floorMenuOpen
                    ? 'bg-[#2A241F] text-[#FAF7F2] border-[#2A241F]'
                    : 'bg-white hover:bg-[#F3EDE3] border-[#D8CEBE] text-[#3F362E]'
                }`}
              >
                <Layers className="w-3.5 h-3.5 opacity-80" />
                <span>地坪材質</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-70" />
              </button>

              {floorMenuOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-72 bg-[#FAF8F4] border border-[#D8CEBE] rounded-2xl shadow-2xl p-3 z-50 text-xs space-y-3">
                  <div className="flex items-center justify-between border-b border-[#EAE2D5] pb-1.5">
                    <span className="font-bold text-[#2A241F]">全室地坪與磁磚設定</span>
                    <span className="text-[10px] text-[#8C7E70]">1:1 實寸比例</span>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#6E5B47]">
                      全室主地坪
                    </label>
                    <select
                      value={floorMat}
                      onChange={(e) => {
                        setFloorMat(e.target.value as FloorMaterial);
                        setIsDirty(true);
                      }}
                      className="w-full bg-white border border-[#DDD5C7] rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#2A241F] cursor-pointer outline-none"
                    >
                      {FLOOR_MATERIALS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] font-bold text-[#6E5B47]">
                      廚衛／陽台磁磚
                    </label>
                    <select
                      value={tileMat}
                      onChange={(e) => {
                        setTileMat(e.target.value as TileMaterial);
                        setIsDirty(true);
                      }}
                      className="w-full bg-white border border-[#DDD5C7] rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#2A241F] cursor-pointer outline-none"
                    >
                      {TILE_MATERIALS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-[11px] font-bold text-[#6E5B47]">
                      拋光石英磚／石材分割大小
                    </label>
                    <div className="grid grid-cols-2 gap-1.5">
                      {TILE_GRID_SIZES.map((g) => (
                        <button
                          key={g.size}
                          onClick={() => {
                            setTileGridSize(g.size);
                            setIsDirty(true);
                          }}
                          className={`py-1.5 px-2 rounded-xl border text-[11px] font-bold cursor-pointer transition ${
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
              )}
            </div>
          </div>
        </div>

        {/* GROUP 3 (Center): 4 View/Style Mode Switcher (+ inline Iso Rotate when in 2.5D) */}
        <div className="flex items-center gap-0.5 sm:gap-1 bg-[#EFEAE0] p-1 rounded-2xl border border-[#DFD6C7] shrink-0">
          <button
            onClick={() => setViewMode('studio3d')}
            className={`px-2 sm:px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer transition ${
              viewMode === 'studio3d'
                ? 'bg-[#2A241F] text-[#FAF7F2] shadow-xs'
                : 'text-[#5B5045] hover:bg-white/70'
            }`}
          >
            ☀️ <span className="hidden sm:inline">暖陽</span>
          </button>
          <button
            onClick={() => setViewMode('modern_luxe')}
            className={`px-2 sm:px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer transition ${
              viewMode === 'modern_luxe'
                ? 'bg-[#2A241F] text-[#FAF7F2] shadow-xs'
                : 'text-[#5B5045] hover:bg-white/70'
            }`}
            title="沉穩內斂現代輕奢風（純白底圖＋深石灰牆體＋煙燻木紋）"
          >
            🖤 <span className="hidden sm:inline">沉穩</span>
          </button>
          <button
            onClick={() => setViewMode('watercolor')}
            className={`px-2 sm:px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer transition ${
              viewMode === 'watercolor'
                ? 'bg-[#2A241F] text-[#FAF7F2] shadow-xs'
                : 'text-[#5B5045] hover:bg-white/70'
            }`}
          >
            🎨 <span className="hidden sm:inline">水彩</span>
          </button>
          <button
            onClick={() => setViewMode('iso')}
            className={`px-2 sm:px-2.5 py-1.5 rounded-xl text-[11px] sm:text-xs font-bold cursor-pointer transition ${
              viewMode === 'iso'
                ? 'bg-[#2A241F] text-[#FAF7F2] shadow-xs'
                : 'text-[#5B5045] hover:bg-white/70'
            }`}
          >
            🏠 2.5D
          </button>
          {viewMode === 'iso' && (
            <>
              <div className="h-4 w-px bg-[#D5C9B6] mx-0.5" />
              <button
                onClick={() => setIsoQuarter((q) => (q + 1) % 4)}
                className="flex items-center gap-1 px-2 py-1.5 rounded-xl bg-white text-[#5B4126] text-[11px] sm:text-xs font-bold hover:bg-[#FAF7F2] cursor-pointer shadow-2xs"
                title="旋轉 2.5D 視角 90°"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span className="hidden md:inline">換一面</span>
              </button>
            </>
          )}
        </div>

        {/* GROUP 4 (Right): Edit | Primary Save & Export | Utilities */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Edit Actions */}
          <div className="flex items-center gap-1">
            {clipboard && (
              <button
                onClick={handlePasteClipboard}
                className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#EFE5D7] border border-[#C9B396] text-[#5B4126] text-[11px] sm:text-xs font-bold hover:bg-[#E7DAC6] cursor-pointer"
                title="貼上剛剛複製的物件 (Ctrl+V)"
              >
                <Clipboard className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">貼上</span>
              </button>
            )}
            <button
              onClick={handleUndo}
              disabled={history.length === 0}
              className="flex items-center justify-center w-8 h-8 rounded-xl bg-white border border-[#DDD5C7] text-[#473E35] hover:bg-[#F3EDE3] disabled:opacity-40 cursor-pointer"
              title="復原上一步 (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="hidden sm:block h-5 w-px bg-[#DFD6C7]" />

          {/* Primary Save & Export Actions (Single source of truth, not duplicated in File menu) */}
          <div className="flex items-center gap-1">
            <button
              onClick={handleSaveProjectFile}
              className="relative flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl bg-white border border-[#DDD5C7] text-xs font-bold text-[#3F362E] hover:bg-[#F3EDE3] cursor-pointer"
              title={
                isDirty
                  ? '有尚未儲存的變更，點擊儲存專案檔 (.pflow)'
                  : '儲存專案檔 (.pflow)'
              }
            >
              <Save className="w-3.5 h-3.5 text-emerald-700" />
              <span className="hidden sm:inline">存檔</span>
              {isDirty && (
                <span className="w-2 h-2 rounded-full bg-amber-500 absolute -top-0.5 -right-0.5 ring-2 ring-white" />
              )}
            </button>
            <button
              onClick={() => setShowExportModal(true)}
              className="flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-xl bg-[#2A241F] text-[#FAF7F2] text-[11px] sm:text-xs font-bold hover:opacity-90 cursor-pointer"
              title="匯出高解析 PNG 或 Adobe Illustrator 向量圖檔"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">匯出</span>
            </button>
          </div>

          <div className="hidden md:block h-5 w-px bg-[#DFD6C7]" />

          {/* Utility Icons (Help + Fullscreen) */}
          <div className="flex items-center gap-1">
            <button
              onClick={() => setShowHelpModal(true)}
              className="flex items-center justify-center w-8 h-8 rounded-xl bg-white border border-[#DDD5C7] text-[#8A5A2B] hover:bg-[#F3EDE3] cursor-pointer"
              title="基本使用教學 (幫助)"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              onClick={toggleFullscreen}
              className="hidden lg:flex items-center justify-center w-8 h-8 rounded-xl bg-white border border-[#DDD5C7] text-[#473E35] hover:bg-[#F3EDE3] cursor-pointer"
              title="切換全螢幕"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* MAIN RESPONSIVE WORKSPACE */}
      <div className="flex-1 min-h-0 flex overflow-hidden relative">
        {/* DESKTOP LEFT TOOL DOCK */}
        <aside className="hidden lg:flex w-[166px] shrink-0 bg-[#FAF8F4] border-r border-[#DDD5C7] p-2.5 flex-col overflow-y-auto studio-scroll">
          {renderToolPanelContent()}
        </aside>

        {/* CENTER INTERACTIVE CANVAS + FIXED CORNER HUD */}
        <main className="flex-1 min-w-0 relative bg-[#F4F1EA] overflow-hidden">
          <canvas
            ref={canvasRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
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
                    min={0}
                    max={999}
                    onCommit={(val) =>
                      updateSelectedFurniture({ width: Math.max(5, val) })
                    }
                    className="w-14 px-1.5 py-0.5 rounded-lg border border-[#D8CEBE] font-mono text-center bg-[#FAF8F4] outline-none focus:border-[#2A241F]"
                  />
                </label>
                <label className="flex items-center gap-1 text-[#5B5045]">
                  深
                  <FreeNumberInput
                    value={selectedFurniture.depth}
                    min={0}
                    max={999}
                    onCommit={(val) =>
                      updateSelectedFurniture({ depth: Math.max(5, val) })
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

          {/* BOTTOM-CENTER FLOATING PROPERTY PANEL: INTERACTIVE DOOR DIRECTION & WIDTH */}
          {selectedDoor && viewMode !== 'iso' && (
            <div className="absolute bottom-14 left-1/2 -translate-x-1/2 bg-white/96 backdrop-blur-md border border-[#D8CEBE] rounded-2xl shadow-xl px-4 py-2.5 flex flex-wrap items-center gap-2.5 text-xs max-w-[94%] z-20">
              <span className="font-bold text-[#246D8A]">門扇開向設定</span>
              <button
                onClick={() => updateSelectedDoor(flipDoorHinge)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#F3EDE3] hover:bg-[#E7DAC6] font-bold text-[#3F362E] cursor-pointer"
              >
                <FlipHorizontal2 className="w-3.5 h-3.5" />
                切換左開／右開
              </button>
              <button
                onClick={() => updateSelectedDoor(flipDoorSwingInOut)}
                className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#F3EDE3] hover:bg-[#E7DAC6] font-bold text-[#3F362E] cursor-pointer"
              >
                <FlipVertical2 className="w-3.5 h-3.5" />
                切換內推／外開
              </button>
              <label className="flex items-center gap-1 text-[#5B5045]">
                門寬 (cm)
                <FreeNumberInput
                  value={selectedDoor.w}
                  min={50}
                  max={160}
                  onCommit={(val) =>
                    updateSelectedDoor((d) => ({ ...d, w: Math.max(50, val) }))
                  }
                  className="w-14 px-1.5 py-0.5 rounded-lg border border-[#D8CEBE] font-mono text-center bg-[#FAF8F4]"
                />
              </label>
            </div>
          )}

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
                  onClick={duplicateSelected}
                  className="p-1.5 rounded-lg bg-[#F3EDE3] hover:bg-[#E7DAC6] cursor-pointer"
                  title="複製文字"
                >
                  <Copy className="w-3.5 h-3.5" />
                </button>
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
                  min={0}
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
                onClick={deleteSelected}
                className="p-1.5 rounded-lg bg-red-50 text-red-600 hover:bg-red-100 cursor-pointer"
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
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block font-bold text-[#6E5B47] mb-1">
                          全室地坪材質
                        </label>
                        <select
                          value={floorMat}
                          onChange={(e) => {
                            setFloorMat(e.target.value as FloorMaterial);
                            setIsDirty(true);
                          }}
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
                          磚縫分割尺寸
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
                      <div>
                        <label className="block font-bold text-[#6E5B47] mb-1">
                          廚衛磁磚
                        </label>
                        <select
                          value={tileMat}
                          onChange={(e) => {
                            setTileMat(e.target.value as TileMaterial);
                            setIsDirty(true);
                          }}
                          className="w-full bg-white border border-[#D8CEBE] rounded-xl px-2 py-2 font-semibold"
                        >
                          {TILE_MATERIALS.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.label}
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
            switchUnit(id);
            setShowStartHub(false);
            setIsDirty(false);
          }}
          onClose={() => setShowStartHub(false)}
        />
      )}

      {/* PROFESSIONAL EXPORT MODAL (2K/4K/6K PNG + Illustrator Layered SVG) */}
      {showExportModal && (
        <ExportModal
          projectName={projectName}
          onExportPng={handleExportHighResPng}
          onExportSvg={handleExportVectorSvg}
          onSaveProject={handleSaveProjectFile}
          onOpenBom={() => setShowBom(true)}
          onClose={() => setShowExportModal(false)}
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
