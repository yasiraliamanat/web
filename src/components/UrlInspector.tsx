import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Download,
  Film,
  Instagram,
  Link2,
  Loader2,
  PlayCircle,
  Share2,
  ShieldCheck,
  Sparkles,
  Star,
} from 'lucide-react';
import sampleReelPoster from '../assets/images/sample_reel_poster_1795680371200.jpg';
import type { InspectResult, ToolId } from '../types/studio';
import { t, type LanguageCode } from '../utils/i18n';

interface UrlInspectorProps {
  activeTool: ToolId;
  selectedPlatformName: string;
  focusTrigger: number;
  currentLang: LanguageCode;
  onSelectPlatform: (id: ToolId, label: string) => void;
  onShowInfoModal: (title: string, message: string) => void;
}

const PLATFORM_TABS: { id: ToolId; label: string; icon: typeof Film }[] = [
  { id: 'youtube', label: 'YouTube', icon: Film },
  { id: 'facebook', label: 'Facebook', icon: Share2 },
  { id: 'instagram', label: 'Instagram', icon: Instagram },
  { id: 'tiktok', label: 'TikTok', icon: Film },
];

const SAMPLE_YOUTUBE_URL = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ';

export function UrlInspector({
  activeTool,
  selectedPlatformName,
  focusTrigger,
  currentLang,
  onSelectPlatform,
  onShowInfoModal,
}: UrlInspectorProps) {
  const [urlInput, setUrlInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<InspectResult | null>(null);
  const [thumbFailed, setThumbFailed] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'Stories' | 'Reels' | 'Viewer' | 'Downloader'>('Downloader');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusTrigger > 0) {
      setError(null);
      inputRef.current?.focus({ preventScroll: true });
    }
  }, [focusTrigger]);

  const isCustomPlatformSelected =
    Boolean(selectedPlatformName) &&
    !PLATFORM_TABS.some((tab) => tab.label.toLowerCase() === selectedPlatformName.toLowerCase());

  const dynamicPlaceholder =
    selectedPlatformName && selectedPlatformName !== 'Downloader'
      ? `Paste ${selectedPlatformName} link here...`
      : t(currentLang, 'placeholder');

  const runInspect = async (targetUrl: string) => {
    const trimmed = targetUrl.trim();
    if (!trimmed) {
      setError('Please paste a video link first.');
      return;
    }

    setLoading(true);
    setError(null);
    setThumbFailed(false);

    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase().replace(/^www\./, '');

      // YouTube direct client-side oEmbed fetch & thumbnail generation (no fake video)
      if (host === 'youtu.be' || host.endsWith('youtube.com')) {
        let videoId = parsed.searchParams.get('v');
        if (!videoId && host === 'youtu.be') videoId = parsed.pathname.split('/').filter(Boolean)[0];
        if (!videoId && parsed.pathname.includes('/shorts/')) videoId = parsed.pathname.split('/shorts/')[1]?.split('/')[0];

        if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
          setResult(null);
          setError('Could not find a valid YouTube video ID in that URL.');
          setLoading(false);
          return;
        }

        const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
        let title = `YouTube Video (${videoId})`;
        let author = 'YouTube Creator';

        try {
          const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`);
          if (res.ok) {
            const data = await res.json();
            if (data.title) title = data.title;
            if (data.author_name) author = data.author_name;
          }
        } catch {
          // Ignore oEmbed errors and keep fallback title
        }

        const thumbUrl = `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;

        setResult({
          ok: true,
          platform: 'youtube',
          url: canonicalUrl,
          videoId,
          title,
          author,
          thumbnail: thumbUrl,
          thumbnails: [
            { label: 'HD Max (1280x720)', resolution: '1280x720', url: thumbUrl },
            { label: 'High Quality', resolution: '480x360', url: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg` },
            { label: 'Medium Quality', resolution: '320x180', url: `https://img.youtube.com/vi/${videoId}/mqdefault.jpg` },
          ],
          streams: [],
          accessNote: 'Video link nahi mila, sirf thumbnail download karein',
        });
      } else {
        setResult({
          ok: true,
          platform: host.includes('insta') ? 'instagram' : host.includes('tik') ? 'tiktok' : host.includes('face') ? 'facebook' : 'web',
          url: trimmed,
          title: `${host.toUpperCase()} Video / Media Without Watermark`,
          author: 'Content Creator',
          thumbnail: sampleReelPoster,
          thumbnails: [{ label: 'Cover Poster', resolution: 'Original', url: sampleReelPoster }],
          streams: [],
          accessNote: 'Video link nahi mila, sirf thumbnail download karein',
        });
      }
    } catch {
      setResult(null);
      setError('Please enter a valid http:// or https:// video URL.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runInspect(urlInput);
  };

  const handleDirectDownload = (targetUrl: string, filename: string) => {
    const link = document.createElement('a');
    link.href = targetUrl;
    link.download = filename;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <section id="inspector" className="mx-auto max-w-[960px] px-5 pt-12 pb-16 text-center scroll-mt-16">
      {/* SaveFrom Style Center Heading */}
      <h1 className="font-display font-black tracking-tight text-zinc-900 leading-tight text-3xl md:text-5xl">
        {t(currentLang, 'heading')}
      </h1>
      <p className="mt-3 text-sm md:text-base text-zinc-600 max-w-2xl mx-auto">
        {t(currentLang, 'subheading')}
      </p>

      {/* Platform Tabs Selector (Shows selected platform/footer tool name directly) */}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
        {PLATFORM_TABS.map((tab) => {
          const active = !isCustomPlatformSelected && activeTool === tab.id;
          const IconComp = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                onSelectPlatform(tab.id, tab.label);
                setError(null);
              }}
              className={`inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold transition-all cursor-pointer ${
                active
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/30'
                  : 'bg-zinc-100 border border-zinc-200 text-zinc-700 hover:bg-zinc-200'
              }`}
            >
              <IconComp className="h-4 w-4" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}

        {isCustomPlatformSelected && (
          <span className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white shadow-md shadow-emerald-600/30">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{selectedPlatformName}</span>
          </span>
        )}
      </div>

      {/* ONE Big Input Box + Green Download Button */}
      <div className="mt-6 rounded-2xl border border-zinc-200 bg-white p-3 md:p-4 shadow-xl">
        <form onSubmit={handleSubmit} className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Link2
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-5 w-5 text-zinc-400"
              aria-hidden="true"
            />
            <input
              ref={inputRef}
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder={dynamicPlaceholder}
              aria-label={dynamicPlaceholder}
              className="w-full rounded-xl border border-zinc-300 bg-zinc-50 py-4 pl-12 pr-4 text-base font-medium text-zinc-900 placeholder:text-zinc-400 outline-none transition-colors focus:border-emerald-600 focus:bg-white"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-9 py-4 text-base font-black text-white whitespace-nowrap shrink-0 transition-all hover:bg-emerald-500 disabled:opacity-60 cursor-pointer shadow-lg shadow-emerald-600/30 active:scale-[0.99]"
          >
            {loading ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span>...</span>
              </>
            ) : (
              <>
                <Download className="h-5 w-5" aria-hidden="true" />
                <span>{t(currentLang, 'downloadBtn')}</span>
              </>
            )}
          </button>
        </form>

        <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-xs text-zinc-500">
          <button
            type="button"
            onClick={() => {
              setUrlInput(SAMPLE_YOUTUBE_URL);
              onSelectPlatform('youtube', 'YouTube');
              runInspect(SAMPLE_YOUTUBE_URL);
            }}
            className="text-emerald-600 hover:text-emerald-700 font-semibold underline underline-offset-4 cursor-pointer"
          >
            Test sample link
          </button>
          <span>·</span>
          <span className="font-medium text-zinc-500">
            Selected: <strong className="text-emerald-700">{selectedPlatformName}</strong>
          </span>
        </div>
      </div>

      <p className="mt-3 text-[11px] text-zinc-500 font-medium">
        {t(currentLang, 'termsText')}
      </p>

      {/* Trust & Tutorial Badges */}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-6 text-xs text-zinc-600">
        <button
          type="button"
          onClick={() =>
            onShowInfoModal(
              t(currentLang, 'howTo'),
              '1. Copy any video link from YouTube, Facebook, Instagram, TikTok, Vimeo, or any supported site. 2. Paste it in the Inspect box above. 3. Click Download to inspect and save HD thumbnails instantly.'
            )
          }
          className="inline-flex items-center gap-1.5 text-emerald-600 hover:text-emerald-700 font-bold cursor-pointer"
        >
          <PlayCircle className="h-4 w-4" />
          <span>{t(currentLang, 'howTo')}</span>
        </button>

        <div className="inline-flex items-center gap-1.5 font-medium">
          <ShieldCheck className="h-4 w-4 text-emerald-600" />
          <span>{t(currentLang, 'norton')}</span>
        </div>

        <div className="inline-flex items-center gap-1 text-amber-500 font-bold">
          <Star className="h-4 w-4 fill-amber-400" />
          <span className="text-zinc-800">{t(currentLang, 'rating')}</span>
        </div>
      </div>

      {/* Bottom filter buttons in same page: Stories - Reels - Viewer - Downloader */}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
        {(['Stories', 'Reels', 'Viewer', 'Downloader'] as const).map((btn) => (
          <button
            key={btn}
            type="button"
            onClick={() => {
              setActiveFilter(btn);
              inputRef.current?.focus({ preventScroll: true });
            }}
            className={`rounded-xl px-5 py-2 text-xs font-bold transition-all cursor-pointer ${
              activeFilter === btn
                ? 'bg-emerald-600 text-white shadow-md'
                : 'bg-zinc-100 border border-zinc-200 text-zinc-700 hover:bg-zinc-200'
            }`}
          >
            {t(currentLang, btn.toLowerCase())}
          </button>
        ))}
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          aria-live="polite"
          className="mt-6 flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 text-left"
        >
          <AlertCircle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="font-semibold">Notice</p>
            <p className="mt-0.5 text-rose-700">{error}</p>
          </div>
        </div>
      )}

      {/* Inspected Media Result & Thumbnail Download Options */}
      {result && (
        <div className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6 text-left shadow-xl">
          <div className="flex items-center gap-2 mb-4 text-amber-700 text-xs font-bold bg-amber-100 px-3 py-2 rounded-xl">
            <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
            <span>{result.accessNote}</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-5 overflow-hidden rounded-xl border border-zinc-300 bg-zinc-100 aspect-video flex items-center justify-center shadow-inner">
              <img
                src={result.thumbnail && !thumbFailed ? result.thumbnail : sampleReelPoster}
                alt={result.title}
                loading="lazy"
                referrerPolicy="no-referrer"
                onError={() => setThumbFailed(true)}
                className="h-full w-full object-cover"
              />
            </div>

            <div className="md:col-span-7 space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-600">
                <span className="capitalize font-bold text-emerald-700">{result.platform}</span>
                {result.author && (
                  <>
                    <span>·</span>
                    <span>{result.author}</span>
                  </>
                )}
              </div>

              <h2 className="font-display text-lg font-bold text-zinc-900 leading-snug">
                {result.title}
              </h2>

              {/* HD Thumbnail Downloads */}
              {result.thumbnails.length > 0 && (
                <div className="space-y-2 pt-2">
                  <p className="text-xs font-bold text-zinc-700">Download Thumbnails (HD &amp; Standard):</p>
                  <div className="flex flex-wrap gap-2.5">
                    {result.thumbnails.map((thumb) => (
                      <button
                        key={thumb.url}
                        type="button"
                        onClick={() => handleDirectDownload(thumb.url, `${result.videoId || 'media'}-thumbnail.jpg`)}
                        className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 transition-all cursor-pointer shadow-md shadow-emerald-600/30"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{thumb.label} ({thumb.resolution})</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
