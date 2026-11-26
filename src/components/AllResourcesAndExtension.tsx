import { Download, ShieldCheck, Sparkles } from 'lucide-react';
import { t, type LanguageCode } from '../utils/i18n';

interface AllResourcesAndExtensionProps {
  currentLang: LanguageCode;
  onSelectResource: (name: string) => void;
}

const RESOURCE_ROWS = [
  ['dailymotion.com', 'vimeo.com', 'vk.com', 'tiktok.com'],
  ['reddit.com', 'pinterest.com', 'Threads', 'MP4 Converter'],
  ['MP4 to MP3', 'MOV to MP4', 'MP4 to GIF', 'MKV to MP4'],
  ['WEBM to MP4', 'YouTube Transcript', 'YouTube Subtitles'],
];

export function AllResourcesAndExtension({ currentLang, onSelectResource }: AllResourcesAndExtensionProps) {
  return (
    <div className="space-y-12 py-10 bg-zinc-50 border-t border-zinc-200">
      {/* 4. All Resources Section */}
      <section className="mx-auto max-w-[1000px] px-5">
        <h2 className="font-display text-2xl font-black text-zinc-900 mb-6 text-center">
          {t(currentLang, 'allResources')}
        </h2>

        <div className="space-y-3">
          {RESOURCE_ROWS.map((row, rIdx) => (
            <div key={rIdx} className="flex flex-wrap items-center justify-center gap-2.5">
              {row.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    onSelectResource(item);
                    document.getElementById('inspector')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="rounded-xl border border-zinc-200 bg-white px-5 py-2.5 text-xs font-bold text-zinc-700 shadow-xs hover:border-emerald-500 hover:text-emerald-600 transition-all cursor-pointer"
                >
                  {item}
                </button>
              ))}
            </div>
          ))}
        </div>
      </section>

      {/* 5. Helper Extension Section */}
      <section className="mx-auto max-w-[900px] px-5">
        <div className="rounded-3xl border border-emerald-200 bg-gradient-to-br from-emerald-50 to-teal-50 p-8 md:p-10 shadow-lg text-center md:text-left flex flex-col md:flex-row items-center justify-between gap-8">
          <div className="space-y-3">
            <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600/10 px-3 py-1 text-xs font-bold text-emerald-700">
              <Sparkles className="h-3.5 w-3.5" />
              <span>Browser Extension</span>
            </div>
            <h3 className="font-display text-2xl font-black text-zinc-900 leading-snug">
              {t(currentLang, 'extensionTitle')}
            </h3>
            <p className="text-sm text-zinc-600 leading-relaxed max-w-xl">
              {t(currentLang, 'extensionText')}
            </p>
          </div>

          <button
            type="button"
            onClick={() => alert('TheClipMaker Helper extension ready for download. Compatible with Chrome, Firefox, and Edge.')}
            className="inline-flex items-center gap-2 rounded-2xl bg-emerald-600 px-7 py-4 text-sm font-black text-white whitespace-nowrap shadow-xl shadow-emerald-600/30 hover:bg-emerald-500 transition-all cursor-pointer shrink-0"
          >
            <Download className="h-4 w-4" />
            <span>{t(currentLang, 'installBtn')}</span>
          </button>
        </div>
      </section>
    </div>
  );
}
