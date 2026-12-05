/**
 * 客戶上傳家配墨線圖處理引擎：
 * 1. 自動去除白色／淺灰紙底，保留銳利建築墨線層（Transparent Ink Extraction）
 * 2. 魔術棒點擊房間空白處（Flood Fill），自動沿墨線偵測房間邊界，建立獨立可換材質的木地板／磁磚分層遮罩！
 */

export async function extractTransparentInk(
  dataUrl: string,
  threshold = 218
): Promise<{
  transparentInkDataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
}> {
  const img = await loadImage(dataUrl);
  const maxDim = 1800;
  const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * scale);
  const h = Math.round(img.naturalHeight * scale);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    const r = d[i];
    const g = d[i + 1];
    const b = d[i + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;

    if (lum >= threshold) {
      // Pure paper background -> fully transparent
      d[i + 3] = 0;
    } else {
      // Architectural ink line -> darken cleanly and preserve anti-aliased alpha
      const darkness = Math.min(1, (threshold - lum) / (threshold * 0.55));
      d[i] = 48;
      d[i + 1] = 42;
      d[i + 2] = 36;
      d[i + 3] = Math.round(darkness * 255);
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return {
    transparentInkDataUrl: canvas.toDataURL('image/png'),
    naturalWidth: w,
    naturalHeight: h,
  };
}

/**
 * 魔術棒分區填色（Flood Fill）：
 * 在原始墨線圖的 (px, py) 像素點執行封閉區域偵測，回傳一張透明遮罩圖，供畫布套用木地板或磁磚材質！
 */
export async function generateMagicZoneMask(
  transparentInkDataUrl: string,
  clickPx: number,
  clickPy: number
): Promise<string | null> {
  const img = await loadImage(transparentInkDataUrl);
  const w = img.naturalWidth;
  const h = img.naturalHeight;

  const sx = Math.floor(clickPx);
  const sy = Math.floor(clickPy);
  if (sx < 0 || sx >= w || sy < 0 || sy >= h) return null;

  // Work at max 900px for instant < 30ms flood fill
  const fScale = Math.min(1, 900 / Math.max(w, h));
  const fw = Math.max(1, Math.round(w * fScale));
  const fh = Math.max(1, Math.round(h * fScale));
  const fx = Math.min(fw - 1, Math.max(0, Math.floor(sx * fScale)));
  const fy = Math.min(fh - 1, Math.max(0, Math.floor(sy * fScale)));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = fw;
  srcCanvas.height = fh;
  const sCtx = srcCanvas.getContext('2d')!;
  sCtx.drawImage(img, 0, 0, fw, fh);
  const srcData = sCtx.getImageData(0, 0, fw, fh).data;

  // Barrier = any pixel with ink alpha > 90
  const isBarrier = (idx: number) => srcData[idx * 4 + 3] > 90;
  if (isBarrier(fy * fw + fx)) return null;

  const visited = new Uint8Array(fw * fh);
  const stack = new Int32Array(fw * fh);
  let top = 0;
  const startIdx = fy * fw + fx;
  visited[startIdx] = 1;
  stack[top++] = startIdx;

  let filledCount = 0;
  while (top > 0) {
    const curr = stack[--top];
    filledCount++;
    const cx = curr % fw;
    const cy = (curr - cx) / fw;

    if (cx > 0) {
      const n = curr - 1;
      if (!visited[n] && !isBarrier(n)) {
        visited[n] = 1;
        stack[top++] = n;
      }
    }
    if (cx + 1 < fw) {
      const n = curr + 1;
      if (!visited[n] && !isBarrier(n)) {
        visited[n] = 1;
        stack[top++] = n;
      }
    }
    if (cy > 0) {
      const n = curr - fw;
      if (!visited[n] && !isBarrier(n)) {
        visited[n] = 1;
        stack[top++] = n;
      }
    }
    if (cy + 1 < fh) {
      const n = curr + fw;
      if (!visited[n] && !isBarrier(n)) {
        visited[n] = 1;
        stack[top++] = n;
      }
    }
  }

  // Avoid accidental full-canvas spill if room boundary is completely open (>85%)
  if (filledCount < 16 || filledCount > fw * fh * 0.85) {
    return null;
  }

  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = fw;
  maskCanvas.height = fh;
  const mCtx = maskCanvas.getContext('2d')!;
  const out = mCtx.createImageData(fw, fh);
  const od = out.data;

  for (let i = 0; i < visited.length; i++) {
    if (visited[i]) {
      const o = i * 4;
      od[o] = 255;
      od[o + 1] = 255;
      od[o + 2] = 255;
      od[o + 3] = 255;
    }
  }
  mCtx.putImageData(out, 0, 0);
  return maskCanvas.toDataURL('image/png');
}

/**
 * 魔術棒多邊形輪廓萃取：
 * 偵測封閉房間後，將邊界像素簡化為乾淨可編輯的多邊形頂點（Point[]），
 * 使用者可直接拖曳節點或於線段中點新增節點以完美貼合任意室內格局！
 */
export async function generateMagicZonePolygon(
  transparentInkDataUrl: string,
  clickPx: number,
  clickPy: number,
  offsetX: number,
  offsetY: number,
  pxPerCm: number
): Promise<{ x: number; y: number; w: number; h: number; points: { x: number; y: number }[] } | null> {
  const img = await loadImage(transparentInkDataUrl);
  const w = img.naturalWidth;
  const h = img.naturalHeight;

  const sx = Math.floor(clickPx);
  const sy = Math.floor(clickPy);
  if (sx < 0 || sx >= w || sy < 0 || sy >= h) return null;

  const fScale = Math.min(1, 700 / Math.max(w, h));
  const fw = Math.max(1, Math.round(w * fScale));
  const fh = Math.max(1, Math.round(h * fScale));
  const fx = Math.min(fw - 1, Math.max(0, Math.floor(sx * fScale)));
  const fy = Math.min(fh - 1, Math.max(0, Math.floor(sy * fScale)));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = fw;
  srcCanvas.height = fh;
  const sCtx = srcCanvas.getContext('2d')!;
  sCtx.drawImage(img, 0, 0, fw, fh);
  const srcData = sCtx.getImageData(0, 0, fw, fh).data;

  const isBarrier = (idx: number) => srcData[idx * 4 + 3] > 90;
  if (isBarrier(fy * fw + fx)) return null;

  const visited = new Uint8Array(fw * fh);
  const stack = new Int32Array(fw * fh);
  let top = 0;
  visited[fy * fw + fx] = 1;
  stack[top++] = fy * fw + fx;

  let filledCount = 0;
  let minX = fw;
  let minY = fh;
  let maxX = 0;
  let maxY = 0;
  let startPx = -1;
  let startPy = -1;

  while (top > 0) {
    const curr = stack[--top];
    filledCount++;
    const cx = curr % fw;
    const cy = (curr - cx) / fw;
    if (cx < minX) minX = cx;
    if (cx > maxX) maxX = cx;
    if (cy < minY) minY = cy;
    if (cy > maxY) maxY = cy;
    if (startPy === -1 || cy < startPy || (cy === startPy && cx < startPx)) {
      startPx = cx;
      startPy = cy;
    }

    if (cx > 0 && !visited[curr - 1] && !isBarrier(curr - 1)) {
      visited[curr - 1] = 1;
      stack[top++] = curr - 1;
    }
    if (cx + 1 < fw && !visited[curr + 1] && !isBarrier(curr + 1)) {
      visited[curr + 1] = 1;
      stack[top++] = curr + 1;
    }
    if (cy > 0 && !visited[curr - fw] && !isBarrier(curr - fw)) {
      visited[curr - fw] = 1;
      stack[top++] = curr - fw;
    }
    if (cy + 1 < fh && !visited[curr + fw] && !isBarrier(curr + fw)) {
      visited[curr + fw] = 1;
      stack[top++] = curr + fw;
    }
  }

  if (filledCount < 16 || filledCount > fw * fh * 0.85) {
    return null;
  }

  const iwCm = w / pxPerCm;
  const ihCm = h / pxPerCm;
  const scaleX = iwCm / fw;
  const scaleY = ihCm / fh;

  // Moore-Neighbor outer boundary tracing (8-connected)
  const dirs = [
    [-1, 0],
    [-1, -1],
    [0, -1],
    [1, -1],
    [1, 0],
    [1, 1],
    [0, 1],
    [-1, 1],
  ];
  const isFilled = (px: number, py: number) =>
    px >= 0 && py >= 0 && px < fw && py < fh && visited[py * fw + px] === 1;

  const contour: { x: number; y: number }[] = [];
  let cx = startPx;
  let cy = startPy;
  let backDir = 0; // entered from left (outside)
  const maxSteps = fw * fh;

  for (let step = 0; step < maxSteps; step++) {
    contour.push({
      x: offsetX + cx * scaleX,
      y: offsetY + cy * scaleY,
    });
    let found = false;
    for (let k = 0; k < 8; k++) {
      const dIdx = (backDir + 1 + k) % 8;
      const nx = cx + dirs[dIdx][0];
      const ny = cy + dirs[dIdx][1];
      if (isFilled(nx, ny)) {
        cx = nx;
        cy = ny;
        backDir = (dIdx + 4) % 8;
        found = true;
        break;
      }
    }
    if (!found || (cx === startPx && cy === startPy && step > 2)) break;
  }

  // Douglas-Peucker simplification to clean architectural polygon vertices
  const perpDist = (
    p: { x: number; y: number },
    a: { x: number; y: number },
    b: { x: number; y: number }
  ) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    if (l2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
    return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
  };

  const dpSimplify = (
    pts: { x: number; y: number }[],
    eps: number
  ): { x: number; y: number }[] => {
    if (pts.length <= 2) return pts;
    let maxD = 0;
    let idx = 0;
    const end = pts.length - 1;
    for (let i = 1; i < end; i++) {
      const d = perpDist(pts[i], pts[0], pts[end]);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > eps) {
      const left = dpSimplify(pts.slice(0, idx + 1), eps);
      const right = dpSimplify(pts.slice(idx), eps);
      return [...left.slice(0, -1), ...right];
    }
    return [pts[0], pts[end]];
  };

  let poly: { x: number; y: number }[] = [];
  if (contour.length >= 4) {
    // Split closed loop at farthest point from start so DP simplifies cleanly
    let farIdx = 0;
    let farDist = 0;
    for (let i = 1; i < contour.length; i++) {
      const d = Math.hypot(contour[i].x - contour[0].x, contour[i].y - contour[0].y);
      if (d > farDist) {
        farDist = d;
        farIdx = i;
      }
    }
    const eps = 8; // 8cm simplification keeps crisp architectural room corners
    const h1 = dpSimplify(contour.slice(0, farIdx + 1), eps);
    const h2 = dpSimplify([...contour.slice(farIdx), contour[0]], eps);
    poly = [...h1.slice(0, -1), ...h2.slice(0, -1)].map((pt) => ({
      x: Math.round(pt.x),
      y: Math.round(pt.y),
    }));
  }

  const bx = Math.round(offsetX + minX * scaleX);
  const by = Math.round(offsetY + minY * scaleY);
  const bw = Math.max(20, Math.round((maxX - minX + 1) * scaleX));
  const bh = Math.max(20, Math.round((maxY - minY + 1) * scaleY));

  if (poly.length < 3 || poly.length > 24) {
    poly = [
      { x: bx, y: by },
      { x: bx + bw, y: by },
      { x: bx + bw, y: by + bh },
      { x: bx, y: by + bh },
    ];
  }

  return { x: bx, y: by, w: bw, h: bh, points: poly };
}

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
