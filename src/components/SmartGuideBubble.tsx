import { Sparkles, X } from 'lucide-react';

export interface SmartGuideAction {
  label: string;
  onClick: () => void;
  primary?: boolean;
}

export interface SmartGuideTip {
  badge: string;
  message: string;
  actions?: SmartGuideAction[];
}

interface Props {
  tip: SmartGuideTip;
  onDismiss: () => void;
}

/**
 * 智慧操作引導浮動對話框：
 * 依使用者當下進度與工具狀態，即時預測下一步建議並提供一鍵快捷操作；可隨時關閉。
 */
export function SmartGuideBubble({ tip, onDismiss }: Props) {
  return (
    <div className="absolute top-3 left-3 z-20 max-w-[265px] sm:max-w-[305px] bg-[#FAF8F4]/95 backdrop-blur-md border border-[#D8CEBE] rounded-2xl shadow-lg px-3 py-2.5 text-xs animate-[fadeIn_0.2s_ease-out]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#8A5A2B]">
          <span className="w-5 h-5 rounded-lg bg-[#2A241F] text-[#F5D9A8] flex items-center justify-center shrink-0">
            <Sparkles className="w-3 h-3" />
          </span>
          <span>{tip.badge}</span>
        </div>
        <button
          onClick={onDismiss}
          className="w-5 h-5 rounded-md hover:bg-[#EAE2D5] flex items-center justify-center text-[#7D7165] hover:text-[#2A241F] cursor-pointer shrink-0"
          title="關閉智慧引導提醒（可於左側選項重新開啟）"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <p className="mt-1.5 text-[11px] text-[#4A4036] leading-relaxed">
        {tip.message}
      </p>

      {tip.actions && tip.actions.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          {tip.actions.map((act) => (
            <button
              key={act.label}
              onClick={act.onClick}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition ${
                act.primary
                  ? 'bg-[#2A241F] text-[#FAF7F2] hover:opacity-90'
                  : 'bg-[#EFEAE0] text-[#4A4036] hover:bg-[#E4DCCF]'
              }`}
            >
              {act.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
