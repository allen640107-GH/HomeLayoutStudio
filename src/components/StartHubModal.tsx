import {
  FilePlus2,
  FolderOpen,
  History,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { StudioLogo } from './StudioLogo';

interface DraftSummary {
  projectName: string;
  savedAt: string;
}

interface Props {
  draft: DraftSummary | null;
  onRestoreDraft: () => void;
  onNewBlank: () => void;
  onUploadInk: () => void;
  onOpenProjectFile: () => void;
  onOpenSample: (unitId: 'A1' | 'B2') => void;
  onClose: () => void;
}

export function StartHubModal({
  draft,
  onRestoreDraft,
  onNewBlank,
  onUploadInk,
  onOpenProjectFile,
  onOpenSample,
  onClose,
}: Props) {
  const formatTime = (iso: string) => {
    try {
      const d = new Date(iso);
      return d.toLocaleString('zh-TW', {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#231D18]/28 backdrop-blur-[6px] flex items-center justify-center p-4">
      <div className="relative bg-[#FAF8F4]/86 backdrop-blur-xl border border-white/70 ring-1 ring-[#D8CEBE]/80 rounded-3xl shadow-2xl max-w-xl w-full overflow-hidden">
        {/* Subtle Translucent Architectural Blueprint Watermark Texture */}
        <svg
          className="pointer-events-none absolute -right-10 -bottom-10 w-64 h-64 opacity-[0.07]"
          viewBox="0 0 200 200"
          fill="none"
        >
          <rect x="20" y="20" width="160" height="160" stroke="#4A3D30" strokeWidth="2" />
          <line x1="20" y1="95" x2="180" y2="95" stroke="#4A3D30" strokeWidth="1.5" />
          <line x1="105" y1="20" x2="105" y2="180" stroke="#4A3D30" strokeWidth="1.5" />
          <path d="M105 95 A45 45 0 0 1 150 140" stroke="#4A3D30" strokeWidth="1.4" strokeDasharray="5 4" />
          <circle cx="62" cy="58" r="22" stroke="#4A3D30" strokeWidth="1.2" />
        </svg>

        {/* Header */}
        <div className="relative px-6 py-5 border-b border-[#E5DDD0]/80 flex items-center justify-between bg-gradient-to-r from-white/65 to-[#F3EDE3]/65">
          <div className="flex items-center gap-3">
            <StudioLogo sheen className="w-11 h-11 shadow-sm" />
            <div>
              <h2 className="text-lg font-bold tracking-tight text-[#26201B]">
                PlanFlow <span className="font-medium text-[#8C6438]">Studio</span>
              </h2>
              <p className="text-xs text-[#7D7165]">
                請選擇開始方式，建立您的 1:1 專屬空間配置專案
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl hover:bg-[#E7DFD2] flex items-center justify-center text-[#5B5045] cursor-pointer"
            title="直接進入畫布"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="relative p-6 space-y-4">
          {/* Auto-Saved Draft Recovery Banner */}
          {draft && (
            <button
              onClick={onRestoreDraft}
              className="w-full p-3.5 rounded-2xl bg-[#EFE5D7] border border-[#CEB89B] hover:bg-[#E8DBC7] flex items-center justify-between gap-3 text-left transition cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-[#2A241F] text-[#F5E2C8] flex items-center justify-center shrink-0">
                  <History className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#2A241F] truncate">
                    繼續上次未存檔進度：{draft.projectName}
                  </div>
                  <div className="text-[11px] text-[#6E563B]">
                    自動暫存於 {formatTime(draft.savedAt)}・點此立即還原
                  </div>
                </div>
              </div>
              <span className="shrink-0 px-2.5 py-1 rounded-lg bg-[#2A241F] text-[#FAF7F2] text-[11px] font-bold">
                立即恢復
              </span>
            </button>
          )}

          {/* Primary 3 Action Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              onClick={onNewBlank}
              className="p-4 rounded-2xl bg-white/75 backdrop-blur-sm border border-[#E2DACB] hover:bg-white hover:border-[#A8865C] hover:shadow-md flex flex-col items-start gap-2 text-left transition cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-[#F5EFE6] text-[#8A5A2B] flex items-center justify-center">
                <FilePlus2 className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-[#26201B]">
                  建立空白專案
                </div>
                <div className="text-[11px] text-[#7D7165] mt-0.5 leading-snug">
                  從空白 1:1 畫布開始自由配置
                </div>
              </div>
            </button>

            <button
              onClick={onUploadInk}
              className="p-4 rounded-2xl bg-white/75 backdrop-blur-sm border border-[#E2DACB] hover:bg-white hover:border-[#A8865C] hover:shadow-md flex flex-col items-start gap-2 text-left transition cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-[#EFE5D7] text-[#6E4922] flex items-center justify-center">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-[#26201B]">
                  上傳客戶墨線圖
                </div>
                <div className="text-[11px] text-[#7D7165] mt-0.5 leading-snug">
                  自動去白底分層＋魔術棒填地板
                </div>
              </div>
            </button>

            <button
              onClick={onOpenProjectFile}
              className="p-4 rounded-2xl bg-white/75 backdrop-blur-sm border border-[#E2DACB] hover:bg-white hover:border-[#246D8A] hover:shadow-md flex flex-col items-start gap-2 text-left transition cursor-pointer"
            >
              <div className="w-9 h-9 rounded-xl bg-[#E7EFF3] text-[#246D8A] flex items-center justify-center">
                <FolderOpen className="w-5 h-5" />
              </div>
              <div>
                <div className="text-xs font-bold text-[#26201B]">
                  開啟本機舊檔
                </div>
                <div className="text-[11px] text-[#7D7165] mt-0.5 leading-snug">
                  讀取 .pflow 專案檔繼續編輯
                </div>
              </div>
            </button>
          </div>

          {/* Sample Showcase Strip (Optional) */}
          <div className="pt-3 border-t border-[#E6DFD3]">
            <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#85786A] mb-2">
              <Sparkles className="w-3.5 h-3.5 text-[#A0703B]" />
              或快速體驗內建台灣示範格局（不影響自訂專案）
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <button
                onClick={() => onOpenSample('A1')}
                className="px-3.5 py-2.5 rounded-xl bg-[#F3EDE3] hover:bg-[#EAE1D2] border border-[#E2D8C8] text-left cursor-pointer transition"
              >
                <div className="text-xs font-bold text-[#2A241F]">
                  A1 戶・晴光 22 坪 (2房1廳1衛)
                </div>
                <div className="text-[10px] text-[#7A6D5F]">
                  含景觀陽台、開放客餐廳、2.5D 模型屋預覽
                </div>
              </button>
              <button
                onClick={() => onOpenSample('B2')}
                className="px-3.5 py-2.5 rounded-xl bg-[#F3EDE3] hover:bg-[#EAE1D2] border border-[#E2D8C8] text-left cursor-pointer transition"
              >
                <div className="text-xs font-bold text-[#2A241F]">
                  B2 戶・森居 30 坪 (3房2廳2衛)
                </div>
                <div className="text-[10px] text-[#7A6D5F]">
                  雙衛家庭大空間、主臥套房＋彈性書房
                </div>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
