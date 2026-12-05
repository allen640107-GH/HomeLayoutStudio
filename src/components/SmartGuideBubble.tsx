import { useMemo, useState } from 'react';
import { Search, Sparkles, X } from 'lucide-react';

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

export type SmartGuideCommandId =
  | 'import_plan'
  | 'calibrate'
  | 'detect_walls'
  | 'draw_wall'
  | 'place_door_swing'
  | 'place_door_sliding'
  | 'place_door_double'
  | 'place_window'
  | 'magic_floor'
  | 'magic_tile'
  | 'floor_patch'
  | 'wall_cabinet_i'
  | 'wall_cabinet_l'
  | 'curved_cabinet'
  | 'cat_bathroom'
  | 'cat_living'
  | 'cat_bedroom'
  | 'cat_dining'
  | 'cat_cabinet'
  | 'cat_decor'
  | 'cat_appliance'
  | 'measure'
  | 'text'
  | 'style_cad_bw'
  | 'style_studio3d'
  | 'style_modern_luxe'
  | 'style_watercolor'
  | 'view_iso'
  | 'open_export'
  | 'open_help'
  | 'new_project';

interface IntentPlaybook {
  id: string;
  title: string;
  guide: string;
  keywords: string[];
  actions: { label: string; cmd: SmartGuideCommandId; primary?: boolean }[];
}

