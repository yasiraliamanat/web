import { useEffect, useRef } from 'react';

interface AdSlotProps {
  position: 'top' | 'middle' | 'bottom';
}

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

export function AdPlaceholder({ position }: AdSlotProps) {
  const pushedRef = useRef(false);

  useEffect(() => {
    if (pushedRef.current) return;
    pushedRef.current = true;
    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
    } catch {
      // AdSense script not loaded yet or blocked in local preview
    }
  }, []);

  const label =
    position === 'top'
      ? 'Google AdSense · Top Banner'
      : position === 'middle'
        ? 'Google AdSense · In-Content Ad'
        : 'Google AdSense · Bottom Banner';

  return (
    <aside aria-label={label} className="mx-auto max-w-[1100px] px-4 my-4">
      <div className="rounded-xl border border-zinc-800/80 bg-[#0a0a0d] p-2 text-center">
        <p className="text-[10px] uppercase tracking-widest text-zinc-600 mb-1">Advertisement</p>
        <ins
          className="adsbygoogle block w-full min-h-[90px]"
          data-ad-client="ca-pub-2859182728126467"
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
}
