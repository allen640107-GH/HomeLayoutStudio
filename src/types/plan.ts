export type RenderStyle = 'studio3d' | 'watercolor' | 'modern_luxe' | 'cad_bw';
export type ViewMode = 'studio3d' | 'watercolor' | 'modern_luxe' | 'cad_bw' | 'iso';

export type FloorMaterial =
  | 'oak'
  | 'walnut'
  | 'ash'
  | 'gray_wood'
  | 'terrazzo'
  | 'quartz_polished'
  | 'stone_marble'
  | 'stone_travertine'
  | 'stone_slate';
export type TileMaterial = 'marble' | 'slate' | 'travertine' | 'hex' | 'white';
export type SurfaceMaterial = FloorMaterial | TileMaterial;
export type TileGridSize = 30 | 60 | 90 | 120;

export interface RoomFloorZone {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  defaultMaterial: SurfaceMaterial;
}

export interface CustomFloorPatch {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** 可自由編輯的多邊形頂點（支援拖曳節點與線段上新增節點）；若無則自動以 x,y,w,h 四角點取代 */
  points?: Point[];
  material: SurfaceMaterial;
  /** 區分連動身分：floor=跟隨全室主地坪、tile=跟隨廚衛磁磚、independent=獨立分區不受全局影響 */
  zoneKind?: 'floor' | 'tile' | 'independent';
  /** 鎖定後滑鼠點擊穿透，避免編輯家具時誤點地坪 */
  locked?: boolean;
}

export type ToolMode =
  | 'select'
  | 'draw_wall'
  | 'place_door'
  | 'place_window'
  | 'wall_cabinet_i'
  | 'wall_cabinet_l'
  | 'curved_cabinet'
  | 'floor_patch'
  | 'text'
  | 'measure'
  | 'calibrate'
  | 'magic_floor'
  | 'magic_tile';

export type TextFontFamily = 'noto_sans' | 'noto_serif' | 'rounded' | 'mono';

export interface TextAnnotation {
  id: string;
  text: string;
  x: number; // cm
  y: number; // cm
  fontFamily: TextFontFamily;
  fontWeight: 300 | 500 | 700;
  fontSize: number;
  color: string;
}

/** 可編輯、可鎖點的 CAD 尺寸標註線 */
export interface DimensionLineItem {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  offset: number; // perpendicular offset in cm
  customLabel?: string; // 若使用者手動修改參數，顯示此文字
}

export interface SnapGuide {
  axis: 'x' | 'y';
  pos: number;
  from: number;
  to: number;
}

export type FurnitureCategory =
  | 'cabinet'
  | 'living'
  | 'bedroom'
  | 'dining'
  | 'bathroom'
  | 'appliance'
  | 'decor';

export type FurnitureType =
  | 'wardrobe'
  | 'wardrobe_l'
  | 'cabinet'
  | 'cabinet_l'
  | 'shoe_cabinet'
  | 'tv_console'
  | 'tv_wall_mount'
  | 'sofa_i'
  | 'sofa_l'
  | 'bed_double'
  | 'bed_single'
  | 'nightstand'
  | 'fridge'
  | 'washer'
  | 'car'
  | 'dining_set_round'
  | 'dining_set_rect'
  | 'kitchen_counter'
  | 'kitchen_island'
  | 'desk'
  | 'coffee_table'
  | 'coffee_table_stone_rect'
  | 'coffee_table_stone_round'
  | 'coffee_table_oval'
  | 'chair'
  | 'rug_rect'
  | 'rug_round'
  | 'floor_lamp'
  | 'table_lamp'
  | 'plant_fiddle'
  | 'plant_monstera'
  | 'plant_olive'
  | 'plant_palm'
  | 'plant_cactus'
  | 'bath_toilet'
  | 'bath_urinal'
  | 'bath_vanity'
  | 'bath_vanity_double'
  | 'bath_shower_head'
  | 'bath_shower_swing'
  | 'bath_shower_sliding'
  | 'bath_glass_screen'
  | 'bath_tub_rect'
  | 'bath_tub_oval';

export type ZLayer = 'rug' | 'chair' | 'furniture' | 'table' | 'decor';

export interface Point {
  x: number; // cm
  y: number; // cm
}

export interface ArchWall {
  id?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  h3d: number;
  /** 鎖定後滑鼠點擊穿透，避免編輯家具時誤點牆線 */
  locked?: boolean;
}

