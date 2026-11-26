import { Download, Globe, ShieldCheck } from 'lucide-react';
import { LANGUAGES, t, type LanguageCode } from '../utils/i18n';

interface FooterProps {
  currentLang: LanguageCode;
  onSelectLang: (lang: LanguageCode) => void;
  onFooterAction: (actionName: string) => void;
}

export function Footer({ currentLang, onSelectLang, onFooterAction }: FooterProps) {
  return (
    <footer className="bg-zinc-900 text-zinc-300 border-t border-zinc-800">
      {/* Top Helper Banner in Footer */}
      <div className="mx-auto max-w-[1200px] px-5 py-10 border-b border-zinc-800 flex flex-col md:flex-row items-center justify-between gap-6">
        <div className="space-y-1.5 text-center md:text-left">
          <h4 className="font-display text-lg font-bold text-white">
            {t(currentLang, 'helperBoxTitle')}
          </h4>
          <p className="text-xs text-zinc-400 max-w-lg">
            {t(currentLang, 'helperBoxText')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <button
            type="button"
            onClick={() => onFooterAction('INSTALL')}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-xs font-black text-white shadow-lg shadow-emerald-600/30 hover:bg-emerald-500 transition-all cursor-pointer"
          >
            <Download className="h-4 w-4" />
            <span>INSTALL</span>
          </button>

          <div className="flex items-center gap-1.5 text-xs text-emerald-400 font-semibold bg-zinc-800/80 px-3 py-2 rounded-xl border border-zinc-700">
            <ShieldCheck className="h-4 w-4" />
            <span>{t(currentLang, 'safetyConfirmed')}</span>
          </div>
        </div>
      </div>

      {/* Footer Columns */}
      <div className="mx-auto max-w-[1200px] px-5 py-12 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-8 text-xs">
        <div className="space-y-3">
          <p className="font-bold text-white uppercase tracking-wider text-[11px]">YouTube</p>
          <ul className="space-y-2 text-zinc-400">
            {['YouTube to mp4', 'YouTube Shorts', 'YouTube Mp3', 'ssYouTube', 'iPhone', 'APP', 'YouTube Transcript', 'YouTube Subtitles'].map((item) => (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => onFooterAction(item)}
                  className="hover:text-white transition-colors text-left cursor-pointer"
                >
                  {item}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3">
          <p className="font-bold text-white uppercase tracking-wider text-[11px]">Instagram</p>
          <ul className="space-y-2 text-zinc-400">
            {['IG stories', 'Instagram reels', 'Instagram viewer', 'Threads', 'VK'].map((item) => (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => onFooterAction(item)}
                  className="hover:text-white transition-colors text-left cursor-pointer"
                >
                  {item}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3">
          <p className="font-bold text-white uppercase tracking-wider text-[11px]">TikTok</p>
          <ul className="space-y-2 text-zinc-400">
            {['TikTok mp4', 'TikTok mp3', 'Reddit', 'Dailymotion'].map((item) => (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => onFooterAction(item)}
                  className="hover:text-white transition-colors text-left cursor-pointer"
                >
                  {item}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3">
          <p className="font-bold text-white uppercase tracking-wider text-[11px]">Facebook</p>
          <ul className="space-y-2 text-zinc-400">
            {['Vimeo', 'How to', 'Pinterest', 'APK', 'FAQ', 'Install'].map((item) => (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => onFooterAction(item)}
                  className="hover:text-white transition-colors text-left cursor-pointer"
                >
                  {item}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3">
          <p className="font-bold text-white uppercase tracking-wider text-[11px]">Mp4 Converter</p>
          <ul className="space-y-2 text-zinc-400">
            {['MP4 to MP3', 'MOV to MP4', 'MP4 to GIF', 'MKV to MP4', 'WEBM to MP4'].map((item) => (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => onFooterAction(item)}
                  className="hover:text-white transition-colors text-left cursor-pointer"
                >
                  {item}
                </button>
              </li>
            ))}
          </ul>
        </div>

        <div className="space-y-3">
          <p className="font-bold text-white uppercase tracking-wider text-[11px]">For webmasters</p>
          <ul className="space-y-2 text-zinc-400">
            {['Feedback', 'API', 'Advertising', 'Terms of Service', 'EULA', 'PP'].map((item) => (
              <li key={item}>
                <button
                  type="button"
                  onClick={() => onFooterAction(item)}
                  className="hover:text-white transition-colors text-left cursor-pointer"
                >
                  {item}
                </button>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Bottom Bar: Copyright & Language selector in footer */}
      <div className="border-t border-zinc-800 py-6 px-5">
        <div className="mx-auto max-w-[1200px] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-500">
          <div>
            <span className="font-bold text-white">TheClipMaker © 2008-2026</span>
          </div>

          <div className="flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-zinc-200">
            <Globe className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            <select
              value={currentLang}
              onChange={(e) => onSelectLang(e.target.value as LanguageCode)}
              aria-label="Select Language in Footer"
              className="bg-transparent font-medium text-white outline-none cursor-pointer"
            >
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code} className="bg-zinc-900 text-white">
                  {l.native} ({l.name})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
    </footer>
  );
}
