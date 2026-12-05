import {
  CheckCircle2,
  ClipboardList,
  Download,
  FileCode2,
  Image,
  Maximize2,
  RotateCcw,
  Save,
  X,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import {
  PNG_PRESETS,
  renderExportPreviewDataUrl,
  type ExportSceneState,
  type PngResolutionPreset,
} from '../engine/exportEngine';

interface Props {
  projectName: string;
  exportState: ExportSceneState;
  onExportPng: (preset: PngResolutionPreset) => void;
  onExportSvg: () => void;
  onSaveProject: () => void;
  onOpenBom: () => void;
  onClose: () => void;
}

/**
 * 支援電腦（滑鼠滾輪縮放＋拖曳平移）與手機／平板（雙指捏合縮放＋單／雙指拖拉平移＋雙擊還原）的全局成品預覽視窗
 */
function InteractivePreviewPane({
  src,
  heightClass,
  onOpenFullscreen,
}: {
  src: string;
  heightClass: string;
  onOpenFullscreen?: () => void;
}) {
  const [scale, setScale] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const dragRef = useRef<{
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);
  const pinchRef = useRef<{
    startDist: number;
    startMidX: number;
    startMidY: number;
    startScale: number;
    startPanX: number;
    startPanY: number;
    centerX: number;
    centerY: number;
  } | null>(null);
  const lastTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

  const resetView = () => {
    setScale(1);
    setPan({ x: 0, y: 0 });
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const factor = e.deltaY < 0 ? 1.15 : 1 / 1.15;
    const nextScale = Math.max(0.6, Math.min(5, scale * factor));
    const ratio = nextScale / scale;
    const relX = e.clientX - (rect.left + rect.width / 2);
    const relY = e.clientY - (rect.top + rect.height / 2);
    setScale(nextScale);
    setPan({
      x: relX - (relX - pan.x) * ratio,
      y: relY - (relY - pan.y) * ratio,
    });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Don't hijack clicks on HUD buttons
    if ((e.target as HTMLElement).closest('button')) return;
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (pointersRef.current.size === 2) {
      dragRef.current = null;
      const pts = Array.from(pointersRef.current.values());
      const rect = e.currentTarget.getBoundingClientRect();
      pinchRef.current = {
        startDist: Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y)),
        startMidX: (pts[0].x + pts[1].x) / 2,
        startMidY: (pts[0].y + pts[1].y) / 2,
        startScale: scale,
        startPanX: pan.x,
        startPanY: pan.y,
        centerX: rect.left + rect.width / 2,
        centerY: rect.top + rect.height / 2,
      };
      return;
    }

    if (pointersRef.current.size === 1) {
      if (e.pointerType === 'touch') {
        const now = Date.now();
        const prev = lastTapRef.current;
        if (
          prev &&
          now - prev.time < 280 &&
          Math.hypot(e.clientX - prev.x, e.clientY - prev.y) < 28
        ) {
          lastTapRef.current = null;
          resetView();
          return;
        }
        lastTapRef.current = { time: now, x: e.clientX, y: e.clientY };
      }
      dragRef.current = {
        startX: e.clientX,
        startY: e.clientY,
        origPanX: pan.x,
        origPanY: pan.y,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (pointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const p = pinchRef.current;
      const curDist = Math.max(12, Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y));
      const curMidX = (pts[0].x + pts[1].x) / 2;
      const curMidY = (pts[0].y + pts[1].y) / 2;
      const nextScale = Math.max(0.6, Math.min(5, p.startScale * (curDist / p.startDist)));
      const ratio = nextScale / p.startScale;
      const startRelX = p.startMidX - p.centerX;
      const startRelY = p.startMidY - p.centerY;
      const curRelX = curMidX - p.centerX;
      const curRelY = curMidY - p.centerY;
      setScale(nextScale);
      setPan({
        x: curRelX - (startRelX - p.startPanX) * ratio,
        y: curRelY - (startRelY - p.startPanY) * ratio,
      });
      return;
    }

    if (dragRef.current) {
      setPan({
        x: dragRef.current.origPanX + (e.clientX - dragRef.current.startX),
        y: dragRef.current.origPanY + (e.clientY - dragRef.current.startY),
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    pointersRef.current.delete(e.pointerId);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
      if (pointersRef.current.size === 1) {
        const rem = Array.from(pointersRef.current.values())[0];
        dragRef.current = {
          startX: rem.x,
          startY: rem.y,
          origPanX: pan.x,
          origPanY: pan.y,
        };
      } else {
        dragRef.current = null;
      }
    }
  };

  return (
    <div
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={resetView}
      className={`relative w-full ${heightClass} rounded-2xl border border-[#DDD5C7] bg-[#F3EFE7] shadow-inner overflow-hidden touch-none select-none cursor-grab active:cursor-grabbing flex items-center justify-center`}
    >
      <img
        src={src}
        alt="全局輸出預覽"
        draggable={false}
        style={{
          transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${scale})`,
          transformOrigin: 'center center',
        }}
        className="max-w-full max-h-full object-contain pointer-events-none will-change-transform shadow-md bg-white"
      />

      {/* Interactive Zoom & Reset HUD */}
      <div className="absolute bottom-2.5 right-2.5 flex items-center gap-0.5 bg-white/95 backdrop-blur-md p-1 rounded-xl border border-[#DFD6C7] shadow-md text-xs font-bold text-[#3F362E]">
        <button
          onClick={() => setScale((s) => Math.max(0.6, s / 1.25))}
          className="w-7 h-7 rounded-lg hover:bg-[#EFEAE0] cursor-pointer"
          title="縮小"
        >
          −
        </button>
        <span className="px-1 min-w-[42px] text-center text-[11px] font-mono text-[#5B4F43]">
          {Math.round(scale * 100)}%
        </span>
        <button
          onClick={() => setScale((s) => Math.min(5, s * 1.25))}
          className="w-7 h-7 rounded-lg hover:bg-[#EFEAE0] cursor-pointer"
          title="放大"
        >
          ＋
        </button>
        <div className="w-px h-4 bg-[#E2DACB] mx-0.5" />
        <button
          onClick={resetView}
          className="flex items-center gap-1 px-1.5 h-7 rounded-lg hover:bg-[#EFEAE0] text-[11px] cursor-pointer"
          title="重設置中"
        >
          <RotateCcw className="w-3 h-3" />
          <span className="hidden sm:inline">置中</span>
        </button>
        {onOpenFullscreen && (
          <>
            <div className="w-px h-4 bg-[#E2DACB] mx-0.5" />
            <button
              onClick={onOpenFullscreen}
              className="flex items-center justify-center w-7 h-7 rounded-lg hover:bg-[#EFEAE0] cursor-pointer"
              title="全螢幕放大檢視"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}

export function ExportModal({
  projectName,
  exportState,
  onExportPng,
  onExportSvg,
  onSaveProject,
  onOpenBom,
  onClose,
}: Props) {
  const [pngPreset, setPngPreset] = useState<PngResolutionPreset>('4k');
  const [zoomPreview, setZoomPreview] = useState<boolean>(false);

  const previewUrl = useMemo(
    () => renderExportPreviewDataUrl(exportState, pngPreset),
    [exportState, pngPreset]
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
      <div className="bg-[#FAF8F4] border border-[#DDD5C7] rounded-3xl shadow-2xl max-w-4xl w-full max-h-[92dvh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#E4DBCC] flex items-center justify-between shrink-0">
          <div>
            <h2 className="text-base font-bold text-[#26201B]">
              專業匯出中心・全局輸出預覽
            </h2>
            <p className="text-xs text-[#7D7165] mt-0.5">
              專案：{projectName}
            </p>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl hover:bg-[#EFEAE0] flex items-center justify-center text-[#5B5045] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body: Left Interactive Zoomable Global Preview | Right Export Options */}
        <div className="p-4 sm:p-5 overflow-y-auto studio-scroll grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Global Preview with Seamless Monolithic Walls */}
          <div className="lg:col-span-7 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2 px-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                全局成品預覽（相接牆線已自動無縫融合為一體）
              </span>
            </div>

            {previewUrl ? (
              <InteractivePreviewPane
                src={previewUrl}
                heightClass="h-[300px] sm:h-[380px] lg:h-[440px]"
                onOpenFullscreen={() => setZoomPreview(true)}
              />
            ) : (
              <div className="h-64 rounded-2xl border border-[#DDD5C7] bg-white flex items-center justify-center text-xs text-[#8C7E70]">
                正在產生全局輸出預覽...
              </div>
            )}

            <p className="text-[11px] text-[#7D7165] px-1">
              操作提示：電腦可用<b>滑鼠滾輪縮放＋拖曳平移</b>；手機／平板支援<b>雙指縮放＋單指拖拉</b>檢查每一處牆角與細節（雙擊可還原置中）。
            </p>
          </div>

          {/* Right: Export Controls */}
          <div className="lg:col-span-5 space-y-3.5">
            {/* 1. High-Res PNG Export */}
            <div className="p-3.5 rounded-2xl bg-white border border-[#E3DACB] space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-[#EFE5D7] text-[#7A5329] flex items-center justify-center shrink-0">
                  <Image className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-bold text-[#26201B]">
                    高解析彩色家配圖 (.png)
                  </div>
                  <div className="text-[11px] text-[#7D7165]">
                    含一體化無縫牆體與專業標題圖框
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-1.5">
                {(Object.keys(PNG_PRESETS) as PngResolutionPreset[]).map((key) => {
                  const p = PNG_PRESETS[key];
                  const active = pngPreset === key;
                  return (
                    <button
                      key={key}
                      onClick={() => setPngPreset(key)}
                      className={`flex items-center justify-between px-3 py-2 rounded-xl border text-left cursor-pointer transition ${
                        active
                          ? 'bg-[#F5EFE6] border-[#A8865C] ring-1 ring-[#A8865C]'
                          : 'bg-[#FAF8F4] border-[#E5DDD0] hover:bg-[#F3EDE3]'
                      }`}
                    >
                      <div>
                        <div className="text-xs font-bold text-[#2A241F]">
                          {p.label}
                        </div>
                        <div className="text-[10px] text-[#7A6D5F]">{p.desc}</div>
                      </div>
                      <span
                        className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                          active ? 'border-[#2A241F]' : 'border-[#C5B9A8]'
                        }`}
                      >
                        {active && (
                          <span className="w-2 h-2 rounded-full bg-[#2A241F]" />
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>

              <button
                onClick={() => {
                  onExportPng(pngPreset);
                  onClose();
                }}
                className="w-full py-2.5 rounded-xl bg-[#2A241F] text-[#FAF7F2] text-xs font-bold flex items-center justify-center gap-1.5 hover:opacity-90 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                確認並下載 {pngPreset.toUpperCase()} 高畫質 PNG
              </button>
            </div>

            {/* 2. Layered Vector SVG for Adobe Illustrator */}
            <div className="p-3.5 rounded-2xl bg-white border border-[#E3DACB] flex items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-xl bg-[#E7EFF3] text-[#246D8A] flex items-center justify-center shrink-0">
                  <FileCode2 className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#26201B]">
                    Illustrator 分層向量 (.svg)
                  </div>
                  <div className="text-[10px] text-[#7D7165]">
                    6 組獨立圖層，拖進 AI 直接編修
                  </div>
                </div>
              </div>
              <button
                onClick={() => {
                  onExportSvg();
                  onClose();
                }}
                className="shrink-0 px-3 py-2 rounded-xl bg-[#246D8A] text-white text-xs font-bold hover:opacity-90 cursor-pointer"
              >
                匯出向量
              </button>
            </div>

            {/* 3. Quick Secondary Exports */}
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  onSaveProject();
                  onClose();
                }}
                className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#EFEAE0] hover:bg-[#E5DDD0] text-xs font-bold text-[#3F362E] cursor-pointer"
              >
                <Save className="w-3.5 h-3.5 text-emerald-700" />
                儲存專案檔 (.pflow)
              </button>
              <button
                onClick={() => {
                  onClose();
                  onOpenBom();
                }}
                className="flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-[#EFEAE0] hover:bg-[#E5DDD0] text-xs font-bold text-[#3F362E] cursor-pointer"
              >
                <ClipboardList className="w-3.5 h-3.5 text-[#8A5A2B]" />
                尺寸台尺清單
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Fullscreen Interactive Zoom & Pan Lightbox */}
      {zoomPreview && previewUrl && (
        <div className="fixed inset-0 z-[60] bg-black/85 backdrop-blur-sm flex flex-col p-3 sm:p-5 gap-3">
          <div className="flex items-center justify-between text-white px-1 shrink-0">
            <span className="text-xs sm:text-sm font-bold">
              全局成品細節檢視（支援滾輪／雙指縮放與拖拉平移）
            </span>
            <button
              onClick={() => setZoomPreview(false)}
              className="w-9 h-9 rounded-full bg-white/95 text-[#2A241F] flex items-center justify-center shadow-lg cursor-pointer"
              title="關閉全螢幕預覽"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="flex-1 min-h-0">
            <InteractivePreviewPane src={previewUrl} heightClass="h-full" />
          </div>
        </div>
      )}
    </div>
  );
}
