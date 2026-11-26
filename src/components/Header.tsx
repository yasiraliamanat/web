import type { ToolId } from '../types/studio';
import { LANGUAGES, t, type LanguageCode } from '../utils/i18n';
import { Globe } from 'lucide-react';

export type NavFolderTarget = 'home' | 'video' | 'long-video';

interface HeaderProps {
  activeTool: ToolId;
  activeFolder: NavFolderTarget;
  currentLang: LanguageCode;
  onSelectLang: (lang: LanguageCode) => void;
  onSelectFolder: (target: NavFolderTarget) => void;
  onSelectPlatform: (id: ToolId) => void;
  onOpenUpload: () => void;
}

export function Header({
  activeFolder,
  currentLang,
  onSelectLang,
  onSelectFolder,
  onSelectPlatform,
  onOpenUpload,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-40 border-b border-zinc-200 bg-white/95 backdrop-blur-md shadow-xs">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-5 py-3">
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            onSelectFolder('home');
          }}
          className="flex items-center gap-2 font-display text-lg font-black tracking-tight text-emerald-600 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-500"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-600 text-white font-bold text-sm">
            📥
          </span>
          <span>TheClipMaker</span>
        </a>

        {/* SaveFrom Style Top Menu */}
        <nav aria-label="Main navigation" className="hidden lg:flex items-center gap-6 text-sm font-semibold text-zinc-700">
          <button
            type="button"
            onClick={() => onSelectPlatform('youtube')}
            className="hover:text-emerald-600 transition-colors cursor-pointer"
          >
            {t(currentLang, 'youtubeMenu')}
          </button>
          <button
            type="button"
            onClick={() => onSelectPlatform('facebook')}
            className="hover:text-emerald-600 transition-colors cursor-pointer"
          >
            {t(currentLang, 'facebookMenu')}
          </button>
          <button
            type="button"
            onClick={() => onSelectPlatform('instagram')}
            className="hover:text-emerald-600 transition-colors cursor-pointer"
          >
            {t(currentLang, 'instagramMenu')}
          </button>
          <button
            type="button"
            onClick={() => onSelectPlatform('tiktok')}
            className="hover:text-emerald-600 transition-colors cursor-pointer"
          >
            {t(currentLang, 'tiktokMenu')}
          </button>
          <button
            type="button"
            onClick={() => alert('Guide: Paste any video or photo link in the box below to instantly download without watermark.')}
            className="hover:text-emerald-600 transition-colors cursor-pointer text-zinc-500"
          >
            {t(currentLang, 'howToMenu')}
          </button>
          <button
            type="button"
            onClick={() => alert('TheClipMaker is 100% free web utility. No installation required.')}
            className="hover:text-emerald-600 transition-colors cursor-pointer text-zinc-500"
          >
            {t(currentLang, 'installMenu')}
          </button>
        </nav>

        {/* Right Controls: Language Selector + Open Studio */}
        <div className="flex items-center gap-3">
          <div className="relative flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 text-xs font-semibold text-zinc-700">
            <Globe className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
            <select
              value={currentLang}
              onChange={(e) => onSelectLang(e.target.value as LanguageCode)}
              aria-label="Select Language"
              className="bg-transparent font-medium text-zinc-800 outline-none cursor-pointer"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.native} ({l.name})
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onOpenUpload}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white whitespace-nowrap shadow-md shadow-emerald-600/20 hover:bg-emerald-500 transition-all cursor-pointer"
          >
            {t(currentLang, 'openStudio')}
          </button>
        </div>
      </div>
    </header>
  );
}
