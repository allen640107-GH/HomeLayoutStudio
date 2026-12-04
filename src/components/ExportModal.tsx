import { ClipboardList, Download, FileCode2, Image, Save, X } from 'lucide-react';
import { useState } from 'react';
import {
  PNG_PRESETS,
  type PngResolutionPreset,
} from '../engine/exportEngine';

interface Props {
  projectName: string;
  onExportPng: (preset: PngResolutionPreset) => void;
  onExportSvg: () => void;
  onSaveProject: () => void;
  onOpenBom: () => void;
  onClose: () => void;
}

export function ExportModal({
  projectName,
  onExportPng,
  onExportSvg,
  onSaveProject,
  onOpenBom,
  onClose,
}: Props) {
  const [pngPreset, setPngPreset] = useState<PngResolutionPreset>('4k');

  return (
    <div className="fixed inset-0 z-50 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="bg-[#FAF8F4] border border-[#DDD5C7] rounded-3xl shadow-2xl max-w-lg w-full overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E4DBCC] flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-[#26201B]">
              專業匯出中心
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

        <div className="p-5 space-y-4">
          {/* 1. High-Res PNG Export */}
          <div className="p-4 rounded-2xl bg-white border border-[#E3DACB] space-y-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-[#EFE5D7] text-[#7A5329] flex items-center justify-center">
                <Image className="w-4 h-4" />
              </div>
              <div>
                <div className="text-sm font-bold text-[#26201B]">
                  高解析彩色家配圖 (.png)
                </div>
                <div className="text-[11px] text-[#7D7165]">
                  自動隱藏選取框並附加專業標題圖框，2D / 2.5D 皆適用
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
                      className={`w-4 h-4 rounded-full border-2 flex items-center justify-center ${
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
              下載 {pngPreset.toUpperCase()} 高畫質 PNG
            </button>
          </div>

          {/* 2. Layered Vector SVG for Adobe Illustrator */}
          <div className="p-4 rounded-2xl bg-white border border-[#E3DACB] flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-[#E7EFF3] text-[#246D8A] flex items-center justify-center shrink-0">
                <FileCode2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-bold text-[#26201B]">
                  Adobe Illustrator 分層向量檔 (.svg)
                </div>
                <div className="text-[11px] text-[#7D7165]">
                  6 組獨立圖層（牆體／門窗／家具／尺寸／文字），拖進 AI 直接編修
                </div>
              </div>
            </div>
            <button
              onClick={() => {
                onExportSvg();
                onClose();
              }}
              className="shrink-0 px-3.5 py-2 rounded-xl bg-[#246D8A] text-white text-xs font-bold hover:opacity-90 cursor-pointer"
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
              尺寸台尺清單 (.csv)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
