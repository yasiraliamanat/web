import { Globe } from 'lucide-react';
import { LANGUAGES, type LanguageCode } from '../utils/i18n';

interface FooterProps {
  currentLang: LanguageCode;
  onSelectLang: (lang: LanguageCode) => void;
  onFooterAction: (actionName: string) => void;
}

const FOOTER_COLUMNS: { heading: string; links: string[] }[] = [
  {
    heading: 'YouTube',
    links: [
      'YouTube to mp4',
      'YouTube Shorts',
      'YouTube Mp3',
      'ssYouTube',
      'YouTube Transcript',
      'YouTube Subtitles',
    ],
  },
  {
    heading: 'Instagram',
    links: ['IG stories', 'Instagram reels', 'Instagram viewer', 'Threads', 'VK'],
  },
  {
    heading: 'TikTok',
    links: ['TikTok mp4', 'TikTok mp3', 'Reddit', 'Dailymotion'],
  },
  {
    heading: 'Facebook',
    links: ['Facebook', 'Vimeo', 'Pinterest', 'How to', 'FAQ', 'Install', 'APP', 'APK', 'iPhone'],
  },
  {
    heading: 'Mp4 Converter',
    links: ['MP4 to MP3', 'MOV to MP4', 'MP4 to GIF', 'MKV to MP4', 'WEBM to MP4'],
  },
  {
    heading: 'For webmasters',
    links: ['Feedback', 'API', 'Advertising', 'Terms of Service', 'EULA', 'PP'],
  },
];

export function Footer({ currentLang, onSelectLang, onFooterAction }: FooterProps) {
  return (
    <footer className="bg-zinc-900 text-zinc-300 border-t border-zinc-800">
      {/* Clean & Fast Footer Columns */}
      <div className="mx-auto max-w-[1200px] px-5 py-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-8 text-xs">
        {FOOTER_COLUMNS.map((col) => (
          <div key={col.heading} className="space-y-3">
            <p className="font-bold text-white uppercase tracking-wider text-[11px]">{col.heading}</p>
            <ul className="space-y-2 text-zinc-400">
              {col.links.map((item) => (
                <li key={item}>
                  <a
                    href="#inspector"
                    onClick={(e) => {
                      e.preventDefault();
                      onFooterAction(item);
                    }}
                    className="inline-block hover:text-emerald-400 transition-colors text-left cursor-pointer"
                  >
                    {item}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      {/* Bottom Bar: Copyright & Language selector */}
      <div className="border-t border-zinc-800 py-5 px-5">
        <div className="mx-auto max-w-[1200px] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-400">
          <span className="font-bold text-white">TheClipMaker © 2008-2026</span>

          <div className="flex items-center gap-2 rounded-xl border border-zinc-700 bg-zinc-800 px-3 py-1.5 text-zinc-200">
            <Globe className="h-3.5 w-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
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
