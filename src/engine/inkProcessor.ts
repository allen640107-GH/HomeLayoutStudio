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

export function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}