export interface ArchColumn {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface ArchWindow {
  id?: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  t: number;
  horiz: boolean;
  /** 窗戶型式：sliding=一般橫拉窗（預設）、fixed=單片固定玻璃、awning=外推窗 */
  windowType?: 'sliding' | 'fixed' | 'awning';
  /** 外推窗專用：翻轉內／外開方向 */
  flip?: boolean;
  /** 外推窗專用：翻轉左／右鉸鏈側 */
  flipHinge?: boolean;
}

export interface ArchSlidingDoor {
  x: number;
  y: number;
  w: number;
  t: number;
}

export interface ArchDoor {
  id?: string;
  /** 門片形式：swing=單開門（預設）、sliding=雙片滑門／拉門、double_swing=對開雙開門 */
  doorType?: 'swing' | 'sliding' | 'double_swing';
  hx: number;
  hy: number;
  w: number;
  startDeg: number;
  endDeg: number;
  jambAxis: 'x' | 'y';
  jamb1: number;
  jamb2: number;
  jambPos: number;
  wallT: number;
  entry?: boolean;
  ccw?: boolean;
}

export interface RoomLabel {
  name: string;
  ping: string;
  x: number;
  y: number;
  small?: boolean;
}

export type TableMaterial =
  | 'wood'
  | 'stone'
  | 'glass'
  | 'terrazzo'
  | 'lacquer'
  | 'fabric'
  | 'leather'
  | 'velvet'
  | 'metal';

export interface FurnitureItem {
  id: string;
  type: FurnitureType;
  label: string;
  x: number;
  y: number;
  width: number;
  depth: number;
  height3d: number;
  rotation: number;
  color: string;
  shadeColor: string;
  flipX?: boolean;
  flipY?: boolean;
  zLayer: ZLayer;
  /** 餐桌專用：手動椅數（未設定則依尺寸自動計算，且自動受限於不重疊上限） */
  chairCount?: number;
  /** 餐桌專用：搭配單椅的坐墊材質（布面 / 真皮 / 實木） */
  chairMaterial?: 'fabric' | 'leather' | 'wood';
  /** 餐桌單椅／獨立單椅：配色模式（single=單色一體 / dual=椅背椅墊雙色） */
  chairColorMode?: 'single' | 'dual';
  /** 餐桌單椅：椅墊色（獨立單椅使用 color） */
  chairSeatColor?: string;
  /** 餐桌單椅／獨立單椅：椅背色（雙色模式生效） */
  chairBackColor?: string;
  /** 通用合理材質（依各類家具物理特性動態開放對應材質） */
  tableMaterial?: TableMaterial;
  /** 廚具流理台／中島專用：洗碗槽位置 */
  sinkPos?: 'left' | 'center' | 'right' | 'none';
  /** 廚具流理台／中島專用：瓦斯爐／IH 爐口數 (0=無, 1=單口, 2=雙口, 3=三口) */
  stoveBurners?: 0 | 1 | 2 | 3;
  /** 淋浴玻璃隔間專用：獨立玻璃單開門寬度 (cm)，固定隔間玻璃寬 = width - doorWidth */
  doorWidth?: number;
  /** 沙發專用：手動指定座位／坐墊數 (2~6 人座；未設定則依寬度自動推算) */
  sofaSeats?: number;
  /** L 型沙發專用：L 型短邊（貴妃椅）寬度 (cm) */
  chaiseWidth?: number;
}

export interface CurvedCabinetItem {
  id: string;
  label: string;
  kind?: 'cabinet' | 'wardrobe';
  points: Point[];
  depth: number;
  cornerRadius: number;
  color: string;
  shadeColor: string;
}

export interface CadVectorSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  layer?: string;
}

export interface CadVectorUnderlay {
  sourceName: string;
  sourceType: 'dxf' | 'pdf';
  segments: CadVectorSegment[];
  snapPoints: Point[];
  layers: string[];
  hiddenLayers: string[];
  opacity: number;
  visible: boolean;
}

export interface CustomInkLayer {
  originalDataUrl: string;
  transparentInkDataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  pxPerCm: number;
  offsetX: number;
  offsetY: number;
  opacity: number;
  zoneMasks: {
    id: string;
    surface: 'wood' | 'tile';
    maskDataUrl: string;
  }[];
}

export interface UnitPreset {
  id: string;
  projectId: string;
  code: string;
  name: string;
  subtitle: string;
  pingSummary: string;
  W: number;
  H: number;
  interior: { x: number; y: number; w: number; h: number };
  balcony?: { x: number; y: number; w: number; h: number };
  roomZones: RoomFloorZone[];
  tiles: { x: number; y: number; w: number; h: number }[];
  walls: ArchWall[];
  columns: ArchColumn[];
  shafts: ArchColumn[];
  windows: ArchWindow[];
  slidingDoor?: ArchSlidingDoor;
  doors: ArchDoor[];
  labels: RoomLabel[];
  dims: [number, number, number, number, string, number][];
  sampleFurniture: FurnitureItem[];
  sampleCurvedCabinets: CurvedCabinetItem[];
}

export interface ClearanceWarning {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  distanceCm: number;
  label: string;
}

export interface HistoryState {
  furniture: FurnitureItem[];
  curvedCabinets: CurvedCabinetItem[];
  textAnnotations: TextAnnotation[];
  dimLines: DimensionLineItem[];
  doors: ArchDoor[];
  walls?: ArchWall[];
  windows?: ArchWindow[];
  customPatches?: CustomFloorPatch[];
}

/** 專屬軟體專案檔格式 (.atplan) */
export interface AtelierProjectFile {
  format: 'AtelierPlan Project File';
  version: '1.0';
  savedAt: string;
  projectName: string;
  unitId: string;
  units?: UnitPreset[];
  floorMat: FloorMaterial;
  tileMat: TileMaterial;
  floorGridSize?: TileGridSize;
  tileGridSize?: TileGridSize;
  roomMaterials: Record<string, SurfaceMaterial>;
  customPatches: CustomFloorPatch[];
  furniture: FurnitureItem[];
  curvedCabinets: CurvedCabinetItem[];
  textAnnotations: TextAnnotation[];
  dimLines: DimensionLineItem[];
  doors: ArchDoor[];
  customInk: CustomInkLayer | null;
  vectorUnderlay?: CadVectorUnderlay | null;
}
