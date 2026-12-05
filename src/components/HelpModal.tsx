import {
  Box,
  Clipboard,
  Download,
  FileCode2,
  HelpCircle,
  Lock,
  MousePointer2,
  Paintbrush,
  Ruler,
  Smartphone,
  X,
} from 'lucide-react';
import { useState } from 'react';

interface Props {
  onClose: () => void;
}

type GuideTab = 'all' | 'basic' | 'import' | 'floor_export';

const GUIDE_SECTIONS: {
  id: string;
  tab: Exclude<GuideTab, 'all'>;
  icon: typeof MousePointer2;
  title: string;
  items: string[];
}[] = [
  {
    id: 'canvas',
    tab: 'basic',
    icon: MousePointer2,
    title: '1. 畫布操作、點選放置圖塊與完整衛浴圖庫',
    items: [
      '電腦版：滑鼠滾輪以游標為中心縮放、拖曳空白處平移、雙擊空白處一鍵置中。',
      '點選放置圖塊：在右側圖塊庫點選任一家具／衛浴圖塊後，游標會帶著 1:1 半透明預覽，直接點擊畫布目標位置才落地創建（不覆蓋圖紙中央既有物件，按 Esc 取消）。',
      '內含完整「衛浴」分類（單／雙槽洗手台、馬桶、小便斗、花灑、一字型牆軸單開門／滑門淋浴隔間、玻璃屏風、矩形與蛋形浴缸）；淋浴單開門可獨立調整「固定玻璃」與「門片寬」。',
      '點選物件後於底部浮動列可自由修改寬深 (cm)、360° 旋轉、鏡射、切換合理材質與配色；沙發支援「2～5 人座」坐墊分割與 L 型「貴妃寬」調整，靠近牆面 22 cm 自動貼牆吸附。',
    ],
  },
  {
    id: 'touch',
    tab: 'basic',
    icon: Smartphone,
    title: '2. 觸控手勢、全物件複製貼上與白話智慧引導',
    items: [
      '觸控手勢：雙指捏合焦點縮放、雙指／單指順滑平移、單指雙擊空白處還原置中；上方選單列空間不足時支援左右滑動不漏功能。',
      '全物件複製貼上：畫布上所有 8 類物件（家具、系統櫃、自建牆線、地坪圖塊、門扇、窗戶、尺寸線、文字）皆支援 Ctrl+C / Ctrl+V 與底部「複製／貼上」按鈕。',
      '左上角智慧引導支援白話口語搜尋（如輸入「浴室乾濕分離」「畫滑門」「黑白出圖」），會即時給出步驟與一鍵執行按鈕；不需要時可按 × 關閉。',
    ],
  },
  {
    id: 'cad_measure',
    tab: 'basic',
    icon: Ruler,
    title: '3. CAD 鎖點量尺、貼牆系統櫃與文字編輯',
    items: [
      '「CAD 量尺」靠近牆角或物件端點自動鎖定；選取尺寸線後可拖曳兩端圓點重鎖位置（公分數即時重算）或自訂文字。',
      '「鎖牆一字櫃 / L 型櫃 / 圓弧邊櫃」沿牆點擊後，櫃體靠牆背板會自動切齊所繪線條不吃進牆內；一字櫃預設為系統櫃，建立前後皆可一鍵切換「系統櫃｜衣櫥」。',
      '圖面上所有文字（包含範例房間名稱）皆可直接點選拖曳、修改字體／粗細／顏色或按 Delete 刪除。',
    ],
  },
  {
    id: 'import_cad',
    tab: 'import',
    icon: FileCode2,
    title: '4. 匯入 CAD (.dxf)、向量 PDF、黑白圖與柱牆自動辨識',
    items: [
      '開新空白專案會建立完全乾淨的專屬戶型清單（不混入範例戶型）；隨時可從啟動中心重看範例。',
      '點左側「匯入 DXF / PDF / 圖檔」：.dxf 與向量 .pdf 可自動配對平行雙線轉實牆、偵測 90° 門弧轉互動門、保留端點鎖點與圖層開關。',
      '黑白點陣圖去白底並「1:1 校準」後，按「自動偵測牆體＆鎖點」會自動分離獨立柱子／轉角柱／厚牆塊，並與鄰近正常牆線乾淨裁切相接、絕不堆疊。',
    ],
  },
  {
    id: 'arch_lock',
    tab: 'import',
    icon: Lock,
    title: '5. 智慧拖拉門窗（多型式切換）與防誤觸鎖定',
    items: [
      '「放互動門」支援「單開｜滑門｜雙開」（透明單片滑門露地坪、門框與門片等寬切齊）；可直接拖拉門洞跨距自動鎖兩側牆面並置中對齊牆短邊，單點亦可快速放置。',
      '「放窗戶」支援「一般窗（雙軌橫拉）｜單片固定玻璃｜外推窗（CNS 90° 圓弧＋左／右開與內／外開）」；拖拉創建與調端點皆自動鎖鄰近牆線，移動時自動對齊牆心與牆中點。',
      '「畫實牆 (12/15/20cm)」調好後可點「鎖定牆線」或左側「自建牆線 → 全部鎖定」，編輯家具時絕不再誤點牆體。',
    ],
  },
  {
    id: 'floor',
    tab: 'floor_export',
    icon: Paintbrush,
    title: '6. 多邊形地坪節點編輯、三種連動身分與雙磚縫分割',
    items: [
      '「魔術填木紋 / 磁磚」與「分區地板」皆可拖曳白點調整範圍、點擊邊線綠色「＋」新增節點，調好後按「鎖定地坪」防誤觸（左側清單可隨時解鎖或刪除）。',
      '智能連動身分：🏠 主地坪（跟隨全局主地坪）、🚿 廚衛（跟隨全局廚衛磁磚）、✨ 獨立分區（不受全局覆蓋），可於底部列一鍵切換。',
      '左側「全室主地坪」與「廚衛／陽台磁磚」各自擁有獨立的 30×30～120×120 cm 磚縫分割設定，地坪圖層永遠位於最底層。',
    ],
  },
  {
    id: 'styles_25d',
    tab: 'floor_export',
    icon: Box,
    title: '7. 五大渲染風格（含 2D 黑白線圖）、陰影開關與 2.5D',
    items: [
      '頂部可即時切換「☀️ 暖陽」、「🖤 沉穩（現代輕奢純白底圖）」、「🎨 水彩」、「📐 黑白（2D 純黑白灰階 CAD 線圖，無材質色塊填充）」與「🏠 2.5D 立體模型屋」。',
      '左側下方「顯示立體陰影」可一鍵開關牆線與全家具立體投影，並同步套用於高畫質 PNG 輸出。',
    ],
  },
  {
    id: 'export',
    tab: 'floor_export',
    icon: Download,
    title: '8. 全局無縫融合預覽、專案存檔 (.pflow) 與專業匯出',
    items: [
      '點右上角「匯出」會先顯示「全局成品預覽」，相接牆線自動無縫融合為一體（無塊狀接縫），電腦／平板／手機皆可即時縮放拖拉檢查細節。',
      '支援 2K～6K (300 DPI) 高畫質 PNG、Adobe Illustrator 6 層向量 SVG、尺寸台尺清單 CSV，以及左上角「檔案」儲存 .pflow 專案檔。',
    ],
  },
];