const INTENT_PLAYBOOKS: IntentPlaybook[] = [
  {
    id: 'bathroom',
    title: '衛浴與乾濕分離配置',
    guide:
      '先用「魔術棒鋪磁磚」鋪好浴室地磚，再點右側「衛浴」圖塊並於畫布點擊放置馬桶、洗手台、浴缸、花灑；「淋浴隔間 (單開門)」門軸鎖於牆面側，點選後可獨立調整「固定玻璃」與「門片寬」！',
    keywords: [
      '浴室',
      '廁所',
      '衛浴',
      '乾濕分離',
      '乾溼分離',
      '馬桶',
      '洗手台',
      '面盆',
      '洗臉盆',
      '浴缸',
      '淋浴',
      '花灑',
      '小便斗',
      '拉門',
      '玻璃隔間',
      '屏風',
      '洗澡',
    ],
    actions: [
      { label: '開啟「衛浴」圖塊庫', cmd: 'cat_bathroom', primary: true },
      { label: '魔術棒鋪磁磚', cmd: 'magic_tile' },
      { label: '手拉分區地坪', cmd: 'floor_patch' },
    ],
  },
  {
    id: 'sliding_door',
    title: '智慧拖拉繪製滑門／單開門／雙開門',
    guide:
      '點「放互動門」選單開、滑門或雙開後，直接在兩道牆間拖拉門洞跨距（或單點快放），起終點會自動鎖牆並於牆短邊置中對齊！放置後還可隨時切換門型、門寬（最大 360cm）與開向。',
    keywords: [
      '滑門',
      '推拉門',
      '拉門',
      '單開門',
      '雙開門',
      '對開門',
      '房門',
      '大門',
      '玄關門',
      '門扇',
      '放門',
      '畫門',
      '陽台門',
      '開門',
    ],
    actions: [
      { label: '放滑門', cmd: 'place_door_sliding', primary: true },
      { label: '放單開門', cmd: 'place_door_swing' },
      { label: '放雙開門', cmd: 'place_door_double' },
    ],
  },
  {
    id: 'window',
    title: '開窗（一般窗／單片玻璃／外推窗）',
    guide:
      '點「放窗戶」可選「一般窗、單片玻璃或外推窗」，沿牆拖拉範圍即自動鎖牆並置中對齊牆短邊！選取後可切換窗型、翻轉外推窗左／右與內／外開，拖曳端點與移動皆自動鎖牆。',
    keywords: ['窗戶', '開窗', '落地窗', '氣密窗', '玻璃窗', '橫拉窗', '畫窗', '採光', '外推窗', '推射窗', '固定窗', '單片玻璃'],
    actions: [{ label: '立即放窗戶', cmd: 'place_window', primary: true }],
  },
  {
    id: 'import_and_wall',
    title: '匯入平面圖、1:1 校準與自動辨識牆線',
    guide:
      '支援 AutoCAD (.dxf)、PDF 與黑白 JPG/PNG 平面圖！匯入圖片後可先「1:1 比例校準」，再按「自動辨識牆線」自動拆出獨立柱體與實牆，或用「畫實牆」手動補牆。',
    keywords: [
      '匯入',
      '上傳',
      '底圖',
      '墨線圖',
      'pdf',
      'dxf',
      'cad',
      '描圖',
      '辨識牆',
      '自動辨識',
      '抓牆',
      '校準',
      '比例',
      '畫牆',
      '隔間牆',
      '柱子',
      '牆壁',
      '牆線',
      '建牆',
    ],
    actions: [
      { label: '匯入圖面', cmd: 'import_plan', primary: true },
      { label: '自動辨識牆線', cmd: 'detect_walls' },
      { label: '畫實牆', cmd: 'draw_wall' },
      { label: '1:1 校準', cmd: 'calibrate' },
    ],
  },
  {
    id: 'floor_material',
    title: '鋪設地板、磁磚分區與材質連動',
    guide:
      '在底圖房間內點一下「鋪木地板」或「鋪磁磚」即可自動填滿多邊形地坪；若是玄關落塵區或獨立分區，點選該地坪切換為「✨ 獨立」，改全室地板就不會被蓋掉，也能「鎖定地坪」防誤點。',
    keywords: [
      '地板',
      '地坪',
      '木地板',
      '磁磚',
      '地磚',
      '落塵區',
      '玄關地磚',
      '石材',
      '大理石',
      '換材質',
      '分割',
      '六角磚',
      '鎖定地坪',
      '分區',
    ],
    actions: [
      { label: '魔術棒鋪木地板', cmd: 'magic_floor', primary: true },
      { label: '魔術棒鋪磁磚', cmd: 'magic_tile' },
      { label: '手拉分區地坪', cmd: 'floor_patch' },
    ],
  },
  {
    id: 'living_room',
    title: '客廳沙發、茶几與電視牆配置',
    guide:
      '從右側「客廳」分類點選 L 型沙發、一字沙發、橢圓／石材茶几、電視櫃、壁掛電視與玄關鞋櫃，再點擊畫布放置！點選沙發可切換「2～5 人座」（坐墊數連動），L 型沙發還能獨立調整「貴妃寬」。',
    keywords: ['客廳', '沙發', '多人沙發', '四人沙發', '五人沙發', '坐墊', '貴妃', 'L型沙發', '茶几', '電視', '壁掛電視', '電視牆', '電視櫃', '鞋櫃', '玄關'],
    actions: [
      { label: '開啟「客廳」圖塊', cmd: 'cat_living', primary: true },
      { label: '開啟「軟裝」地毯燈具', cmd: 'cat_decor' },
    ],
  },
  {
    id: 'bedroom',
    title: '臥室床組、床頭櫃與書桌配置',
    guide:
      '從「臥室」分類拖放雙人床（標準／加大／特大）、單人床、床頭櫃與書桌，再搭配「櫃體」分類的衣櫃或系統牆櫃完成臥室規劃。',
    keywords: ['臥室', '房間', '主臥', '次臥', '雙人床', '單人床', '床', '床頭櫃', '書房', '書桌', '化妝台'],
    actions: [
      { label: '開啟「臥室」圖塊', cmd: 'cat_bedroom', primary: true },
      { label: '開啟「櫃體」衣櫃', cmd: 'cat_cabinet' },
    ],
  },
  {
    id: 'kitchen_dining',
    title: '餐廳餐桌與廚房流理台／中島',
    guide:
      '從「餐廚」分類拖放圓餐桌、長餐桌（可自訂椅數與雙色單椅）、流理台（可調水槽位置與 1~3 口爐）及廚房中島，並可搭配「家電/車」放冰箱與洗衣機。',
    keywords: ['廚房', '餐廳', '餐桌', '餐椅', '中島', '流理台', '廚具', '瓦斯爐', '水槽', '冰箱', '洗衣機', '陽台'],
    actions: [
      { label: '開啟「餐廚」圖塊', cmd: 'cat_dining', primary: true },
      { label: '開啟「家電/車」', cmd: 'cat_appliance' },
    ],
  },
  {
    id: 'cabinets',
    title: '貼牆系統櫃、衣櫥、L 型與圓弧導角櫃',
    guide:
      '用「一字牆櫃」「L 型牆櫃」或「圓弧櫃」沿牆點擊後，櫃體背板會自動切齊所繪線條不吃進牆內！一字櫃預設為系統櫃，建立前後皆可一鍵切換「系統櫃｜衣櫥」。',
    keywords: ['系統櫃', '衣櫃', '衣櫥', '更衣室', '收納櫃', '餐邊櫃', '圓弧櫃', '弧形櫃', 'L型櫃', '鞋櫃', '櫃子', '訂製櫃'],
    actions: [
      { label: '畫一字牆櫃', cmd: 'wall_cabinet_i', primary: true },
      { label: '畫 L 型牆櫃', cmd: 'wall_cabinet_l' },
      { label: '畫圓弧櫃', cmd: 'curved_cabinet' },
      { label: '開「櫃體」圖塊', cmd: 'cat_cabinet' },
    ],
  },
  {
    id: 'decor_lighting',
    title: '地毯、落地燈、桌燈與植栽軟裝',
    guide:
      '在「軟裝」分類可加入矩形／圓形地毯、落地燈、桌燈與琴葉榕、龜背芋、橄欖樹等植栽，讓平面圖更有空間層次感。',
    keywords: ['軟裝', '地毯', '燈', '落地燈', '立燈', '桌燈', '檯燈', '植栽', '盆栽', '植物', '綠植', '裝飾'],
    actions: [{ label: '開啟「軟裝」圖塊庫', cmd: 'cat_decor', primary: true }],
  },
  {
    id: 'cad_bw_style',
    title: '2D 純黑白 CAD 線圖風格（無色塊填充）',
    guide:
      '切換到「📐 黑白」渲染風格，整張圖的地坪、牆體與所有圖塊會立即轉為純白底＋黑白灰階線條，適合給工班核對尺寸或列印施工配置圖！',
    keywords: ['黑白', '線圖', '灰階', '不要顏色', '無材質', '施工圖', '工班', '列印', '白底黑線', '線稿', '風格', '水彩', '沉穩'],
    actions: [
      { label: '切換「📐 黑白線圖」', cmd: 'style_cad_bw', primary: true },
      { label: '暖陽彩平', cmd: 'style_studio3d' },
      { label: '沉穩輕奢', cmd: 'style_modern_luxe' },
      { label: '水彩手繪', cmd: 'style_watercolor' },
    ],
  },
  {
    id: 'view_25d',
    title: '2.5D 立體軸測檢視模式',
    guide:
      '點「🏠 2.5D」可立即以 Low-Poly 立體模型檢視全室空間配置與牆高比例，並支援旋轉視角檢視各角落！',
    keywords: ['3d', '2.5d', '立體', '模型', '軸測', '鳥瞰', '透視', '立體圖'],
    actions: [{ label: '切換「🏠 2.5D 立體」', cmd: 'view_iso', primary: true }],
  },
  {
    id: 'measure_text',
    title: '量測尺寸標註與房間文字標籤',
    guide:
      '用「CAD 標註」點兩端點即可拉出可微調的實測尺寸線；用「加文字」可在畫布放上房間名稱與坪數說明，兩者皆支援複製貼上與字體設定。',
    keywords: ['量距離', '測量', '尺寸', '標註', '尺寸線', '幾公分', '文字', '字體', '房間名稱', '備註', '標籤', '坪數'],
    actions: [
      { label: 'CAD 尺寸標註', cmd: 'measure', primary: true },
      { label: '新增文字標註', cmd: 'text' },
    ],
  },
  {
    id: 'export_save',
    title: '全局無縫牆線預覽、高畫質出圖與存檔',
    guide:
      '點擊「輸出中心」會先提供可縮放拖拉的「全局無縫牆線預覽」（相接牆線自動融合為一體），確認無誤後可下載 2K/4K/6K PNG、分層 SVG 或另存 .pflow 專案檔。',
    keywords: ['輸出', '匯出', '下載', '存檔', '儲存', '圖片', 'png', 'svg', 'ai', '預覽', '融合', '交稿', '完成', '報表', '新專案', '教學', '怎麼用'],
    actions: [
      { label: '開啟輸出與全局預覽', cmd: 'open_export', primary: true },
      { label: '完整操作教學', cmd: 'open_help' },
      { label: '開新空白專案', cmd: 'new_project' },
    ],
  },
];

