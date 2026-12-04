import {
  Clipboard,
  Download,
  HelpCircle,
  Layers,
  MousePointer2,
  Paintbrush,
  Ruler,
  Spline,
  X,
} from 'lucide-react';

interface Props {
  onClose: () => void;
}

const GUIDE_SECTIONS = [
  {
    icon: MousePointer2,
    title: '1. 畫布瀏覽、家具拖曳與自動貼牆',
    items: [
      '滾輪可自由縮放畫布，按住空白處拖曳可平移畫面，雙擊畫布即可一鍵置中。',
      '點選右側圖塊庫即可放入家具；拖曳靠近牆面 22 cm 內會自動精準貼齊牆線並顯示青綠色導引線。',
      '選中物件後可於下方卡片自由輸入長寬 (cm)、360° 旋轉、鏡射、切換合理材質與配色。',
    ],
  },
  {
    icon: Clipboard,
    title: '2. 複製貼上與常用快捷鍵',
    items: [
      '選中任何已調好尺寸與材質的家具、系統櫃或文字，按 Ctrl+C（或點「複製」），再按 Ctrl+V（或點「貼上」）即可重複放置，免重新設定。',
      '快捷鍵：Ctrl+Z 復原上一步、Delete / Backspace 刪除選取物件、Esc 取消目前工具。',
    ],
  },
  {
    icon: Ruler,
    title: '3. CAD 端點鎖點量尺與互動門扇',
    items: [
      '切換「CAD 量尺」後靠近牆角或物件四角會出現橘金色鎖點方框，點兩點即可建立永久尺寸線。',
      '點選已建立的尺寸線，可拖曳兩端白色圓點重新鎖點（公分數即時同步），也可手動改寫顯示文字。',
      '直接點擊平面圖上的門扇，可於下方切換「左開／右開」、「內推／外開」與修改門寬。',
    ],
  },
  {
    icon: Spline,
    title: '4. 鎖牆一字櫃、L 型櫃與圓弧邊櫃',
    items: [
      '「鎖牆一字櫃」點兩端點、「鎖牆 L 型櫃」點三點（起點→轉角→終點）即可沿牆精準生成系統櫃。',
      '「圓弧邊櫃」可點多段折線，完成後可自由調整深度與轉角弧度（弧度設為 0 即為銳利直角）。',
    ],
  },
  {
    icon: Paintbrush,
    title: '5. 全室與分區地板材質（木紋／石材／拋光石英磚）',
    items: [
      '頂部選單可切換全室地坪（木地板、拋光石英磚、大理石、洞石、磨石子）並選擇 30×30～120×120 cm 磚縫分割。',
      '點左側「分區地板／磁磚／石材」後，單點任一房間可獨立換色，拖曳拉框可新增玄關落塵區等特定區塊。',
    ],
  },
  {
    icon: Layers,
    title: '6. 上傳客戶墨線圖去背分層',
    items: [
      '點左側「上傳墨線圖去背」匯入黑白平面圖，系統自動去白底轉為透明墨線層。',
      '搭配「兩點校準」輸入已知牆長對齊 1:1 比例，再用「魔術棒」點選封閉房間空白處即可建立可換材質的地板分層。',
    ],
  },
  {
    icon: Download,
    title: '7. 專屬專案存檔 (.pflow) 與專業匯出',
    items: [
      '左上角「檔案」可建立空白專案、開啟本機 .pflow 舊檔或儲存專案；有未存檔異動時關閉網頁會自動跳出防遺失提醒。',
      '右上角「匯出」支援 2K～6K 印刷級高畫質 PNG、Adobe Illustrator 6 層純向量 SVG，以及家具尺寸台尺清單 CSV。',
    ],
  },
];

export function HelpModal({ onClose }: Props) {
  return (
    <div
      className="fixed inset-0 z-50 bg-[#1E1915]/40 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#FAF8F4]/95 backdrop-blur-xl border border-[#DDD5C7] rounded-3xl shadow-2xl max-w-2xl w-full max-h-[84dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E5DDD0] bg-gradient-to-r from-[#FAF8F4] to-[#F3EDE3] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#2A241F] text-[#F5E2C8] flex items-center justify-center">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#26201B]">
                PlanFlow Studio 基本使用教學
              </h2>
              <p className="text-xs text-[#7D7165]">
                1 分鐘快速掌握 1:1 彩色家配圖與 2.5D 模型屋操作技巧
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/80 hover:bg-[#EAE2D5] border border-[#DFD6C7] flex items-center justify-center text-[#4A4036] cursor-pointer"
            title="關閉教學視窗"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Guide Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-3 studio-scroll">
          {GUIDE_SECTIONS.map((sec) => {
            const Icon = sec.icon;
            return (
              <div
                key={sec.title}
                className="p-3.5 rounded-2xl bg-white border border-[#E6DFD3] space-y-1.5"
              >
                <div className="flex items-center gap-2 text-xs font-bold text-[#2A241F]">
                  <span className="w-6 h-6 rounded-lg bg-[#F3EDE3] text-[#8A5A2B] flex items-center justify-center shrink-0">
                    <Icon className="w-3.5 h-3.5" />
                  </span>
                  <span>{sec.title}</span>
                </div>
                <ul className="pl-8 space-y-1 text-[11.5px] text-[#5B5045] leading-relaxed list-disc">
                  {sec.items.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 border-t border-[#E5DDD0] bg-[#F5F1E9] flex items-center justify-between text-xs shrink-0">
          <span className="text-[#7D7165]">
            提示：點擊右上角「2.5D」可隨時切換立體貼圖模型屋並四向旋轉
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-[#2A241F] text-[#FAF7F2] font-bold hover:opacity-90 cursor-pointer"
          >
            我知道了
          </button>
        </div>
      </div>
    </div>
  );
}
