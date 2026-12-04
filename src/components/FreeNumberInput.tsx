import { useEffect, useState } from 'react';

interface Props {
  value: number;
  min?: number;
  max?: number;
  onCommit: (next: number) => void;
  className?: string;
}

/**
 * 允許使用者完全刪除數字、自由輸入 0~需求數字的數值輸入框（不再鎖死彈回！）
 */
export function FreeNumberInput({
  value,
  min = 0,
  max = 9999,
  onCommit,
  className = '',
}: Props) {
  const [raw, setRaw] = useState<string>(String(Math.round(value)));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setRaw(String(Math.round(value)));
    }
  }, [value, focused]);

  const commit = (text: string) => {
    const trimmed = text.trim();
    if (trimmed === '') {
      onCommit(min);
      setRaw(String(min));
      return;
    }
    const num = Number(trimmed);
    if (!Number.isNaN(num)) {
      const clamped = Math.max(min, Math.min(max, num));
      onCommit(clamped);
      setRaw(String(Math.round(clamped)));
    } else {
      setRaw(String(Math.round(value)));
    }
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      value={raw}
      onFocus={(e) => {
        setFocused(true);
        e.target.select();
      }}
      onChange={(e) => {
        const v = e.target.value;
        // Allow empty string or digits / decimal while typing freely!
        if (/^\d*\.?\d*$/.test(v)) {
          setRaw(v);
          if (v !== '') {
            const num = Number(v);
            if (!Number.isNaN(num) && num >= min && num <= max) {
              onCommit(num);
            }
          }
        }
      }}
      onBlur={() => {
        setFocused(false);
        commit(raw);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          (e.target as HTMLInputElement).blur();
        }
      }}
      className={className}
    />
  );
}
