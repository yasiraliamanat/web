import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Film,
  Link2,
  Loader2,
  Music,
  Scissors,
  Upload,
} from 'lucide-react';
import type { AspectPreset, CaptionSettings, InspectResult } from '../types/studio';
import {
  decodeAudioAndPeaks,
  encodeAudioSegment,
  exportTrimmedClip,
  formatBytes,
  formatTimecode,
  triggerBlobDownload,
} from '../utils/mediaEngine';

const MIN_DURATION_SECONDS = 1800; // 30 minutes

interface LongVideoStudioProps {
  onBackHome: () => void;
}

export function LongVideoStudio({ onBackHome }: LongVideoStudioProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [linkInput, setLinkInput] = useState('');
  const [inspectLoading, setInspectLoading] = useState(false);
  const [inspectError, setInspectError] = useState<string | null>(null);
  const [inspected, setInspected] = useState<InspectResult | null>(null);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState(0);
  const [metadataLoaded, setMetadataLoaded] = useState(false);

  // Song / Audio Banao state
  const [songStart, setSongStart] = useState(0);
  const [songEnd, setSongEnd] = useState(210);
  const [songBitrate, setSongBitrate] = useState<128 | 192 | 320>(320);
  const [extractingSong, setExtractingSong] = useState(false);
  const [songError, setSongError] = useState<string | null>(null);

  // Shorts Banao state
  const [shortLength, setShortLength] = useState<30 | 60>(30);
  const [shortStart, setShortStart] = useState(0);
  const [shortAspect, setShortAspect] = useState<AspectPreset>('9:16');
  const [shortCaption, setShortCaption] = useState('');
  const [exportingShort, setExportingShort] = useState(false);
  const [shortProgress, setShortProgress] = useState(0);
  const [shortError, setShortError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (videoUrl && videoUrl.startsWith('blob:')) {
        URL.revokeObjectURL(videoUrl);
      }
    };
  }, [videoUrl]);

  const isLongEnough = metadataLoaded && duration >= MIN_DURATION_SECONDS;

  const handleFileSelected = (file: File) => {
    if (videoUrl && videoUrl.startsWith('blob:')) {
      URL.revokeObjectURL(videoUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoUrl(nextUrl);
    setDuration(0);
    setMetadataLoaded(false);
    setSongError(null);
    setShortError(null);
    setInspectError(null);
  };

  const handleLinkInspect = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = linkInput.trim();
    if (!trimmed) {
      setInspectError('Paste a long video link (30+ minutes) or upload a video file below.');
      return;
    }

    setInspectLoading(true);
    setInspectError(null);
    try {
      const res = await fetch('/api/inspect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: trimmed }),
      });
      const data = (await res.json()) as InspectResult;
      if (!res.ok || !data.ok) {
        setInspected(null);
        setInspectError(data.error || 'Could not inspect that link.');
        return;
      }
      setInspected(data);

      // If a direct stream URL is available, try loading it into the video element
      if (data.streams.length > 0) {
        const streamUrl = data.streams[0].url;
        const proxyUrl = `/api/proxy-download?url=${encodeURIComponent(streamUrl)}&filename=long-video.mp4`;
        const mediaRes = await fetch(proxyUrl);
        if (mediaRes.ok) {
          const blob = await mediaRes.blob();
          const file = new File([blob], `${data.title.slice(0, 40) || 'long-video'}.mp4`, {
            type: blob.type || 'video/mp4',
          });
          handleFileSelected(file);
        }
      }
    } catch {
      setInspectError('Network error while inspecting the video link.');
    } finally {
      setInspectLoading(false);
    }
  };

  const handleLoadedMetadata = () => {
    const vid = videoRef.current;
    if (!vid) return;
    const dur = Number.isFinite(vid.duration) ? vid.duration : 0;
    setDuration(dur);
    setMetadataLoaded(true);
    setSongStart(0);
    setSongEnd(Math.min(dur, 240));
    setShortStart(0);
  };

  const handleDownloadMp3Song = async () => {
    if (!videoFile || !isLongEnough || extractingSong) return;
    setExtractingSong(true);
    setSongError(null);

    try {
      const { audioBuffer } = await decodeAudioAndPeaks(videoFile);
      const safeStart = Math.max(0, Math.min(songStart, audioBuffer.duration - 1));
      const safeEnd = Math.max(safeStart + 1, Math.min(songEnd, audioBuffer.duration));
      const blob = encodeAudioSegment({
        audioBuffer,
        startTime: safeStart,
        endTime: safeEnd,
        format: 'mp3',
        kbps: songBitrate,
      });
      const base = videoFile.name.replace(/\.[^.]+$/, '') || 'long-video';
      triggerBlobDownload(blob, `${base}-song.mp3`);
    } catch (err) {
      setSongError(
        err instanceof Error
          ? err.message
          : 'Could not decode audio track from this video.'
      );
    } finally {
      setExtractingSong(false);
    }
  };

  const handleDownloadShortClip = async () => {
    if (!videoUrl || !isLongEnough || exportingShort) return;
    setExportingShort(true);
    setShortProgress(0);
    setShortError(null);

    const end = Math.min(duration, shortStart + shortLength);
    const caption: CaptionSettings = {
      text: shortCaption,
      position: 'bottom',
      style: 'boxed',
      fontSize: 34,
      textColor: '#FFFFFF',
      accentColor: '#EC4899',
    };

    try {
      const { blob, extension } = await exportTrimmedClip({
        sourceUrl: videoUrl,
        startTime: shortStart,
        endTime: end,
        aspect: shortAspect,
        caption,
        onProgress: setShortProgress,
      });
      const base = videoFile?.name.replace(/\.[^.]+$/, '') || 'long-video';
      triggerBlobDownload(blob, `${base}-short-${shortLength}s.${extension}`);
    } catch (err) {
      setShortError(
        err instanceof Error ? err.message : 'Failed to export short clip.'
      );
    } finally {
      setExportingShort(false);
    }
  };

  const jumpMarkers =
    duration > 0
      ? [0, 300, 600, 900, 1200, 1500].filter((sec) => sec + shortLength <= duration)
      : [];

  return (
    <section className="mx-auto max-w-[1200px] px-5 pt-8 pb-16 space-y-8">
      <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between border-b border-white/10 pb-6">
        <div>
          <p className="text-xs font-bold text-pink-400 tracking-wide">
            Long Video Tools · Minimum 30 Minutes Required
          </p>
          <h1 className="mt-2 font-display text-3xl md:text-4xl font-extrabold tracking-tight text-white">
            Long Video Se Song + Shorts Banao
          </h1>
          <p className="mt-2 text-sm md:text-base text-zinc-300 max-w-2xl">
            Paste a long video link or upload a 30+ minute video file to extract an MP3 song and cut 30-second or 60-second vertical Shorts.
          </p>
        </div>

        <button
          type="button"
          onClick={onBackHome}
          className="rounded-xl border border-white/15 bg-white/5 px-4 py-2 text-xs font-semibold text-zinc-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Back to Home
        </button>
      </div>

      {/* Input & File Upload Box */}
      <div className="rounded-2xl border border-white/15 bg-[#120A1E] p-6 space-y-5">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <form onSubmit={handleLinkInspect} className="lg:col-span-7 flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Link2
                className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400"
                aria-hidden="true"
              />
              <input
                type="url"
                value={linkInput}
                onChange={(e) => setLinkInput(e.target.value)}
                placeholder="Paste 30+ Min Video Link Here..."
                aria-label="Long video URL"
                className="w-full rounded-xl border border-white/15 bg-[#090510] py-3.5 pl-11 pr-4 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-pink-500"
              />
            </div>

            <button
              type="submit"
              disabled={inspectLoading}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-white/10 border border-white/15 px-5 py-3.5 text-sm font-bold text-white whitespace-nowrap shrink-0 hover:bg-pink-600 hover:border-pink-500 transition-colors cursor-pointer"
            >
              {inspectLoading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Checking</span>
                </>
              ) : (
                <span>Inspect Link</span>
              )}
            </button>
          </form>

          <div className="lg:col-span-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
            <label className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 px-5 py-3.5 text-sm font-bold text-white cursor-pointer hover:opacity-95 transition-opacity whitespace-nowrap shrink-0">
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Upload 30+ Min Video</span>
              <input
                type="file"
                accept="video/*"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileSelected(f);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </div>

        {/* Duration Validation Status */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#090510] px-4 py-3 text-xs">
          <div className="flex items-center gap-2 text-zinc-300">
            <Clock className="h-4 w-4 text-pink-400 shrink-0" aria-hidden="true" />
            <span>
              Minimum video length: <strong className="text-white font-mono">30:00</strong> (30 minutes)
            </span>
          </div>

          {videoFile && metadataLoaded && (
            <div className="flex items-center gap-2">
              {isLongEnough ? (
                <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-400">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Ready ({formatTimecode(duration)} · {formatBytes(videoFile.size)})
                  </span>
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 font-semibold text-rose-400">
                  <AlertCircle className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Too short ({formatTimecode(duration)}) — upload a 30+ minute video
                  </span>
                </span>
              )}
            </div>
          )}
        </div>

        {inspectError && (
          <p className="text-xs text-rose-400" role="alert">
            {inspectError}
          </p>
        )}

        {inspected && (
          <div className="rounded-xl border border-white/10 bg-[#090510] p-4 text-xs text-zinc-300 space-y-1.5">
            <p className="font-semibold text-white">{inspected.title}</p>
            {inspected.accessNote && <p className="text-zinc-400">{inspected.accessNote}</p>}
          </div>
        )}

        {/* Hidden or Compact Source Video Player */}
        {videoUrl && (
          <div className="overflow-hidden rounded-xl border border-white/10 bg-black">
            <video
              ref={videoRef}
              src={videoUrl}
              controls
              playsInline
              onLoadedMetadata={handleLoadedMetadata}
              className="w-full max-h-[300px] object-contain"
            />
          </div>
        )}
      </div>

      {/* Two Output Cards: 1. Song / Audio Banao & 2. Shorts Banao */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Song / Audio Banao */}
        <article className="rounded-2xl border border-white/15 bg-[#120A1E] p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-pink-600/20 border border-pink-500/40">
                  <Music className="h-5 w-5 text-pink-400" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    1. Song / Audio Banao
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Extract MP3 Song from your 30+ minute video
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs text-zinc-400">
                <div className="flex justify-between mb-1">
                  <span>Song Start</span>
                  <span className="font-mono text-white tabular-nums">{formatTimecode(songStart)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, duration)}
                  step={1}
                  disabled={!isLongEnough}
                  value={songStart}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setSongStart(Math.min(val, Math.max(0, songEnd - 5)));
                  }}
                  className="w-full accent-pink-500 cursor-pointer disabled:opacity-40"
                />
              </label>

              <label className="block text-xs text-zinc-400">
                <div className="flex justify-between mb-1">
                  <span>Song End</span>
                  <span className="font-mono text-white tabular-nums">{formatTimecode(songEnd)}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={Math.max(1, duration)}
                  step={1}
                  disabled={!isLongEnough}
                  value={songEnd}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setSongEnd(Math.max(val, Math.min(duration, songStart + 5)));
                  }}
                  className="w-full accent-pink-500 cursor-pointer disabled:opacity-40"
                />
              </label>
            </div>

            <div>
              <p className="text-xs font-semibold text-zinc-300 mb-2">MP3 Bitrate</p>
              <div className="grid grid-cols-3 gap-2">
                {([128, 192, 320] as const).map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setSongBitrate(rate)}
                    className={`rounded-xl border px-3 py-2 font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                      songBitrate === rate
                        ? 'border-pink-500 bg-pink-600/20 text-white'
                        : 'border-white/10 bg-[#090510] text-zinc-400 hover:text-white'
                    }`}
                  >
                    {rate} kbps
                  </button>
                ))}
              </div>
            </div>

            {songError && (
              <p className="text-xs text-rose-400" role="alert">
                {songError}
              </p>
            )}
          </div>

          <button
            type="button"
            disabled={!isLongEnough || extractingSong}
            onClick={handleDownloadMp3Song}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-purple-600 to-pink-600 px-5 py-3 text-sm font-bold text-white whitespace-nowrap transition-opacity hover:opacity-95 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            {extractingSong ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Creating MP3 Song...</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download MP3 Song</span>
              </>
            )}
          </button>
        </article>

        {/* 2. Shorts Banao (30 sec / 60 sec) */}
        <article className="rounded-2xl border border-white/15 bg-[#120A1E] p-6 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-purple-600/20 border border-purple-500/40">
                <Scissors className="h-5 w-5 text-pink-400" aria-hidden="true" />
              </div>
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  2. Shorts Banao (30s / 60s)
                </h2>
                <p className="text-xs text-zinc-400">
                  Cut 30 sec or 60 sec Short Clips from the same 30+ minute video
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <p className="text-xs font-semibold text-zinc-300 mb-2">Short Duration</p>
                <div className="grid grid-cols-2 gap-2">
                  {([30, 60] as const).map((len) => (
                    <button
                      key={len}
                      type="button"
                      onClick={() => setShortLength(len)}
                      className={`rounded-xl border px-3 py-2 font-mono text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                        shortLength === len
                          ? 'border-pink-500 bg-pink-600/20 text-white'
                          : 'border-white/10 bg-[#090510] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {len} sec
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-xs font-semibold text-zinc-300 mb-2">Aspect Format</p>
                <div className="grid grid-cols-2 gap-2">
                  {(['9:16', '16:9'] as const).map((asp) => (
                    <button
                      key={asp}
                      type="button"
                      onClick={() => setShortAspect(asp)}
                      className={`rounded-xl border px-3 py-2 font-mono text-xs font-bold tabular-nums transition-colors cursor-pointer ${
                        shortAspect === asp
                          ? 'border-pink-500 bg-pink-600/20 text-white'
                          : 'border-white/10 bg-[#090510] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {asp}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="block text-xs text-zinc-400">
              <div className="flex justify-between mb-1">
                <span>Short Clip Start Point</span>
                <span className="font-mono text-white tabular-nums">
                  {formatTimecode(shortStart)} → {formatTimecode(Math.min(duration || shortLength, shortStart + shortLength))}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(1, duration - shortLength)}
                step={1}
                disabled={!isLongEnough}
                value={shortStart}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setShortStart(val);
                  if (videoRef.current) videoRef.current.currentTime = val;
                }}
                className="w-full accent-pink-500 cursor-pointer disabled:opacity-40"
              />
            </label>

            {jumpMarkers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {jumpMarkers.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    disabled={!isLongEnough}
                    onClick={() => {
                      setShortStart(sec);
                      if (videoRef.current) videoRef.current.currentTime = sec;
                    }}
                    className="rounded-lg border border-white/10 bg-[#090510] px-2.5 py-1 font-mono text-[11px] text-zinc-300 hover:border-pink-500 hover:text-white cursor-pointer"
                  >
                    @{Math.floor(sec / 60)}m
                  </button>
                ))}
              </div>
            )}

            <input
              type="text"
              value={shortCaption}
              onChange={(e) => setShortCaption(e.target.value)}
              placeholder="Optional burned-in caption for Short..."
              aria-label="Short clip caption"
              className="w-full rounded-xl border border-white/15 bg-[#090510] px-3.5 py-2.5 text-xs text-white placeholder:text-zinc-500 outline-none focus:border-pink-500"
            />

            {shortError && (
              <p className="text-xs text-rose-400" role="alert">
                {shortError}
              </p>
            )}

            {exportingShort && (
              <div>
                <div className="flex justify-between text-xs text-zinc-300 mb-1">
                  <span>Rendering {shortLength}s Short Clip</span>
                  <span className="font-mono tabular-nums">{shortProgress}%</span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-pink-500 transition-all duration-150"
                    style={{ width: `${shortProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!isLongEnough || exportingShort}
            onClick={handleDownloadShortClip}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-pink-600 px-5 py-3 text-sm font-bold text-white whitespace-nowrap transition-colors hover:bg-pink-500 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            {exportingShort ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Exporting Short ({shortProgress}%)</span>
              </>
            ) : (
              <>
                <Film className="h-4 w-4" aria-hidden="true" />
                <span>Download {shortLength}s Short Clip</span>
              </>
            )}
          </button>
        </article>
      </div>
    </section>
  );
}
