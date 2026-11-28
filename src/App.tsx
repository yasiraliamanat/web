import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Download,
  Film,
  Loader2,
  Music,
  Play,
  Plus,
  Scissors,
  Upload,
} from 'lucide-react';
import { AdPlaceholder } from './components/AdPlaceholder';
import {
  decodeAudioAndPeaks,
  encodeAudioSegment,
  exportTrimmedClip,
  formatBytes,
  triggerBlobDownload,
} from './utils/mediaEngine';

type PageId = 'home' | 'about' | 'contact' | 'privacy' | 'terms';
type ShortSize = 15 | 30 | 45 | 60;

interface UploadedVideo {
  id: string;
  file: File;
  url: string;
  name: string;
  size: number;
  duration: number;
}

interface ShortPart {
  index: number;
  startTime: number;
  endTime: number;
  label: string;
  rangeText: string;
}

interface Mp3Result {
  url: string;
  blob: Blob;
  filename: string;
  duration: number;
}

function formatClock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.round(seconds);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function buildShortParts(duration: number, size: ShortSize): ShortPart[] {
  if (!Number.isFinite(duration) || duration <= 0.5) return [];
  const parts: ShortPart[] = [];
  let cursor = 0;
  let idx = 1;

  while (cursor < duration - 0.25) {
    const remaining = duration - cursor;
    if (remaining < 1.5 && parts.length > 0) {
      parts[parts.length - 1].endTime = duration;
      parts[parts.length - 1].rangeText = `${formatClock(parts[parts.length - 1].startTime)} - ${formatClock(duration)}`;
      break;
    }
    const end = Math.min(duration, cursor + size);
    parts.push({
      index: idx,
      startTime: cursor,
      endTime: end,
      label: `Short ${idx}`,
      rangeText: `${formatClock(cursor)} - ${formatClock(end)}`,
    });
    cursor = end;
    idx += 1;
  }

  return parts;
}

const ADS_TXT_LINE = 'google.com, pub-2859182728126467, DIRECT, f08c47fec0942fa0';

export default function App() {
  if (typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/ads.txt') {
    return (
      <pre className="m-0 p-2 min-h-screen bg-white text-black font-mono text-sm whitespace-pre-wrap">
        {ADS_TXT_LINE}
      </pre>
    );
  }

  return <MainApp />;
}

