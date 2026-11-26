import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Film,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Type,
  Upload,
} from 'lucide-react';
import type {
  AspectPreset,
  CaptionPosition,
  CaptionSettings,
  CaptionStyle,
} from '../types/studio';
import {
  exportTrimmedClip,
  formatBytes,
  formatTimecode,
  triggerBlobDownload,
} from '../utils/mediaEngine';

interface ClipMakerStudioProps {
  videoFile: File | null;
  videoUrl: string | null;
  isGeneratingSample: boolean;
  onSelectFile: (file: File) => void;
  onLoadSample: () => void;
}

const ASPECT_OPTIONS: { id: AspectPreset; label: string }[] = [
  { id: 'original', label: 'Original' },
  { id: '9:16', label: '9:16 Reel' },
  { id: '1:1', label: '1:1 Square' },
  { id: '16:9', label: '16:9 Wide' },
];

export function ClipMakerStudio({
  videoFile,
  videoUrl,
  isGeneratingSample,
  onSelectFile,
  onLoadSample,
}: ClipMakerStudioProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [startTime, setStartTime] = useState(0);
  const [endTime, setEndTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [aspect, setAspect] = useState<AspectPreset>('9:16');
  const [caption, setCaption] = useState<CaptionSettings>({
    text: 'Watch till the end',
    position: 'bottom',
    style: 'boxed',
    fontSize: 34,
    textColor: '#FFFFFF',
    accentColor: '#EC4899',
  });
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportError, setExportError] = useState<string | null>(null);

  useEffect(() => {
    setPlaying(false);
    setCurrentTime(0);
    setStartTime(0);
    setEndTime(0);
    setDuration(0);
    setExportError(null);
  }, [videoUrl]);

  const handleLoadedMetadata = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const dur = Number.isFinite(vid.duration) ? vid.duration : 0;
    setDuration(dur);
    setStartTime(0);
    setEndTime(dur);
    setCurrentTime(0);
  };

  const handleTimeUpdate = () => {
    const vid = videoRef.current;
    if (!vid) return;
    setCurrentTime(vid.currentTime);
    if (endTime > 0 && vid.currentTime >= endTime) {
      vid.currentTime = startTime;
      if (!playing) vid.pause();
    }
  };

  const togglePlay = () => {
    const vid = videoRef.current;
    if (!vid) return;
    if (vid.paused) {
      if (vid.currentTime < startTime || vid.currentTime >= endTime) {
        vid.currentTime = startTime;
      }
      vid.play().then(() => setPlaying(true)).catch(() => undefined);
    } else {
      vid.pause();
      setPlaying(false);
    }
  };

  const handleStartChange = (val: number) => {
    const clamped = Math.min(val, Math.max(0, endTime - 0.4));
    setStartTime(clamped);
    if (videoRef.current) {
      videoRef.current.currentTime = clamped;
      setCurrentTime(clamped);
    }
  };

  const handleEndChange = (val: number) => {
    const clamped = Math.max(val, Math.min(duration, startTime + 0.4));
    setEndTime(clamped);
    if (videoRef.current && videoRef.current.currentTime > clamped) {
      videoRef.current.currentTime = startTime;
    }
  };

  const handleExport = async () => {
    if (!videoUrl || exporting) return;
    setExporting(true);
    setExportProgress(0);
    setExportError(null);

    if (videoRef.current && !videoRef.current.paused) {
      videoRef.current.pause();
      setPlaying(false);
    }

    try {
      const { blob, extension } = await exportTrimmedClip({
        sourceUrl: videoUrl,
        startTime,
        endTime: Math.max(startTime + 0.5, endTime),
        aspect,
        caption,
        onProgress: setExportProgress,
      });
      const baseName = videoFile?.name.replace(/\.[^.]+$/, '') || 'theclipmaker-clip';
      triggerBlobDownload(blob, `${baseName}-clip.${extension}`);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'Failed to export video clip.');
    } finally {
      setExporting(false);
    }
  };

  const previewAspectClass =
    aspect === '9:16'
      ? 'aspect-[9/16] max-h-[420px]'
      : aspect === '1:1'
        ? 'aspect-square max-h-[380px]'
        : aspect === '16:9'
          ? 'aspect-video w-full'
          : 'max-h-[400px] w-full';

  const captionVerticalClass =
    caption.position === 'top'
      ? 'top-[12%]'
      : caption.position === 'center'
        ? 'top-1/2 -translate-y-1/2'
        : 'bottom-[12%]';

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Video Canvas & Trim Scrubber */}
      <div className="lg:col-span-7 flex flex-col gap-4">
        {!videoUrl ? (
          <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-[#090510] px-6 py-14 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 border border-white/10">
              <Film className="h-6 w-6 text-pink-400" aria-hidden="true" />
            </div>
            <h3 className="mt-4 font-display text-lg font-bold text-white">
              Load a Video to Trim &amp; Caption
            </h3>
            <p className="mt-1.5 text-sm text-zinc-400 max-w-md">
              Drop any MP4, WebM, or MOV file from your device. Processing stays inside your browser with zero upload wait.
            </p>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <label className="inline-flex items-center gap-2 rounded-xl bg-pink-600 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer hover:bg-pink-500 transition-colors whitespace-nowrap shrink-0">
                <Upload className="h-4 w-4" aria-hidden="true" />
                <span>Choose Video File</span>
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
          <div className="rounded-2xl border border-white/10 bg-[#090510] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-white/10 text-xs text-zinc-400">
              <div className="truncate max-w-[260px] text-white font-medium">
                {videoFile?.name || 'Loaded Video'}
              </div>
              <div className="flex items-center gap-3 tabular-nums">
                {videoFile && <span>{formatBytes(videoFile.size)}</span>}
                <span aria-hidden="true">·</span>
                <span>{formatTimecode(duration)} total</span>
                <label className="text-pink-400 hover:text-pink-300 underline underline-offset-4 cursor-pointer whitespace-nowrap">
                  Replace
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
              </div>
            </div>

            {/* Live Aspect Preview Container */}
            <div className="flex items-center justify-center bg-black/60 rounded-xl p-3 min-h-[280px]">
              <div
                className={`relative overflow-hidden rounded-lg bg-black flex items-center justify-center ${previewAspectClass}`}
              >
                <video
                  ref={videoRef}
                  src={videoUrl}
                  playsInline
                  onLoadedMetadata={handleLoadedMetadata}
                  onTimeUpdate={handleTimeUpdate}
                  onEnded={() => setPlaying(false)}
                  className="h-full w-full object-cover"
                />

                {caption.text.trim() && (
                  <div
                    className={`pointer-events-none absolute inset-x-4 flex justify-center text-center ${captionVerticalClass}`}
                  >
                    <span
                      style={{
                        color: caption.textColor,
                        fontSize: `${Math.max(13, Math.round(caption.fontSize * 0.45))}px`,
                        textShadow:
                          caption.style === 'shadow'
                            ? '0 2px 10px rgba(0,0,0,0.9)'
                            : undefined,
                      }}
                      className={`font-display font-bold leading-snug px-3 py-1.5 rounded-lg max-w-full break-words ${
                        caption.style === 'boxed' ? 'bg-[#090510]/85' : ''
                      }`}
                    >
                      {caption.text}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Playback & Trim Scrubber */}
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={togglePlay}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/15 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {playing ? (
                      <>
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Play Clip</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStartTime(0);
                      setEndTime(duration);
                      if (videoRef.current) videoRef.current.currentTime = 0;
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-zinc-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Reset Trim</span>
                  </button>
                </div>

                <div className="font-mono text-xs text-zinc-300 tabular-nums">
                  {formatTimecode(currentTime)} / {formatTimecode(Math.max(0, endTime - startTime))} clip
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <label className="block text-xs text-zinc-400">
                  <div className="flex items-center justify-between mb-1">
                    <span>Trim Start</span>
                    <span className="font-mono text-white tabular-nums">
                      {formatTimecode(startTime)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0.5, duration)}
                    step={0.1}
                    value={startTime}
                    onChange={(e) => handleStartChange(Number(e.target.value))}
                    className="w-full accent-pink-500 cursor-pointer"
                  />
                </label>

                <label className="block text-xs text-zinc-400">
                  <div className="flex items-center justify-between mb-1">
                    <span>Trim End</span>
                    <span className="font-mono text-white tabular-nums">
                      {formatTimecode(endTime)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0.5, duration)}
                    step={0.1}
                    value={endTime}
                    onChange={(e) => handleEndChange(Number(e.target.value))}
                    className="w-full accent-pink-500 cursor-pointer"
                  />
                </label>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Right: Aspect Ratio, Caption Controls & Export */}
      <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-[#090510] p-5 space-y-5">
        <div>
          <p className="text-xs font-semibold text-zinc-300 mb-2.5">Export Aspect Ratio</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2">
            {ASPECT_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAspect(opt.id)}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                  aspect === opt.id
                    ? 'border-pink-500 bg-pink-600/20 text-white'
                    : 'border-white/10 bg-white/5 text-zinc-400 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-white/10 space-y-3.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-zinc-300">
            <Type className="h-4 w-4 text-pink-400" aria-hidden="true" />
            <span>Burned-In Caption Overlay</span>
          </div>

          <input
            type="text"
            value={caption.text}
            onChange={(e) => setCaption({ ...caption, text: e.target.value })}
            placeholder="Enter caption text (leave blank for none)..."
            aria-label="Caption text"
            className="w-full rounded-xl border border-white/15 bg-[#120A1E] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-pink-500"
          />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Position</label>
              <select
                value={caption.position}
                onChange={(e) =>
                  setCaption({ ...caption, position: e.target.value as CaptionPosition })
                }
                className="w-full rounded-xl border border-white/15 bg-[#120A1E] px-3 py-2 text-xs text-white outline-none focus:border-pink-500"
              >
                <option value="bottom">Bottom Safe Zone</option>
                <option value="center">Center</option>
                <option value="top">Top</option>
              </select>
            </div>

            <div>
              <label className="block text-xs text-zinc-400 mb-1.5">Caption Style</label>
              <select
                value={caption.style}
                onChange={(e) =>
                  setCaption({ ...caption, style: e.target.value as CaptionStyle })
                }
                className="w-full rounded-xl border border-white/15 bg-[#120A1E] px-3 py-2 text-xs text-white outline-none focus:border-pink-500"
              >
                <option value="boxed">Solid Dark Box</option>
                <option value="shadow">Drop Shadow</option>
                <option value="minimal">Clean Minimal</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 items-center">
            <label className="block text-xs text-zinc-400">
              <div className="flex items-center justify-between mb-1">
                <span>Font Size</span>
                <span className="font-mono text-white tabular-nums">{caption.fontSize}px</span>
              </div>
              <input
                type="range"
                min={22}
                max={54}
                step={2}
                value={caption.fontSize}
                onChange={(e) =>
                  setCaption({ ...caption, fontSize: Number(e.target.value) })
                }
                className="w-full accent-pink-500 cursor-pointer"
              />
            </label>

            <div>
              <span className="block text-xs text-zinc-400 mb-1.5">Text Color</span>
              <div className="flex items-center gap-2">
                {['#FFFFFF', '#FDE047', '#F472B6', '#38BDF8'].map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    aria-label={`Set caption color ${hex}`}
                    onClick={() => setCaption({ ...caption, textColor: hex })}
                    style={{ backgroundColor: hex }}
                    className={`h-7 w-7 rounded-lg border transition-transform cursor-pointer ${
                      caption.textColor === hex
                        ? 'border-pink-400 scale-110'
                        : 'border-white/20'
                    }`}
                  />
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-white/10">
          {exportError && (
            <p className="mb-3 text-xs text-rose-400" role="alert">
              {exportError}
            </p>
          )}

          {exporting && (
            <div className="mb-3">
              <div className="flex items-center justify-between text-xs text-zinc-300 mb-1.5">
                <span>Rendering clip &amp; burning captions</span>
                <span className="font-mono tabular-nums">{exportProgress}%</span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full bg-pink-500 transition-all duration-150"
                  style={{ width: `${exportProgress}%` }}
                />
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={!videoUrl || exporting}
            onClick={handleExport}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-pink-600 px-5 py-3 text-sm font-bold text-white whitespace-nowrap transition-colors hover:bg-pink-500 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
          >
            {exporting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Exporting Clip ({exportProgress}%)</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Export &amp; Download Clip</span>
              </>
            )}
          </button>
          <p className="mt-2 text-[11px] text-zinc-500 text-center">
            Exports in real time with burned-in captions and mixed audio track.
          </p>
        </div>
      </div>
    </div>
  );
}
