import { useRef, useState, type FormEvent } from 'react';
import {
  Camera,
  Download,
  Image as ImageIcon,
  Link2,
  Loader2,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  captureVideoFrame,
  formatTimecode,
  triggerBlobDownload,
} from '../utils/mediaEngine';

interface ThumbnailStudioProps {
  videoFile: File | null;
  videoUrl: string | null;
  isGeneratingSample: boolean;
  onSelectFile: (file: File) => void;
  onLoadSample: () => void;
}

interface YoutubeThumbTier {
  key: string;
  label: string;
  dimensions: string;
  url: string;
}

function parseYouTubeIdClient(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.split('/').filter(Boolean)[0];
      return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
    }
    if (host.endsWith('youtube.com')) {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) return v;
      const parts = parsed.pathname.split('/').filter(Boolean);
      const idx = parts.findIndex((p) => p === 'shorts' || p === 'embed' || p === 'live');
      if (idx !== -1 && parts[idx + 1]) return parts[idx + 1];
    }
  } catch {
    return null;
  }
  return null;
}

export function ThumbnailStudio({
  videoFile,
  videoUrl,
  isGeneratingSample,
  onSelectFile,
  onLoadSample,
}: ThumbnailStudioProps) {
  const [mode, setMode] = useState<'youtube' | 'frame'>('youtube');
  const [ytInput, setYtInput] = useState('https://www.youtube.com/watch?v=aqz-KE-bpKQ');
  const [ytId, setYtId] = useState<string>('aqz-KE-bpKQ');
  const [ytError, setYtError] = useState<string | null>(null);
  const [unavailableKeys, setUnavailableKeys] = useState<Record<string, boolean>>({});

  const frameVideoRef = useRef<HTMLVideoElement | null>(null);
  const [frameDuration, setFrameDuration] = useState(0);
  const [frameTime, setFrameTime] = useState(0);
  const [capturing, setCapturing] = useState(false);

  const tiers: YoutubeThumbTier[] = ytId
    ? [
        {
          key: 'maxres',
          label: 'HD Max Resolution',
          dimensions: '1280×720',
          url: `https://img.youtube.com/vi/${ytId}/maxresdefault.jpg`,
        },
        {
          key: 'sd',
          label: 'Standard Definition',
          dimensions: '640×480',
          url: `https://img.youtube.com/vi/${ytId}/sddefault.jpg`,
        },
        {
          key: 'hq',
          label: 'High Quality',
          dimensions: '480×360',
          url: `https://img.youtube.com/vi/${ytId}/hqdefault.jpg`,
        },
        {
          key: 'mq',
          label: 'Medium Quality',
          dimensions: '320×180',
          url: `https://img.youtube.com/vi/${ytId}/mqdefault.jpg`,
        },
      ]
    : [];

  const handleYtSubmit = (e: FormEvent) => {
    e.preventDefault();
    const id = parseYouTubeIdClient(ytInput);
    if (!id) {
      setYtError('Enter a valid YouTube watch, Shorts, or youtu.be link.');
      return;
    }
    setYtError(null);
    setUnavailableKeys({});
    setYtId(id);
  };

  const downloadProxyImage = (url: string, filename: string) => {
    const href = `/api/proxy-download?url=${encodeURIComponent(url)}&filename=${encodeURIComponent(filename)}`;
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleGrabFrame = async (imgFormat: 'image/png' | 'image/jpeg') => {
    const vid = frameVideoRef.current;
    if (!vid || capturing) return;
    setCapturing(true);
    try {
      const blob = await captureVideoFrame(vid, imgFormat);
      const ext = imgFormat === 'image/png' ? 'png' : 'jpg';
      const base = videoFile?.name.replace(/\.[^.]+$/, '') || 'frame';
      triggerBlobDownload(blob, `${base}-${frameTime.toFixed(1)}s.${ext}`);
    } finally {
      setCapturing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#090510] p-1">
          <button
            type="button"
            onClick={() => setMode('youtube')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              mode === 'youtube' ? 'bg-pink-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            YouTube HD Thumbnails
          </button>
          <button
            type="button"
            onClick={() => setMode('frame')}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              mode === 'frame' ? 'bg-pink-600 text-white' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Video Frame Grabber
          </button>
        </div>

        <span className="text-xs text-zinc-400">
          {mode === 'youtube'
            ? 'Supports watch, Shorts & youtu.be URLs'
            : 'Capture native-resolution PNG or JPG frames'}
        </span>
      </div>

      {mode === 'youtube' ? (
        <div className="space-y-5">
          <form onSubmit={handleYtSubmit} className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Link2
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="url"
                value={ytInput}
                onChange={(e) => setYtInput(e.target.value)}
                placeholder="https://www.youtube.com/watch?v=..."
                aria-label="YouTube video URL for thumbnail extraction"
                className="w-full rounded-xl border border-white/15 bg-[#090510] py-3 pl-11 pr-4 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-pink-500"
              />
            </div>
            <button
              type="submit"
              className="rounded-xl bg-pink-600 px-5 py-3 text-sm font-bold text-white whitespace-nowrap shrink-0 hover:bg-pink-500 transition-colors cursor-pointer"
            >
              Get Thumbnails
            </button>
          </form>

          {ytError && (
            <p className="text-xs text-rose-400" role="alert">
              {ytError}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {tiers.map((tier) => {
              const isUnavailable = Boolean(unavailableKeys[tier.key]);
              return (
                <div
                  key={`${ytId}-${tier.key}`}
                  className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#090510] p-3.5"
                >
                  <div>
                    <div className="aspect-video overflow-hidden rounded-xl bg-black/60 border border-white/10 flex items-center justify-center">
                      {!isUnavailable ? (
                        <img
                          src={tier.url}
                          alt={`${tier.label} YouTube thumbnail`}
                          referrerPolicy="no-referrer"
                          onLoad={(e) => {
                            if (e.currentTarget.naturalWidth <= 120) {
                              setUnavailableKeys((prev) => ({ ...prev, [tier.key]: true }));
                            }
                          }}
                          onError={() =>
                            setUnavailableKeys((prev) => ({ ...prev, [tier.key]: true }))
                          }
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex flex-col items-center gap-1.5 text-zinc-500 p-3 text-center">
                          <ImageIcon className="h-5 w-5" aria-hidden="true" />
                          <span className="text-[11px]">Not provided for this video</span>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-white">{tier.label}</span>
                      <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                        {tier.dimensions}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isUnavailable}
                    onClick={() => downloadProxyImage(tier.url, `yt-${ytId}-${tier.key}.jpg`)}
                    className="mt-3 w-full inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-pink-600 disabled:opacity-35 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download JPG</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      ) : !videoUrl ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-[#090510] px-6 py-12 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 border border-white/10">
            <Camera className="h-6 w-6 text-pink-400" aria-hidden="true" />
          </div>
          <h3 className="mt-4 font-display text-lg font-bold text-white">
            Capture Any Frame from a Video
          </h3>
          <p className="mt-1.5 text-sm text-zinc-400 max-w-md">
            Load a local video file or our sample reel, scrub to the exact moment, and export a full-resolution still frame.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <label className="inline-flex items-center gap-2 rounded-xl bg-pink-600 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer hover:bg-pink-500 transition-colors whitespace-nowrap shrink-0">
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Choose Video</span>
              <input
                type="file"
                accept="video/*"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) onSelectFile(f);
                  e.target.value = '';
                }}
              />
            </label>

            <button
              type="button"
              disabled={isGeneratingSample}
              onClick={onLoadSample}
              className="inline-flex items-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 py-2.5 text-sm font-semibold text-white hover:bg-white/10 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {isGeneratingSample ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Preparing Sample</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4 text-pink-400" aria-hidden="true" />
                  <span>Load Sample Reel</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-white/10 bg-[#090510] p-5 space-y-4">
          <div className="overflow-hidden rounded-xl bg-black flex items-center justify-center max-h-[360px]">
            <video
              ref={frameVideoRef}
              src={videoUrl}
              playsInline
              onLoadedMetadata={() => {
                const vid = frameVideoRef.current;
                if (!vid) return;
                setFrameDuration(Number.isFinite(vid.duration) ? vid.duration : 0);
                setFrameTime(0);
              }}
              className="max-h-[360px] w-auto object-contain"
            />
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <label className="flex-1 text-xs text-zinc-400">
              <div className="flex items-center justify-between mb-1">
                <span>Scrub Frame Position</span>
                <span className="font-mono text-white tabular-nums">
                  {formatTimecode(frameTime)} / {formatTimecode(frameDuration)}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(0.1, frameDuration)}
                step={0.05}
                value={frameTime}
                onChange={(e) => {
                  const t = Number(e.target.value);
                  setFrameTime(t);
                  if (frameVideoRef.current) frameVideoRef.current.currentTime = t;
                }}
                className="w-full accent-pink-500 cursor-pointer"
              />
            </label>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={capturing}
                onClick={() => handleGrabFrame('image/png')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-pink-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-pink-500 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save PNG</span>
              </button>
              <button
                type="button"
                disabled={capturing}
                onClick={() => handleGrabFrame('image/jpeg')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Save JPG</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