function MainApp() {
  const [page, setPage] = useState<PageId>('home');

  // Multi-video state (allows uploading 1st, 2nd, or more MP4 videos without reloading)
  const [videos, setVideos] = useState<UploadedVideo[]>([]);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);

  // Shorts Maker state
  const [shortSize, setShortSize] = useState<ShortSize>(30);
  const [startTime, setStartTime] = useState<number>(0);
  const [endTime, setEndTime] = useState<number>(30);
  const [currentPlayhead, setCurrentPlayhead] = useState<number>(0);
  const [segmentPlayEnd, setSegmentPlayEnd] = useState<number | null>(null);
  const [cuttingId, setCuttingId] = useState<string | null>(null);
  const [cutProgress, setCutProgress] = useState<number>(0);
  const [cutCache, setCutCache] = useState<Record<string, { blob: Blob; extension: string }>>({});
  const [shortsError, setShortsError] = useState<string | null>(null);

  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const videosRef = useRef<UploadedVideo[]>([]);
  videosRef.current = videos;

  // Video to Audio (MP3) state
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioBitrate, setAudioBitrate] = useState<128 | 192 | 320>(192);
  const [convertingMp3, setConvertingMp3] = useState<boolean>(false);
  const [mp3Result, setMp3Result] = useState<Mp3Result | null>(null);
  const [mp3Error, setMp3Error] = useState<string | null>(null);

  // Contact form feedback state
  const [contactSent, setContactSent] = useState<boolean>(false);

  const activeVideo = useMemo(
    () => videos.find((v) => v.id === activeVideoId) ?? null,
    [videos, activeVideoId]
  );

  // Cleanup blob URLs on unmount
  useEffect(() => {
    return () => {
      videosRef.current.forEach((v) => {
        if (v.url.startsWith('blob:')) URL.revokeObjectURL(v.url);
      });
    };
  }, []);

  useEffect(() => {
    return () => {
      if (mp3Result?.url.startsWith('blob:')) {
        URL.revokeObjectURL(mp3Result.url);
      }
    };
  }, [mp3Result]);

  // Reset timeline selection when active video or clip size changes
  useEffect(() => {
    if (!activeVideo || activeVideo.duration <= 0) {
      setStartTime(0);
      setEndTime(shortSize);
      return;
    }
    setStartTime(0);
    setEndTime(Math.min(activeVideo.duration, shortSize));
    setCurrentPlayhead(0);
    setSegmentPlayEnd(null);
  }, [activeVideo?.id, activeVideo?.duration, shortSize]);

  const shortParts = useMemo(
    () => (activeVideo ? buildShortParts(activeVideo.duration, shortSize) : []),
    [activeVideo, shortSize]
  );

  const handleUploadVideo = (file: File) => {
    if (!file.type.startsWith('video/') && !/\.(mp4|mov|webm|mkv|m4v)$/i.test(file.name)) {
      setShortsError('Please select a valid MP4 or video file.');
      return;
    }

    setShortsError(null);
    const id = `vid-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const url = URL.createObjectURL(file);

    const nextVideo: UploadedVideo = {
      id,
      file,
      url,
      name: file.name,
      size: file.size,
      duration: 0,
    };

    setVideos((prev) => [...prev, nextVideo]);
    setActiveVideoId(id);
    setAudioFile((prev) => prev ?? file);
  };

  const handleVideoMetadata = (dur: number) => {
    if (!activeVideoId || !Number.isFinite(dur) || dur <= 0) return;
    setVideos((prev) =>
      prev.map((v) => (v.id === activeVideoId ? { ...v, duration: dur } : v))
    );
    setStartTime(0);
    setEndTime(Math.min(dur, shortSize));
  };

  const handlePreviewRange = (s: number, e: number) => {
    const vid = previewVideoRef.current;
    if (!vid || !activeVideo) return;
    setStartTime(s);
    setEndTime(e);
    setSegmentPlayEnd(e);
    vid.currentTime = s;
    vid.play().catch(() => undefined);
  };

  const handleDownloadShort = async (
    s: number,
    e: number,
    cacheKey: string,
    fileSuffix: string
  ) => {
    if (!activeVideo || cuttingId) return;
    setShortsError(null);

    const cached = cutCache[cacheKey];
    if (cached) {
      const base = activeVideo.name.replace(/\.[^.]+$/, '') || 'clip';
      triggerBlobDownload(cached.blob, `${base}-${fileSuffix}.${cached.extension}`);
      return;
    }

    setCuttingId(cacheKey);
    setCutProgress(0);

    try {
      const result = await exportTrimmedClip({
        sourceUrl: activeVideo.url,
        startTime: s,
        endTime: Math.max(s + 0.5, e),
        aspect: '9:16',
        caption: {
          text: '',
          position: 'bottom',
          style: 'boxed',
          fontSize: 32,
          textColor: '#FFFFFF',
          accentColor: '#10B981',
        },
        onProgress: setCutProgress,
      });

      setCutCache((prev) => ({ ...prev, [cacheKey]: result }));
      const base = activeVideo.name.replace(/\.[^.]+$/, '') || 'clip';
      triggerBlobDownload(result.blob, `${base}-${fileSuffix}.${result.extension}`);
    } catch (err) {
      setShortsError(err instanceof Error ? err.message : 'Unable to export this Short clip.');
    } finally {
      setCuttingId(null);
    }
  };

  const handleConvertToMp3 = async (targetFile: File | null) => {
    const fileToConvert = targetFile ?? audioFile ?? activeVideo?.file ?? null;
    if (!fileToConvert || convertingMp3) {
      setMp3Error('Please upload a video file first to convert to MP3.');
      return;
    }

    setConvertingMp3(true);
    setMp3Error(null);

    try {
      const { audioBuffer } = await decodeAudioAndPeaks(fileToConvert);
      const mp3Blob = encodeAudioSegment({
        audioBuffer,
        startTime: 0,
        endTime: audioBuffer.duration,
        format: 'mp3',
        kbps: audioBitrate,
      });

      if (mp3Result?.url.startsWith('blob:')) {
        URL.revokeObjectURL(mp3Result.url);
      }

      const nextUrl = URL.createObjectURL(mp3Blob);
      const baseName = fileToConvert.name.replace(/\.[^.]+$/, '') || 'audio';
      setMp3Result({
        url: nextUrl,
        blob: mp3Blob,
        filename: `${baseName}-${audioBitrate}kbps.mp3`,
        duration: audioBuffer.duration,
      });
    } catch (err) {
      setMp3Error(
        err instanceof Error
          ? err.message
          : 'Could not extract audio track from this video.'
      );
    } finally {
      setConvertingMp3(false);
    }
  };

  const navItems: { id: PageId; label: string }[] = [
    { id: 'home', label: 'Home' },
    { id: 'about', label: 'About' },
    { id: 'contact', label: 'Contact' },
    { id: 'privacy', label: 'Privacy Policy' },
    { id: 'terms', label: 'Terms' },
  ];

  return (
    <div className="min-h-screen bg-black text-white flex flex-col font-sans">
      {/* Header Navigation */}
      <header className="sticky top-0 z-40 border-b border-zinc-800 bg-black/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1100px] flex-wrap items-center justify-between gap-3 px-4 py-3.5">
          <button
            type="button"
            onClick={() => setPage('home')}
            className="flex items-center gap-2.5 text-left cursor-pointer"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-emerald-400">
              <Scissors className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-white block leading-none">
                TheClipMaker.com
              </span>
              <span className="text-[11px] text-zinc-400">
                Shorts Cutter &amp; Video to MP3
              </span>
            </div>
          </button>

          <nav aria-label="Site navigation" className="flex flex-wrap items-center gap-1 sm:gap-2">
            {navItems.map((item) => {
              const active = page === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setPage(item.id);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-emerald-500 text-black font-bold'
                      : 'text-zinc-300 hover:bg-zinc-900 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="flex-1 pb-12">
        {/* Google AdSense Top Slot */}
        <AdPlaceholder position="top" />

        {page === 'home' && (
          <div className="mx-auto max-w-[1100px] px-4 space-y-8">
            {/* Hero Title */}
            <section className="text-center pt-2">
              <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
                MP4 Video to Shorts &amp; MP3 Converter
              </h1>
              <p className="mt-2 text-xs sm:text-sm text-zinc-400 max-w-2xl mx-auto">
                Upload up to 10-minute MP4 videos, cut 15s / 30s / 45s / 60s Shorts with custom Start &amp; End timeline, or convert Video to MP3 — 100% fast &amp; free in your browser.
              </p>
            </section>

            {/* MAIN TOOL: 10-Min MP4 to Shorts Cutter */}
            <section aria-label="MP4 to Shorts Cutter" className="rounded-2xl border border-zinc-800 bg-[#0b0b0e] p-4 sm:p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-4">
                <div className="flex items-center gap-2.5">
                  <Film className="h-5 w-5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">
                      1. 10-Minute Video to Shorts Maker
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Upload 1st or 2nd MP4 video anytime without reloading the page
                    </p>
                  </div>
                </div>

                <label className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-black hover:bg-emerald-400 transition-colors cursor-pointer shrink-0">
                  {videos.length > 0 ? <Plus className="h-4 w-4" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
                  <span>{videos.length > 0 ? 'Upload 2nd / New Video' : 'Upload MP4 Video (Up to 10 Min)'}</span>
                  <input
                    type="file"
                    accept="video/mp4,video/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadVideo(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>

              {/* Multi-Video Switcher (without page reload) */}
              {videos.length > 0 && (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-zinc-400 mr-1">Uploaded Videos:</span>
                  {videos.map((v, idx) => {
                    const isActive = v.id === activeVideoId;
                    return (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => setActiveVideoId(v.id)}
                        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                          isActive
                            ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                            : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        <span>Video {idx + 1}:</span>
                        <span className="max-w-[140px] truncate">{v.name}</span>
                        {v.duration > 0 && (
                          <span className="font-mono text-[11px] text-zinc-400">
                            ({formatClock(v.duration)})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {!activeVideo ? (
                <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-zinc-800 bg-black/70 p-8 sm:p-10 text-center hover:border-emerald-500/60 transition-colors cursor-pointer">
                  <Upload className="h-8 w-8 text-emerald-400 mb-3" aria-hidden="true" />
                  <span className="text-sm sm:text-base font-bold text-white">
                    Tap to Upload MP4 Video (Up to 10 Minutes)
                  </span>
                  <span className="mt-1 text-xs text-zinc-400">
                    Works on mobile &amp; desktop · Fast browser cutting · No server upload wait
                  </span>
                  <input
                    type="file"
                    accept="video/mp4,video/*"
                    className="sr-only"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleUploadVideo(f);
                      e.target.value = '';
                    }}
                  />
                </label>
              ) : (
                <div className="space-y-6">
                  {/* Video Preview + Timeline + Start/End Controls */}
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    {/* Video Player */}
                    <div className="lg:col-span-7 space-y-3">
                      <div className="overflow-hidden rounded-xl border border-zinc-800 bg-black aspect-video">
                        <video
                          ref={previewVideoRef}
                          src={activeVideo.url}
                          controls
                          playsInline
                          onLoadedMetadata={(e) => handleVideoMetadata(e.currentTarget.duration)}
                          onTimeUpdate={(e) => {
                            const t = e.currentTarget.currentTime;
                            setCurrentPlayhead(t);
                            if (segmentPlayEnd !== null && t >= segmentPlayEnd) {
                              e.currentTarget.pause();
                              setSegmentPlayEnd(null);
                            }
                          }}
                          className="h-full w-full object-contain"
                        />
                      </div>

                      {/* Visual Timeline Bar */}
                      {activeVideo.duration > 0 && (
                        <div className="rounded-xl border border-zinc-800 bg-black p-3 space-y-2">
                          <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
                            <span>Timeline · Playhead: {formatClock(currentPlayhead)}</span>
                            <span>Total: {formatClock(activeVideo.duration)}</span>
                          </div>

                          <div
                            role="slider"
                            aria-label="Video timeline scrubber"
                            aria-valuemin={0}
                            aria-valuemax={Math.round(activeVideo.duration)}
                            aria-valuenow={Math.round(currentPlayhead)}
                            tabIndex={0}
                            onClick={(e) => {
                              const rect = e.currentTarget.getBoundingClientRect();
                              const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
                              const target = ratio * activeVideo.duration;
                              if (previewVideoRef.current) {
                                previewVideoRef.current.currentTime = target;
                              }
                              setCurrentPlayhead(target);
                            }}
                            className="relative h-7 w-full rounded-lg bg-zinc-900 border border-zinc-800 overflow-hidden cursor-pointer"
                          >
                            {/* Active Start-End Highlight */}
                            <div
                              className="absolute top-0 bottom-0 bg-emerald-500/30 border-x-2 border-emerald-400"
                              style={{
                                left: `${(startTime / activeVideo.duration) * 100}%`,
                                width: `${Math.max(1, ((endTime - startTime) / activeVideo.duration) * 100)}%`,
                              }}
                            />
                            {/* Playhead Marker */}
                            <div
                              className="absolute top-0 bottom-0 w-0.5 bg-white"
                              style={{
                                left: `${(currentPlayhead / activeVideo.duration) * 100}%`,
                              }}
                            />
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Controls: Short Length + Start/End Time Selector */}
                    <div className="lg:col-span-5 rounded-xl border border-zinc-800 bg-black p-4 space-y-5">
                      <div>
                        <p className="text-xs font-bold text-white mb-2 flex items-center gap-1.5">
                          <Clock className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                          <span>Select Short Length</span>
                        </p>
                        <div className="grid grid-cols-4 gap-2">
                          {([15, 30, 45, 60] as const).map((sec) => (
                            <button
                              key={sec}
                              type="button"
                              onClick={() => setShortSize(sec)}
                              className={`rounded-lg py-2 text-xs font-bold border transition-colors cursor-pointer ${
                                shortSize === sec
                                  ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                                  : 'border-zinc-800 bg-zinc-900 text-zinc-300 hover:border-zinc-700'
                              }`}
                            >
                              {sec}s
                            </button>
                          ))}
                        </div>
                      </div>

                      {activeVideo.duration > 0 && (
                        <div className="space-y-4 border-t border-zinc-800 pt-4">
                          <p className="text-xs font-bold text-white">
                            Custom Start Time &amp; End Time
                          </p>

                          <label className="block text-xs text-zinc-300 space-y-1.5">
                            <div className="flex justify-between font-mono">
                              <span>Start Time</span>
                              <span className="text-emerald-400">{formatClock(startTime)}</span>
                            </div>
                            <input
                              type="range"
                              min={0}
                              max={Math.max(0, activeVideo.duration - 1)}
                              step={1}
                              value={startTime}
                              onChange={(e) => {
                                const nextStart = Number(e.target.value);
                                setStartTime(nextStart);
                                if (endTime <= nextStart) {
                                  setEndTime(Math.min(activeVideo.duration, nextStart + shortSize));
                                }
                                if (previewVideoRef.current) {
                                  previewVideoRef.current.currentTime = nextStart;
                                }
                              }}
                              className="w-full accent-emerald-500 cursor-pointer"
                            />
                          </label>

                          <label className="block text-xs text-zinc-300 space-y-1.5">
                            <div className="flex justify-between font-mono">
                              <span>End Time</span>
                              <span className="text-emerald-400">{formatClock(endTime)}</span>
                            </div>
                            <input
                              type="range"
                              min={Math.min(activeVideo.duration, startTime + 1)}
                              max={activeVideo.duration}
                              step={1}
                              value={endTime}
                              onChange={(e) => {
                                const nextEnd = Number(e.target.value);
                                setEndTime(Math.max(startTime + 1, nextEnd));
                              }}
                              className="w-full accent-emerald-500 cursor-pointer"
                            />
                          </label>

                          <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400 bg-zinc-900 rounded-lg px-3 py-2">
                            <span>Selected Clip:</span>
                            <span className="text-white font-bold">
                              {formatClock(startTime)} → {formatClock(endTime)} ({Math.max(1, Math.round(endTime - startTime))}s)
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handlePreviewRange(startTime, endTime)}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 px-3 text-xs font-bold text-white hover:bg-zinc-800 cursor-pointer"
                            >
                              <Play className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                              <span>Preview</span>
                            </button>

                            <button
                              type="button"
                              disabled={Boolean(cuttingId)}
                              onClick={() =>
                                handleDownloadShort(
                                  startTime,
                                  endTime,
                                  `custom-${activeVideo.id}-${Math.round(startTime)}-${Math.round(endTime)}`,
                                  `short-${Math.round(startTime)}s-to-${Math.round(endTime)}s`
                                )
                              }
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 px-3 text-xs font-extrabold text-black hover:bg-emerald-400 disabled:opacity-50 cursor-pointer"
                            >
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {cuttingId === `custom-${activeVideo.id}-${Math.round(startTime)}-${Math.round(endTime)}`
                                  ? `${cutProgress}%`
                                  : 'Download'}
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {shortsError && (
                    <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
                      {shortsError}
                    </div>
                  )}

                  {/* Auto-Generated Shorts List (15s, 30s, 45s, 60s) */}
                  {shortParts.length > 0 && (
                    <div className="space-y-3 border-t border-zinc-800 pt-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="font-display text-base font-bold text-white">
                          Auto Shorts ({shortParts.length} Clips × {shortSize}s)
                        </h3>
                        <span className="text-xs text-zinc-400">
                          Click Play to preview or Download any Short clip
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        {shortParts.map((part) => {
                          const key = `part-${activeVideo.id}-${shortSize}-${part.index}`;
                          const isCutting = cuttingId === key;
                          const isSaved = Boolean(cutCache[key]);

                          return (
                            <div
                              key={key}
                              className="rounded-xl border border-zinc-800 bg-black p-3.5 flex flex-col justify-between gap-3 hover:border-emerald-500/50 transition-colors"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-bold text-emerald-400">
                                  {part.label}
                                </span>
                                <span className="font-mono text-xs text-zinc-300">
                                  {part.rangeText}
                                </span>
                              </div>

                              {isCutting && (
                                <div className="space-y-1">
                                  <div className="flex justify-between text-[11px] font-mono text-emerald-400">
                                    <span>Cutting...</span>
                                    <span>{cutProgress}%</span>
                                  </div>
                                  <div className="h-1.5 w-full rounded-full bg-zinc-800 overflow-hidden">
                                    <div
                                      className="h-full bg-emerald-500 transition-all duration-150"
                                      style={{ width: `${cutProgress}%` }}
                                    />
                                  </div>
                                </div>
                              )}

                              <div className="grid grid-cols-2 gap-2">
                                <button
                                  type="button"
                                  onClick={() => handlePreviewRange(part.startTime, part.endTime)}
                                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 py-2 text-xs font-semibold text-white hover:bg-zinc-800 cursor-pointer"
                                >
                                  <Play className="h-3 w-3 text-emerald-400" aria-hidden="true" />
                                  <span>Play</span>
                                </button>

                                <button
                                  type="button"
                                  disabled={Boolean(cuttingId)}
                                  onClick={() =>
                                    handleDownloadShort(
                                      part.startTime,
                                      part.endTime,
                                      key,
                                      `short-${part.index}-${shortSize}s`
                                    )
                                  }
                                  className={`inline-flex items-center justify-center gap-1 rounded-lg py-2 text-xs font-bold cursor-pointer disabled:opacity-50 ${
                                    isSaved
                                      ? 'bg-emerald-700 text-white hover:bg-emerald-600'
                                      : 'bg-emerald-500 text-black hover:bg-emerald-400'
                                  }`}
                                >
                                  {isCutting ? (
                                    <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                                  ) : (
                                    <Download className="h-3 w-3" aria-hidden="true" />
                                  )}
                                  <span>{isSaved ? 'Saved' : 'Download'}</span>
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Google AdSense Middle Slot */}
            <AdPlaceholder position="middle" />

            {/* SECOND TOOL: Video to Audio (MP3) */}
            <section aria-label="Video to Audio MP3 Converter" className="rounded-2xl border border-zinc-800 bg-[#0b0b0e] p-4 sm:p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-4">
                <div className="flex items-center gap-2.5">
                  <Music className="h-5 w-5 text-emerald-400 shrink-0" aria-hidden="true" />
                  <div>
                    <h2 className="font-display text-lg font-bold text-white">
                      2. Video to Audio (MP3 Converter)
                    </h2>
                    <p className="text-xs text-zinc-400">
                      Convert any MP4 video into high-quality MP3 audio directly in your browser
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                <div className="md:col-span-6 space-y-3">
                  <label className="flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-zinc-800 bg-black p-4 text-xs font-semibold text-zinc-200 hover:border-emerald-500/60 cursor-pointer">
                    <Upload className="h-4 w-4 text-emerald-400 shrink-0" aria-hidden="true" />
                    <span className="truncate">
                      {audioFile ? audioFile.name : 'Choose MP4 / Video File for MP3'}
                    </span>
                    <input
                      type="file"
                      accept="video/*"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) {
                          setAudioFile(f);
                          setMp3Result(null);
                          setMp3Error(null);
                        }
                        e.target.value = '';
                      }}
                    />
                  </label>

                  {activeVideo && audioFile !== activeVideo.file && (
                    <button
                      type="button"
                      onClick={() => {
                        setAudioFile(activeVideo.file);
                        setMp3Result(null);
                        setMp3Error(null);
                      }}
                      className="text-xs text-emerald-400 hover:text-emerald-300 underline underline-offset-4 cursor-pointer"
                    >
                      Use uploaded video ({activeVideo.name})
                    </button>
                  )}
                </div>

                <div className="md:col-span-3">
                  <p className="text-[11px] font-semibold text-zinc-400 mb-1.5">MP3 Quality</p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {([128, 192, 320] as const).map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setAudioBitrate(rate)}
                        className={`rounded-lg py-2 text-xs font-mono font-bold border cursor-pointer ${
                          audioBitrate === rate
                            ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                            : 'border-zinc-800 bg-black text-zinc-300'
                        }`}
                      >
                        {rate}k
                      </button>
                    ))}
                  </div>
                </div>

                <div className="md:col-span-3">
                  <button
                    type="button"
                    disabled={convertingMp3 || (!audioFile && !activeVideo)}
                    onClick={() => handleConvertToMp3(audioFile)}
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3.5 text-xs font-extrabold text-black hover:bg-emerald-400 disabled:opacity-40 cursor-pointer"
                  >
                    {convertingMp3 ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Converting...</span>
                      </>
                    ) : (
                      <>
                        <Music className="h-4 w-4" aria-hidden="true" />
                        <span>Convert to MP3</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {mp3Error && (
                <p role="alert" className="text-xs text-rose-400">
                  {mp3Error}
                </p>
              )}

              {mp3Result && (
                <div className="rounded-xl border border-emerald-500/30 bg-black p-4 flex flex-col sm:flex-row items-center justify-between gap-4">
                  <div className="w-full sm:flex-1 space-y-1.5">
                    <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>
                        MP3 Ready ({formatClock(mp3Result.duration)} · {formatBytes(mp3Result.blob.size)})
                      </span>
                    </div>
                    <audio controls src={mp3Result.url} className="w-full h-9" />
                  </div>

                  <button
                    type="button"
                    onClick={() => triggerBlobDownload(mp3Result.blob, mp3Result.filename)}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-xs font-extrabold text-black hover:bg-emerald-400 cursor-pointer shrink-0 w-full sm:w-auto"
                  >
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Download MP3</span>
                  </button>
                </div>
              )}
            </section>
          </div>
        )}

        {page === 'about' && (
          <section className="mx-auto max-w-[850px] px-4 py-6">
            <div className="rounded-2xl border border-zinc-800 bg-[#0b0b0e] p-6 sm:p-8 space-y-4">
              <h1 className="font-display text-2xl font-extrabold text-white">About TheClipMaker.com</h1>
              <p className="text-sm text-zinc-300 leading-relaxed">
                TheClipMaker.com is a fast, mobile-friendly browser video utility designed especially for creators in Pakistan and worldwide. Convert up to 10-minute MP4 videos into 15s, 30s, 45s, or 60s Shorts, trim custom Start and End timelines, and extract crisp MP3 audio tracks without uploading files to external servers.
              </p>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Everything runs locally in your browser using HTML5, Canvas, and Web Audio APIs for speed, low data usage, and complete privacy.
              </p>
            </div>
          </section>
        )}

        {page === 'contact' && (
          <section className="mx-auto max-w-[850px] px-4 py-6">
            <div className="rounded-2xl border border-zinc-800 bg-[#0b0b0e] p-6 sm:p-8 space-y-5">
              <h1 className="font-display text-2xl font-extrabold text-white">Contact Us</h1>
              <p className="text-sm text-zinc-300">
                Have questions, feedback, or feature requests for TheClipMaker.com? Send us a message below.
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setContactSent(true);
                }}
                className="space-y-4"
              >
                <input
                  type="text"
                  required
                  placeholder="Your Name"
                  className="w-full rounded-xl border border-zinc-800 bg-black px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-emerald-500"
                />
                <input
                  type="email"
                  required
                  placeholder="Your Email"
                  className="w-full rounded-xl border border-zinc-800 bg-black px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-emerald-500"
                />
                <textarea
                  rows={4}
                  required
                  placeholder="Write your message..."
                  className="w-full rounded-xl border border-zinc-800 bg-black px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-emerald-500"
                />
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-500 px-6 py-3 text-xs font-extrabold text-black hover:bg-emerald-400 cursor-pointer"
                >
                  Send Message
                </button>
                {contactSent && (
                  <p className="text-xs font-semibold text-emerald-400">
                    Thank you! Your message has been noted.
                  </p>
                )}
              </form>
            </div>
          </section>
        )}

        {page === 'privacy' && (
          <section className="mx-auto max-w-[850px] px-4 py-6">
            <div className="rounded-2xl border border-zinc-800 bg-[#0b0b0e] p-6 sm:p-8 space-y-4">
              <h1 className="font-display text-2xl font-extrabold text-white">Privacy Policy</h1>
              <p className="text-sm text-zinc-300 leading-relaxed">
                At TheClipMaker.com, your privacy comes first. All MP4 video cutting and Video-to-MP3 conversion happen directly inside your own browser memory. Your uploaded videos are never uploaded, stored, or shared on our servers.
              </p>
              <p className="text-sm text-zinc-400 leading-relaxed">
                We use Google AdSense to display clean advertisements on this website. Google may use cookies to serve relevant ads based on standard browser preferences. You may manage ad personalization anytime in your Google Ad Settings.
              </p>
            </div>
          </section>
        )}

        {page === 'terms' && (
          <section className="mx-auto max-w-[850px] px-4 py-6">
            <div className="rounded-2xl border border-zinc-800 bg-[#0b0b0e] p-6 sm:p-8 space-y-4">
              <h1 className="font-display text-2xl font-extrabold text-white">Terms of Service</h1>
              <p className="text-sm text-zinc-300 leading-relaxed">
                By using TheClipMaker.com, you agree to edit and convert only videos and audio files that you own or have permission to use. TheClipMaker.com provides browser-based tools on an as-is basis free of charge.
              </p>
              <p className="text-sm text-zinc-400 leading-relaxed">
                Users are solely responsible for complying with applicable copyright laws and platform guidelines when publishing Shorts or MP3 audio files created with this tool.
              </p>
            </div>
          </section>
        )}

        {/* Google AdSense Bottom Slot */}
        <AdPlaceholder position="bottom" />
      </main>

      <footer className="border-t border-zinc-800 bg-black py-6 px-4 text-center text-xs text-zinc-400">
        <div className="mx-auto max-w-[1100px] flex flex-col sm:flex-row items-center justify-between gap-4">
          <span>© 2026 TheClipMaker.com · All Rights Reserved</span>
          <div className="flex flex-wrap items-center justify-center gap-4">
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPage(item.id);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="hover:text-emerald-400 transition-colors cursor-pointer"
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      </footer>
    </div>
  );
}
