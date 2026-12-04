import { FileCode2, FileText, X } from 'lucide-react';
import { useState } from 'react';
import type { DxfUnitChoice } from '../engine/cadVectorEngine';

export interface PendingCadImport {
  kind: 'dxf' | 'pdf';
  fileName: string;
  textContent?: string;
  arrayBuffer?: ArrayBuffer;
}

interface Props {
  pending: PendingCadImport;
  onConfirmDxf: (unitChoice: DxfUnitChoice) => void;
  onConfirmPdf: (scaleRatio: number, startCalibrateAfter: boolean) => void;
  onClose: () => void;
}

export function CadImportModal({
  pending,
  onConfirmDxf,
  onConfirmPdf,
  onClose,
}: Props) {
  const [dxfUnit, setDxfUnit] = useState<DxfUnitChoice>('auto');
  const [pdfScale, setPdfScale] = useState<number>(50);
  const [calibrateAfter, setCalibrateAfter] = useState<boolean>(false);

  return (
    <div className="fixed inset-0 z-50 bg-black/45 backdrop-blur-xs flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-[#FAF8F4] border border-[#D8CEBE] rounded-3xl shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#E5DDD0] flex items-center justify-between bg-[#F3EDE3]">
          <div className="flex items-center gap-2">
            {pending.kind === 'dxf' ? (
              <FileCode2 className="w-5 h-5 text-[#8A5A2B]" />
            ) : (
              <FileText className="w-5 h-5 text-[#246D8A]" />
            )}
            <div>
              <h3 className="text-sm font-bold text-[#2A241F]">
                {pending.kind === 'dxf'
                  ? '匯入單戶 AutoCAD (.dxf) 設定'
                  : '匯入單戶向量 PDF (.pdf) 設定'}
              </h3>
              <p className="text-[11px] text-[#7A6B5C] truncate max-w-[260px]">
                {pending.fileName}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/80 hover:bg-white flex items-center justify-center text-[#5B5045] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 text-xs text-[#3F362E]">
          {pending.kind === 'dxf' ? (
            <>
              <p className="text-[#6E5B47] leading-relaxed">
                系統將自動解析 CAD 向量線段、配對平行雙牆線轉為<b>實心牆體</b>、偵測 90° 門弧轉為<b>互動門扇</b>，並啟用全圖 1:1 精準鎖點。
              </p>
              <div className="space-y-1.5">
                <label className="block font-bold text-[#2A241F]">
                  選擇此 CAD 檔案的原始繪圖單位
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'auto', label: '自動偵測 (預設 mm)' },
                      { id: 'mm', label: '公釐 (mm・最常見)' },
                      { id: 'cm', label: '公分 (cm)' },
                      { id: 'm', label: '公尺 (m)' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      onClick={() => setDxfUnit(opt.id)}
                      className={`py-2 px-3 rounded-xl border text-left font-bold cursor-pointer transition ${
                        dxfUnit === opt.id
                          ? 'bg-[#2A241F] text-white border-[#2A241F]'
                          : 'bg-white border-[#DDD5C7] text-[#4A4036] hover:bg-[#F3EDE3]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-[#EFEAE0] text-[#5B5045] font-bold cursor-pointer"
                >
                  取消
                </button>
                <button
                  onClick={() => onConfirmDxf(dxfUnit)}
                  className="px-4 py-2 rounded-xl bg-[#2A241F] text-white font-bold hover:opacity-90 cursor-pointer"
                >
                  解析並建立 1:1 向量戶型
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-[#6E5B47] leading-relaxed">
                系統會優先萃取 PDF 內部的<b>純向量線段與文字</b>（自動轉實牆／互動門／精準鎖點）；若偵測為掃描檔，則自動轉為去背墨線圖模式。
              </p>
              <div className="space-y-1.5">
                <label className="block font-bold text-[#2A241F]">
                  選擇 PDF 出圖比例（不確定可匯入後兩點校準）
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { s: 30, label: '1 : 30 (細部圖)' },
                    { s: 50, label: '1 : 50 (室內設計常用)' },
                    { s: 100, label: '1 : 100 (建商平面圖)' },
                    { s: 75, label: '1 : 75 (中型比例)' },
                  ].map((opt) => (
                    <button
                      key={opt.s}
                      onClick={() => setPdfScale(opt.s)}
                      className={`py-2 px-3 rounded-xl border text-left font-bold cursor-pointer transition ${
                        pdfScale === opt.s
                          ? 'bg-[#2A241F] text-white border-[#2A241F]'
                          : 'bg-white border-[#DDD5C7] text-[#4A4036] hover:bg-[#F3EDE3]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-[#F3EDE3] border border-[#E2D6C3] cursor-pointer">
                <input
                  type="checkbox"
                  checked={calibrateAfter}
                  onChange={(e) => setCalibrateAfter(e.target.checked)}
                  className="accent-[#2A241F]"
                />
                <span className="font-semibold text-[#5B452C]">
                  匯入後立即開啟「兩點 1:1 精準校準精靈」
                </span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-[#EFEAE0] text-[#5B5045] font-bold cursor-pointer"
                >
                  取消
                </button>
                <button
                  onClick={() => onConfirmPdf(pdfScale, calibrateAfter)}
                  className="px-4 py-2 rounded-xl bg-[#2A241F] text-white font-bold hover:opacity-90 cursor-pointer"
                >
                  開始萃取向量並匯入
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