const QUICK_EXAMPLES = ['浴室乾濕分離', '畫滑門', '黑白出圖', '自動辨識牆'];

function matchIntentPlaybooks(rawQuery: string): IntentPlaybook[] {
  const q = rawQuery.trim().toLowerCase();
  if (!q) return [];

  const scored = INTENT_PLAYBOOKS.map((pb) => {
    let score = 0;
    for (const kw of pb.keywords) {
      const k = kw.toLowerCase();
      if (q.includes(k)) {
        score += 10 + k.length * 2;
      } else if (k.length >= 2 && k.includes(q) && q.length >= 2) {
        score += 6 + q.length;
      } else if (q.length >= 2 && k.length >= 2) {
        // Bigram overlap for colloquial phrases (e.g. "想放個洗手台跟淋浴門")
        for (let i = 0; i < q.length - 1; i++) {
          const bg = q.slice(i, i + 2);
          if (k.includes(bg)) score += 3;
        }
      }
    }
    if (pb.title.toLowerCase().includes(q)) score += 8;
    return { pb, score };
  })
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, 2).map((s) => s.pb);
}

interface Props {
  tip: SmartGuideTip;
  onRunCommand: (cmd: SmartGuideCommandId) => void;
  onDismiss: () => void;
}

/**
 * 智慧操作引導浮動對話框：
 * 1. 依使用者當下進度與工具狀態，即時預測下一步建議
 * 2. 支援白話／口語化文字輸入搜尋，立即提供對應功能引導與一鍵執行按鈕；可隨時關閉。
 */