export function HelpModal({ onClose }: Props) {
  const [tab, setTab] = useState<GuideTab>('all');

  const visibleSections =
    tab === 'all'
      ? GUIDE_SECTIONS
      : GUIDE_SECTIONS.filter((s) => s.tab === tab);

  return (
    <div
      className="fixed inset-0 z-50 bg-[#1E1915]/45 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-[#FAF8F4]/98 backdrop-blur-xl border border-[#DDD5C7] rounded-3xl shadow-2xl max-w-2xl w-full max-h-[86dvh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E5DDD0] bg-gradient-to-r from-[#FAF8F4] to-[#F3EDE3] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#2A241F] text-[#F5E2C8] flex items-center justify-center shrink-0">
              <HelpCircle className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-[#26201B]">
                PlanFlow Studio 完整操作指南
              </h2>
              <p className="text-xs text-[#7D7165]">
                從匯入 CAD／PDF／圖片、地坪節點編輯到 2.5D 與 6K 成品輸出
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-xl bg-white/80 hover:bg-[#EAE2D5] border border-[#DFD6C7] flex items-center justify-center text-[#4A4036] cursor-pointer shrink-0"
            title="關閉教學視窗"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Category Filter Tabs */}
        <div className="px-5 pt-3 pb-1 flex flex-wrap gap-1.5 shrink-0">
          {(
            [
              { id: 'all', label: '全部教學 (8)' },
              { id: 'basic', label: '基礎與手勢' },
              { id: 'import', label: 'CAD / PDF 匯入與牆門' },
              { id: 'floor_export', label: '地坪節點、2.5D 與匯出' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3 py-1 rounded-xl text-xs font-bold cursor-pointer transition ${
                tab === t.id
                  ? 'bg-[#2A241F] text-[#FAF7F2]'
                  : 'bg-[#EFEAE0] text-[#5B5045] hover:bg-[#E5DDD0]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Guide Content */}
        <div className="flex-1 overflow-y-auto p-5 pt-3 space-y-3 studio-scroll">
          {visibleSections.map((sec) => {
            const Icon = sec.icon;
            return (
              <div
                key={sec.id}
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
        <div className="px-5 py-3 border-t border-[#E5DDD0] bg-[#F5F1E9] flex items-center justify-between gap-2 text-xs shrink-0">
          <span className="text-[#7D7165] flex items-center gap-1.5 truncate">
            <Clipboard className="w-3.5 h-3.5 shrink-0 text-[#8A5A2B]" />
            <span>編輯進度會自動暫存於瀏覽器，重要專案建議存為 .pflow 檔</span>
          </span>
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-[#2A241F] text-[#FAF7F2] font-bold hover:opacity-90 cursor-pointer shrink-0"
          >
            開始設計
          </button>
        </div>
      </div>
    </div>
  );
}
