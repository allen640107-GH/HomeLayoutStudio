import {
  CheckCircle2,
  ClipboardList,
  Download,
  FileCode2,
  Image,
  Maximize2,
  Save,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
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

        {/* Body: Left Global Seamless Preview | Right Export Options */}
        <div className="p-4 sm:p-5 overflow-y-auto studio-scroll grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Global Preview with Seamless Monolithic Walls */}
          <div className="lg:col-span-7 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-full">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                全局成品預覽（牆線已自然融合為一體，無接合塊狀感）
              </span>
              {previewUrl && (
                <button
                  onClick={() => setZoomPreview(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#5B5045] hover:text-[#2A241F] px-2 py-1 rounded-lg bg-[#EFEAE0] hover:bg-[#E5DDD0] cursor-pointer shrink-0"
                  title="放大檢視成品細節"
                >
                  <Maximize2 className="w-3 h-3" />
                  放大檢視
                </button>
              )}
            </div>

            <div
              onClick={() => previewUrl && setZoomPreview(true)}
              className="w-full rounded-2xl border border-[#DDD5C7] bg-white shadow-inner overflow-hidden cursor-zoom-in group relative"
            >
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt="全局輸出預覽"
                  className="w-full h-auto block object-contain max-h-[52vh] lg:max-h-[60vh] mx-auto"
                />
              ) : (
                <div className="h-56 flex items-center justify-center text-xs text-[#8C7E70]">
                  正在產生全局輸出預覽...
                </div>
              )}
            </div>
            <p className="text-[11px] text-[#7D7165] px-1">
              提示：預覽畫面與實際下載之 PNG 完全一致，已自動隱藏選取框並將所有相接牆體聯集無縫融合。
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

      {/* Fullscreen Preview Lightbox */}
      {zoomPreview && previewUrl && (
        <div
          onClick={() => setZoomPreview(false)}
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 cursor-zoom-out"
        >
          <button
            onClick={() => setZoomPreview(false)}
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/90 text-[#2A241F] flex items-center justify-center shadow-lg cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={previewUrl}
            alt="放大成品預覽"
            className="max-w-[95vw] max-h-[92vh] rounded-2xl shadow-2xl bg-white object-contain"
          />
        </div>
      )}
    </div>
  );
}