export function SmartGuideBubble({ tip, onRunCommand, onDismiss }: Props) {
  const [query, setQuery] = useState('');
  const matched = useMemo(() => matchIntentPlaybooks(query), [query]);
  const hasQuery = query.trim().length > 0;

  return (
    <div className="absolute top-3 left-3 z-20 w-[278px] sm:w-[322px] max-w-[calc(100%-1.5rem)] bg-[#FAF8F4]/96 backdrop-blur-md border border-[#D8CEBE] rounded-2xl shadow-lg px-3 py-2.5 text-xs animate-[fadeIn_0.2s_ease-out]">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#8A5A2B]">
          <span className="w-5 h-5 rounded-lg bg-[#2A241F] text-[#F5D9A8] flex items-center justify-center shrink-0">
            <Sparkles className="w-3 h-3" />
          </span>
          <span>{hasQuery ? '智慧需求引導' : tip.badge}</span>
        </div>
        <button
          onClick={onDismiss}
          className="w-5 h-5 rounded-md hover:bg-[#EAE2D5] flex items-center justify-center text-[#7D7165] hover:text-[#2A241F] cursor-pointer shrink-0"
          title="關閉智慧引導提醒（可於左側選項重新開啟）"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Colloquial natural-language search input */}
      <div className="mt-2 relative">
        <Search className="w-3.5 h-3.5 text-[#8A7D6E] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="說出你想做什麼？例：浴室乾濕分離、畫滑門..."
          className="w-full pl-7 pr-6 py-1.5 rounded-xl bg-white border border-[#DED4C5] focus:border-[#246D8A] text-[11px] text-[#2A241F] placeholder:text-[#9A8E80] outline-none"
        />
        {hasQuery && (
          <button
            onClick={() => setQuery('')}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 w-4 h-4 rounded-full hover:bg-[#EFEAE0] flex items-center justify-center text-[#7D7165] cursor-pointer"
            title="清除搜尋"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {hasQuery ? (
        <div className="mt-2 space-y-2 max-h-[240px] overflow-y-auto pr-0.5">
          {matched.length > 0 ? (
            matched.map((pb) => (
              <div
                key={pb.id}
                className="p-2 rounded-xl bg-white/90 border border-[#E5DDD0]"
              >
                <div className="text-[11px] font-bold text-[#246D8A]">
                  {pb.title}
                </div>
                <p className="mt-1 text-[10.5px] text-[#4A4036] leading-relaxed">
                  {pb.guide}
                </p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {pb.actions.map((act) => (
                    <button
                      key={act.label}
                      onClick={() => onRunCommand(act.cmd)}
                      className={`px-2 py-1 rounded-lg text-[10.5px] font-bold cursor-pointer transition ${
                        act.primary
                          ? 'bg-[#2A241F] text-[#FAF7F2] hover:opacity-90'
                          : 'bg-[#EFEAE0] text-[#4A4036] hover:bg-[#E4DCCF]'
                      }`}
                    >
                      {act.label}
                    </button>
                  ))}
                </div>
              </div>
            ))
          ) : (
            <div className="p-2 rounded-xl bg-white/85 border border-[#E5DDD0] text-[11px] text-[#6B5F52] leading-relaxed">
              找不到完全相符的功能，試試輸入更白話的關鍵字（如「浴室」「滑門」「鋪磁磚」「黑白」「畫牆」），或查看完整教學：
              <div className="mt-1.5 flex flex-wrap gap-1">
                <button
                  onClick={() => onRunCommand('open_help')}
                  className="px-2.5 py-1 rounded-lg bg-[#2A241F] text-[#FAF7F2] text-[10.5px] font-bold cursor-pointer"
                >
                  開啟完整操作教學
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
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

          {/* Subtle quick-prompt chips so users immediately see they can type plain requests */}
          <div className="mt-2 pt-1.5 border-t border-[#EAE2D6] flex flex-wrap items-center gap-1">
            <span className="text-[10px] text-[#8E8173]">試試問：</span>
            {QUICK_EXAMPLES.map((ex) => (
              <button
                key={ex}
                onClick={() => setQuery(ex)}
                className="px-1.5 py-0.5 rounded-md bg-[#F2ECE2] hover:bg-[#E7DDD0] text-[10px] text-[#5B4F42] font-medium cursor-pointer"
              >
                {ex}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
