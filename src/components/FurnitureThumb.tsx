import { useEffect, useRef } from 'react';
import type { FurnitureCatalogItem } from '../data/catalog';
import { drawFurnitureLocal } from '../engine/drawFurniture';
import type { RenderStyle } from '../types/plan';

interface Props {
  item: FurnitureCatalogItem;
  styleMode: RenderStyle;
}

export function FurnitureThumb({ item, styleMode }: Props) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = 94;
    const H = 66;
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, W, H);

    // Auto-fit item into thumbnail box with generous breathing room
    const scale = Math.min((W - 22) / item.defaultWidth, (H - 18) / item.defaultDepth);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(scale, scale);
    drawFurnitureLocal(
      ctx,
      {
        type: item.type,
        width: item.defaultWidth,
        depth: item.defaultDepth,
        color: item.defaultColor,
        shadeColor: item.defaultShade,
      },
      styleMode,
      true
    );
    ctx.restore();
  }, [item, styleMode]);

  return <canvas ref={ref} className="w-[94px] h-[66px]" />;
}
