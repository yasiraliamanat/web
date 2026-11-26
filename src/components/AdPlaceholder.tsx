interface AdPlaceholderProps {
  position: 'top' | 'bottom';
}

export function AdPlaceholder({ position }: AdPlaceholderProps) {
  return (
    <aside
      aria-label={`Advertisement ${position}`}
      className={`mx-auto max-w-[1200px] px-5 ${position === 'top' ? 'pt-4' : 'pb-10'}`}
    >
      <div className="flex min-h-[70px] sm:min-h-[90px] w-full items-center justify-center rounded-xl border border-white/10 bg-[#120A1E] px-4 py-3 text-center">
        <span className="text-xs font-medium text-zinc-500">Advertisement</span>
      </div>
    </aside>
  );
}
