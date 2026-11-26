import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Film,
  Image as ImageIcon,
  Instagram,
  Link2,
  Loader2,
  PlayCircle,
  Scissors,
  Share2,
  ShieldCheck,
  Star,
  Upload,
} from 'lucide-react';
import type { InspectResult, ToolId } from '../types/studio';
import { t, type LanguageCode } from '../utils/i18n';

interface UrlInspectorProps {
  activeTool: ToolId;
  currentLang: LanguageCode;
  onSelectTool: (id: ToolId) => void;
  onLoadRemoteIntoStudio: (url: string, target: 'clipper' | 'audio') => void;
  onOpenLocalFile: (file: File) => void;
}

const PLATFORM_TABS: { id: ToolId; label: string; placeholder: string; icon: any }[] = [
  { id: 'youtube', label: 'YouTube', placeholder: 'Paste your video link here...', icon: Film },
  { id: 'facebook', label: 'Facebook', placeholder: 'Paste your video link here...', icon: Share2 },
  { id: 'instagram', label: 'Instagram', placeholder: 'Paste your video link here...', icon: Instagram },
  { id: 'tiktok', label: 'TikTok', placeholder: 'Paste your video link here...', icon: Film },
];

const SAMPLE_YOUTUBE_URL = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ';

export function UrlInspector({
  activeTool,
  currentLang,
  onSelectTool,
  onLoadRemoteIntoStudio,
  onOpenLocalFile,
}: UrlInspectorProps) {
  const [urlInput, setUrlInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<InspectResult | null>(null);
  const [thumbFailed, setThumbFailed] = useState(false);
  const [selectedQuality, setSelectedQuality] = useState<'4K' | '2K' | '1080p' | null>(null);
  const [activeFilter, setActiveFilter] = useState<'Stories' | 'Reels' | 'Viewer' | 'Downloader'>('Downloader');

  const selectedTab = PLATFORM_TABS.find((t) => t.id === activeTool) ?? PLATFORM_TABS[0];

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
      const response = await fetch('/api/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = (await response.json()) as InspectResult;
      if (!response.ok || !data.ok) {
        setResult(null);
        setError(data.error || 'Could not inspect that URL.');
      } else {
        setResult(data);
      }
    } catch {
      setResult(null);
      setError('Network error while inspecting the link.');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    runInspect(urlInput);
  };

  const handleQualityDownloadClick = async (quality: '4K' | '2K' | '1080p') => {
    setSelectedQuality(quality);
    const target = urlInput.trim() || SAMPLE_YOUTUBE_URL;
    if (!urlInput.trim()) {
      setUrlInput(target);
    }
    setLoading(true);
    setError(null);
    try {
      const response = await fetch('/api/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: target }),
      });
      const data = (await response.json()) as InspectResult;
      if (response.ok && data.ok) {
        setResult(data);
        const stream = data.streams.find((s) => s.quality === quality) || data.streams[0];
        if (stream) {
          handleProxyDownload(stream.url, `theclipmaker-${quality.toLowerCase()}-watermarkfree.mp4`);
        }
      } else {
        setError(data.error || 'Could not fetch video stream.');
      }
    } catch {
      setError('Network error while processing download.');
    } finally {
      setLoading(false);
    }
  };

  const handleProxyDownload = (targetUrl: string, filename: string) => {
    const downloadUrl = `/api/proxy-download?url=${encodeURIComponent(targetUrl)}&filename=${encodeURIComponent(filename)}`;
    const link = document.createElement('a');
    link.href = downloadUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <section id="inspector" className="mx-auto max-w-[960px] px-5 pt-12 pb-16 text-center">
      {/* SaveFrom Style Center Heading */}
      <h1 className="font-display font-black tracking-tight text-zinc-900 leading-tight text-3xl md:text-5xl">
        {t(currentLang, 'heading')}
      </h1>
      <p className="mt-3 text-sm md:text-base text-zinc-600 max-w-2xl mx-auto">
        {t(currentLang, 'subheading')}
      </p>

      {/* Platform Tabs Selector */}
      <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
        {PLATFORM_TABS.map((tab) => {
          const active =
            activeTool === tab.id ||
            (tab.id === 'youtube' &&
              activeTool !== 'instagram' &&
              activeTool !== 'tiktok' &&
              activeTool !== 'facebook');
          const IconComp = tab.icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                onSelectTool(tab.id);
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
              type="url"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder={t(currentLang, 'placeholder')}
              aria-label="Paste your video link here"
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
              onSelectTool('youtube');
              runInspect(SAMPLE_YOUTUBE_URL);
            }}
            className="text-emerald-600 hover:text-emerald-700 font-semibold underline underline-offset-4 cursor-pointer"
          >
            Test sample link
          </button>
          <span>·</span>
          <label className="hover:text-zinc-900 cursor-pointer inline-flex items-center gap-1 font-medium">
            <Upload className="h-3.5 w-3.5" />
            <span>Upload local video</span>
            <input
              type="file"
              accept="video/*"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onOpenLocalFile(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
      </div>

      <p className="mt-3 text-[11px] text-zinc-500 font-medium">
        {t(currentLang, 'termsText')}
      </p>

      {/* Trust & Tutorial Badges */}
      <div className="mt-6 flex flex-wrap items-center justify-center gap-6 text-xs text-zinc-600">
        <button
          type="button"
          onClick={() => alert('Tutorial: 1. Copy video link from YouTube, Facebook, Instagram, TikTok or any supported site. 2. Paste in the box. 3. Click Download!')}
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
            onClick={() => setActiveFilter(btn)}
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

      {/* Inspected Media Result & Watermark-Free Download Options */}
      {result && (
        <div className="mt-8 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-6 text-left shadow-xl">
          <div className="flex items-center gap-2 mb-4 text-emerald-700 text-xs font-bold">
            <CheckCircle2 className="h-4 w-4" />
            <span>Video Preview Ready — 100% Watermark Free (No Logo / No Watermark)</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
            <div className="md:col-span-5 overflow-hidden rounded-xl border border-zinc-300 bg-black aspect-video flex items-center justify-center shadow-inner">
              {result.thumbnail && !thumbFailed ? (
                <img
                  src={result.thumbnail}
                  alt={result.title}
                  referrerPolicy="no-referrer"
                  onError={() => setThumbFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <img
                  src="/src/assets/images/sample_reel_poster_1795680371200.jpg"
                  alt="Sample media preview"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              )}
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

              <p className="text-xs text-zinc-600 font-medium">
                No watermark · No login required · Instant download
              </p>

              {/* Quality Action Buttons: 4K, 2K, 1080p */}
              <div className="space-y-2 pt-2">
                <p className="text-xs font-bold text-zinc-700">Choose Quality for Watermark-Free Download:</p>
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => handleQualityDownloadClick('4K')}
                    className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-xs font-bold text-white hover:bg-emerald-500 transition-all cursor-pointer shadow-md shadow-emerald-600/30"
                  >
                    <Download className="h-4 w-4" />
                    <span>Download in 4K</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleQualityDownloadClick('2K')}
                    className="inline-flex items-center gap-2 rounded-xl border border-emerald-600 bg-white px-5 py-3 text-xs font-bold text-emerald-700 hover:bg-emerald-50 transition-all cursor-pointer"
                  >
                    <Download className="h-4 w-4 text-emerald-600" />
                    <span>Download in 2K</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleQualityDownloadClick('1080p')}
                    className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-5 py-3 text-xs font-bold text-zinc-800 hover:bg-zinc-100 transition-all cursor-pointer"
                  >
                    <Download className="h-4 w-4 text-emerald-600" />
                    <span>Download in 1080p</span>
                  </button>
                </div>
              </div>

              {/* Direct Studio Clip Button */}
              {result.streams.length > 0 && (
                <div className="pt-3 border-t border-zinc-200 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => onLoadRemoteIntoStudio(result.streams[0].url, 'clipper')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-zinc-300 bg-white px-3.5 py-2 text-xs font-semibold text-zinc-700 hover:bg-zinc-100 transition-colors cursor-pointer shadow-xs"
                  >
                    <Scissors className="h-3.5 w-3.5 text-emerald-600" />
                    <span>Trim &amp; Edit in Clip Maker</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
