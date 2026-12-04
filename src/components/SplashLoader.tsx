import { useEffect, useState } from 'react';
import { StudioLogo } from './StudioLogo';

interface Props {
  onDone: () => void;
}

const STAGES = [
  { at: 0, text: '初始化 CNS 1:1 建築座標引擎...' },
  { at: 32, text: '載入木紋、天然石材與水彩著色器...' },
  { at: 66, text: '準備全系列家具與系統櫃圖塊庫...' },
  { at: 92, text: 'PlanFlow Studio 工作台就緒' },
];

export function SplashLoader({ onDone }: Props) {
  const [progress, setProgress] = useState(0);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    const start = performance.now();
    const duration = 1280; // 1.28s sleek studio boot animation
    let raf = 0;

    const tick = (now: number) => {
      const elapsed = now - start;
      const t = Math.min(1, elapsed / duration);
      // Smooth easeOutCubic curve
      const eased = 1 - Math.pow(1 - t, 3);
      setProgress(Math.round(eased * 100));

      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setTimeout(() => {
          setFading(true);
          setTimeout(onDone, 360);
        }, 160);
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [onDone]);

  const stageLabel =
    [...STAGES].reverse().find((s) => progress >= s.at)?.text || STAGES[0].text;

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[#F6F3EC] transition-all duration-350 ${
        fading ? 'opacity-0 scale-[1.02] pointer-events-none' : 'opacity-100 scale-100'
      }`}
      style={{
        backgroundImage:
          'radial-gradient(rgba(130, 116, 98, 0.16) 1.1px, transparent 1.1px)',
        backgroundSize: '22px 22px',
      }}
    >
      <div className="flex flex-col items-center px-6 w-full max-w-sm">
        {/* Animated Architectural Logo with Subtle Glow */}
        <div className="relative mb-5">
          <div className="absolute -inset-3 rounded-3xl bg-[#D4AE7E]/25 blur-xl animate-pulse" />
          <StudioLogo
            animated
            className="relative w-20 h-20 drop-shadow-md"
          />
        </div>

        {/* Brand Wordmark */}
        <h1 className="text-2xl font-bold tracking-tight text-[#26201B]">
          PlanFlow <span className="font-medium text-[#8C6438]">Studio</span>
        </h1>
        <p className="text-xs font-medium tracking-[0.16em] text-[#7D6E5F] mt-1">
          1:1 彩色空間配置工作台
        </p>

        {/* Architectural Ruler Dynamic Progress Bar */}
        <div className="w-full mt-7">
          <div className="flex items-end justify-between text-[11px] mb-1.5">
            <span className="text-[#6E6052] font-medium">{stageLabel}</span>
            <span className="font-mono font-bold text-[#2A241F] tabular-nums">
              {progress}%
            </span>
          </div>

          <div className="relative h-2.5 w-full rounded-full bg-[#E6DFD3] border border-[#D8CEBE] overflow-hidden shadow-inner">
            {/* Progress Fill with Shimmer */}
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#2A241F] via-[#7A5630] to-[#CFA676] transition-[width] duration-75 relative overflow-hidden"
              style={{ width: `${progress}%` }}
            >
              <div className="pf-shimmer absolute inset-0" />
            </div>
          </div>

          {/* Subtle Architectural Ruler Ticks Below Bar */}
          <div className="flex justify-between items-start px-0.5 mt-1.5 opacity-45">
            {Array.from({ length: 11 }).map((_, idx) => (
              <div key={idx} className="flex flex-col items-center">
                <div
                  className={`w-px bg-[#6E6052] ${
                    idx % 5 === 0 ? 'h-2' : 'h-1'
                  }`}
                />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
