import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Captions,
  CheckCircle2,
  Clock,
  Download,
  Film,
  Link2,
  Loader2,
  Play,
  Scissors,
  Sparkles,
  Square,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import sampleReelPoster from './assets/images/sample_reel_poster_1795680371200.jpg';
import { AdPlaceholder } from './components/AdPlaceholder';
import type { InspectResult } from './types/studio';
import {
  exportTrimmedClip,
  formatBytes,
  generateSampleReelFile,
  triggerBlobDownload,
} from './utils/mediaEngine';

type ClipLength = 15 | 30 | 45;

interface ShortSegment {
  index: number;
  startTime: number;
  endTime: number;
  label: string;
  rangeText: string;
  defaultCaption: string;
}

interface CutCacheEntry {
  blob: Blob;
  extension: string;
}

const VIRAL_CAPTIONS = [
  'Aakhir tak zaroor dekhein! 🔥',
  'Asal twist ab aane wala hai 👀',
  'Ye moment miss na karein ⚡',
  'Sab se best part yahan hai 🎯',
  'Dekh ke hairan reh jayenge 😱',
  'Climax! Like aur Share karein 🚀',
  'Part {n} — Full viral vibe ✨',
];

function formatClock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

function buildSegments(duration: number, clipSize: ClipLength): ShortSegment[] {
  if (!Number.isFinite(duration) || duration <= 0.5) return [];
  const segments: ShortSegment[] = [];
  let cursor = 0;
  let partNum = 1;

  while (cursor < duration - 0.25) {
    const remaining = duration - cursor;
    // Avoid creating a tiny < 1.5s trailing sliver when a 3-min video is e.g. 180.4s
    if (remaining < 1.5 && segments.length > 0) {
      segments[segments.length - 1].endTime = duration;
      segments[segments.length - 1].rangeText = `${formatClock(segments[segments.length - 1].startTime)} - ${formatClock(duration)}`;
      break;
    }

    const end = Math.min(duration, cursor + clipSize);
    const captionTemplate = VIRAL_CAPTIONS[(partNum - 1) % VIRAL_CAPTIONS.length];
    segments.push({
      index: partNum,
      startTime: cursor,
      endTime: end,
      label: `Part ${partNum}`,
      rangeText: `${formatClock(cursor)} - ${formatClock(end)}`,
      defaultCaption: captionTemplate.replace('{n}', String(partNum)),
    });
    cursor = end;
    partNum += 1;
  }

  return segments;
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
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [duration, setDuration] = useState<number>(0);
  const [clipSize, setClipSize] = useState<ClipLength>(30);
  const [autoCaptions, setAutoCaptions] = useState<boolean>(true);
  const [customCaptions, setCustomCaptions] = useState<Record<number, string>>({});

  const [thumbnails, setThumbnails] = useState<Record<number, string>>({});
  const [cutCache, setCutCache] = useState<Record<string, CutCacheEntry>>({});

  const [cuttingKey, setCuttingKey] = useState<string | null>(null);
  const [cutProgress, setCutProgress] = useState<number>(0);
  const [batchRunning, setBatchRunning] = useState<boolean>(false);
  const [batchStatus, setBatchStatus] = useState<string>('');
  const [generatingDemo, setGeneratingDemo] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  // TikTok Vertical Segment Player Modal State
  const [playingSegment, setPlayingSegment] = useState<ShortSegment | null>(null);
  const [playerMuted, setPlayerMuted] = useState<boolean>(false);
  const modalVideoRef = useRef<HTMLVideoElement | null>(null);
  const batchCancelRef = useRef<boolean>(false);

  // Previous website Link-to-Clip / Thumbnail inspector state
  const [linkUrlInput, setLinkUrlInput] = useState('');
  const [linkLoading, setLinkLoading] = useState(false);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [linkResult, setLinkResult] = useState<InspectResult | null>(null);
  const [linkThumbFailed, setLinkThumbFailed] = useState(false);

  useEffect(() => {
    return () => {
      if (videoUrl && videoUrl.startsWith('blob:')) {
        URL.revokeObjectURL(videoUrl);
      }
    };
  }, [videoUrl]);

  const segments = useMemo(() => buildSegments(duration, clipSize), [duration, clipSize]);

  // Extract a crisp preview thumbnail frame for every part when video or clipSize changes
  useEffect(() => {
    if (!videoUrl || segments.length === 0) {
      setThumbnails({});
      return;
    }

    let cancelled = false;
    const probe = document.createElement('video');
    probe.src = videoUrl;
    probe.muted = true;
    probe.playsInline = true;
    probe.preload = 'auto';

    const captureThumbs = async () => {
      try {
        await new Promise<void>((resolve, reject) => {
          probe.onloadeddata = () => resolve();
          probe.onerror = () => reject(new Error('Preview load error'));
        });

        const canvas = document.createElement('canvas');
        const targetW = 360;
        const ratio = (probe.videoWidth || 9) / (probe.videoHeight || 16);
        canvas.width = targetW;
        canvas.height = Math.max(200, Math.round(targetW / Math.max(0.4, ratio)));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        for (const seg of segments) {
          if (cancelled) break;
          const seekTarget = Math.min(
            Math.max(0, duration - 0.1),
            seg.startTime + Math.min(1.2, (seg.endTime - seg.startTime) / 3)
          );
          probe.currentTime = seekTarget;
          await new Promise<void>((resolve) => {
            const onSeeked = () => {
              probe.removeEventListener('seeked', onSeeked);
              resolve();
            };
            probe.addEventListener('seeked', onSeeked);
          });
          if (cancelled) break;
          ctx.drawImage(probe, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
          setThumbnails((prev) => ({ ...prev, [seg.index]: dataUrl }));
        }
      } catch {
        // Fallback thumbnail styling handles unavailable frames gracefully
      }
    };

    captureThumbs();

    return () => {
      cancelled = true;
      probe.src = '';
    };
  }, [videoUrl, segments, duration]);

  // Keep TikTok modal player looping cleanly inside the selected segment [startTime, endTime]
  useEffect(() => {
    const vid = modalVideoRef.current;
    if (!vid || !playingSegment) return;

    const handleLoaded = () => {
      vid.currentTime = playingSegment.startTime;
      vid.play().catch(() => undefined);
    };

    const handleTimeUpdate = () => {
      if (vid.currentTime >= playingSegment.endTime || vid.currentTime < playingSegment.startTime - 0.2) {
        vid.currentTime = playingSegment.startTime;
        vid.play().catch(() => undefined);
      }
    };

    vid.addEventListener('loadedmetadata', handleLoaded);
    vid.addEventListener('timeupdate', handleTimeUpdate);

    if (vid.readyState >= 1) {
      vid.currentTime = playingSegment.startTime;
      vid.play().catch(() => undefined);
    }

    return () => {
      vid.removeEventListener('loadedmetadata', handleLoaded);
      vid.removeEventListener('timeupdate', handleTimeUpdate);
    };
  }, [playingSegment]);

  const loadVideoFile = (file: File) => {
    if (!file.type.startsWith('video/') && !/\.(mp4|mov|webm|mkv|m4v)$/i.test(file.name)) {
      setErrorMsg('Meherbani karke sirf MP4 ya video file upload karein.');
      return;
    }

    if (videoUrl && videoUrl.startsWith('blob:')) {
      URL.revokeObjectURL(videoUrl);
    }

    const nextUrl = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoUrl(nextUrl);
    setDuration(0);
    setCutCache({});
    setCustomCaptions({});
    setThumbnails({});
    setErrorMsg(null);
    setPlayingSegment(null);
  };

  const handleCreateSampleVideo = async () => {
    if (generatingDemo) return;
    setGeneratingDemo(true);
    setErrorMsg(null);
    try {
      const sampleFile = await generateSampleReelFile(sampleReelPoster);
      loadVideoFile(sampleFile);
    } catch {
      setErrorMsg('Sample video banane mein masla aaya. Apni MP4 file upload karein.');
    } finally {
      setGeneratingDemo(false);
    }
  };

  const getCacheKey = (seg: ShortSegment) =>
    `${clipSize}-${seg.index}-${autoCaptions ? 'cap' : 'nocap'}-${customCaptions[seg.index] ?? seg.defaultCaption}`;

  const getSegmentCaption = (seg: ShortSegment) =>
    customCaptions[seg.index] !== undefined ? customCaptions[seg.index] : seg.defaultCaption;

  const cutAndGetSegment = async (seg: ShortSegment): Promise<CutCacheEntry> => {
    if (!videoUrl) throw new Error('Video missing');
    const key = getCacheKey(seg);
    if (cutCache[key]) return cutCache[key];

    setCuttingKey(key);
    setCutProgress(0);

    const captionText = autoCaptions ? getSegmentCaption(seg) : '';
    const result = await exportTrimmedClip({
      sourceUrl: videoUrl,
      startTime: seg.startTime,
      endTime: seg.endTime,
      aspect: '9:16',
      caption: {
        text: captionText,
        position: 'bottom',
        style: 'boxed',
        fontSize: 34,
        textColor: '#FFFFFF',
        accentColor: '#FE2C55',
      },
      onProgress: (pct) => setCutProgress(pct),
    });

    setCutCache((prev) => ({ ...prev, [key]: result }));
    setCuttingKey(null);
    return result;
  };

  const handleDownloadSingle = async (seg: ShortSegment) => {
    if (!videoUrl || cuttingKey || batchRunning) return;
    setErrorMsg(null);
    try {
      const { blob, extension } = await cutAndGetSegment(seg);
      const base = (videoFile?.name || 'video').replace(/\.[^.]+$/, '');
      triggerBlobDownload(
        blob,
        `${base}-part-${seg.index}-${formatClock(seg.startTime).replace(':', '-')}.${extension}`
      );
    } catch (err) {
      setCuttingKey(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'Short cut karne mein error aaya.'
      );
    }
  };

  const handleDownloadAllShorts = async () => {
    if (!videoUrl || segments.length === 0 || batchRunning || cuttingKey) return;
    setBatchRunning(true);
    batchCancelRef.current = false;
    setErrorMsg(null);

    const base = (videoFile?.name || 'video').replace(/\.[^.]+$/, '');

    try {
      for (let i = 0; i < segments.length; i++) {
        if (batchCancelRef.current) break;
        const seg = segments[i];
        setBatchStatus(`Part ${seg.index} / ${segments.length} cut ho raha hai...`);
        const { blob, extension } = await cutAndGetSegment(seg);
        if (batchCancelRef.current) break;
        triggerBlobDownload(
          blob,
          `${base}-part-${seg.index}-${formatClock(seg.startTime).replace(':', '-')}.${extension}`
        );
        await new Promise((r) => setTimeout(r, 400));
      }
      setBatchStatus(batchCancelRef.current ? 'Cancelled' : 'Tamam Shorts download ho gaye!');
    } catch (err) {
      setCuttingKey(null);
      setErrorMsg(err instanceof Error ? err.message : 'Batch download mein error aaya.');
      setBatchStatus('');
    } finally {
      setBatchRunning(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070709] text-white flex flex-col font-sans">
      {/* Hidden metadata reader for uploaded video */}
      {videoUrl && (
        <video
          src={videoUrl}
          muted
          playsInline
          preload="metadata"
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (Number.isFinite(dur) && dur > 0) {
              setDuration(dur);
            }
          }}
          className="hidden"
        />
      )}

      {/* TikTok Style Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#070709]/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1100px] items-center justify-between gap-3 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#25F4EE] via-zinc-900 to-[#FE2C55] p-[1.5px]">
              <div className="flex h-full w-full items-center justify-center rounded-[10px] bg-[#0B0B0F]">
                <Scissors className="h-4 w-4 text-[#FE2C55]" aria-hidden="true" />
              </div>
            </div>
            <div className="text-left">
              <span className="font-display text-base sm:text-lg font-extrabold tracking-tight text-white block leading-none">
                TheClipMaker.com
              </span>
              <span className="text-[11px] text-zinc-400">
                Free Online Video Downloader &amp; Shorts Cutter
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#25F4EE]/30 bg-[#25F4EE]/10 px-3 py-1 text-[11px] font-semibold text-[#25F4EE]">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              <span>100% Free</span>
            </span>
          </div>
        </div>
      </header>

      <main className="flex-1 pb-10">
        {/* Ad Box 1: Top Adsterra Slot */}
        <AdPlaceholder position="top" />

        {/* Hero & Upload Section */}
        <section className="mx-auto max-w-[1100px] px-4 pt-3 pb-6">
          <div className="text-center max-w-3xl mx-auto mb-7">
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white leading-tight">
              Free Online Video Downloader
              <span className="block mt-1.5 text-base sm:text-xl font-bold bg-gradient-to-r from-[#25F4EE] to-[#FE2C55] bg-clip-text text-transparent">
                TikTok Video Downloader Without Watermark
              </span>
            </h1>
            <p className="mt-2.5 text-sm sm:text-base text-zinc-300">
              Download TikTok, Instagram Story &amp; YouTube Videos Without Watermark - 100% Free
            </p>
          </div>

          {/* Upload + Controls Panel */}
          <div className="rounded-2xl border border-white/10 bg-[#121218] p-5 sm:p-6 shadow-2xl space-y-6">
            {/* 1. MP4 Upload Dropzone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                const dropped = e.dataTransfer.files?.[0];
                if (dropped) loadVideoFile(dropped);
              }}
              className={`rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
                isDragging
                  ? 'border-[#25F4EE] bg-[#25F4EE]/10'
                  : 'border-white/15 bg-[#09090D] hover:border-[#FE2C55]/60'
              }`}
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FE2C55]/15 text-[#FE2C55] mb-3">
                <Upload className="h-6 w-6" aria-hidden="true" />
              </div>

              <h2 className="font-display text-base sm:text-lg font-bold text-white">
                {videoFile ? videoFile.name : 'MP4 Video Upload Karein (3 Minute Tak)'}
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-zinc-400">
                {videoFile && duration > 0
                  ? `Length: ${formatClock(duration)} · Size: ${formatBytes(videoFile.size)} · ${segments.length} Shorts Tayyar`
                  : 'Yahan click karein ya apni MP4 video drag & drop karein — cutting aapke phone/PC mein hi hogi'}
              </p>

              <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                <label className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#FE2C55] to-[#ff4d6d] px-6 py-3 text-sm font-bold text-white shadow-lg shadow-[#FE2C55]/25 hover:opacity-95 transition-opacity cursor-pointer">
                  <Film className="h-4 w-4" aria-hidden="true" />
                  <span>{videoFile ? 'Doosri Video Chunein' : 'MP4 Video Select Karein'}</span>
                  <input
                    type="file"
                    accept="video/mp4,video/*"
                    className="sr-only"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) loadVideoFile(file);
                      e.target.value = '';
                    }}
                  />
                </label>

                {!videoFile && (
                  <button
                    type="button"
                    disabled={generatingDemo}
                    onClick={handleCreateSampleVideo}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 py-3 text-xs sm:text-sm font-semibold text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {generatingDemo ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        <span>Sample ban raha hai...</span>
                      </>
                    ) : (
                      <span>Sample Video Test Karein</span>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* 2. Clip Size (15s / 30s / 45s) & Auto Captions ON/OFF */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-white/10 bg-[#09090D] p-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs sm:text-sm font-bold text-white flex items-center gap-2">
                    <Clock className="h-4 w-4 text-[#25F4EE]" aria-hidden="true" />
                    <span>Har Short Ka Size Chunein</span>
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400">
                    3 min @ 30s = 6 shorts
                  </span>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  {([15, 30, 45] as const).map((sec) => {
                    const active = clipSize === sec;
                    return (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setClipSize(sec)}
                        className={`rounded-xl py-2.5 px-3 text-xs sm:text-sm font-bold transition-all cursor-pointer border ${
                          active
                            ? 'border-[#25F4EE] bg-[#25F4EE]/15 text-[#25F4EE] shadow-sm shadow-[#25F4EE]/20'
                            : 'border-white/10 bg-[#121218] text-zinc-300 hover:border-white/25 hover:text-white'
                        }`}
                      >
                        {sec} sec
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border border-white/10 bg-[#09090D] p-4 flex items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-white">
                    <Captions className="h-4 w-4 text-[#FE2C55]" aria-hidden="true" />
                    <span>Auto Captions</span>
                  </div>
                  <p className="text-xs text-zinc-400">
                    Shorts ke neeche automatic TikTok captions lagayein
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={autoCaptions}
                  onClick={() => setAutoCaptions((prev) => !prev)}
                  className={`relative inline-flex h-8 w-16 shrink-0 items-center rounded-full border transition-colors cursor-pointer px-1 ${
                    autoCaptions
                      ? 'border-[#25F4EE] bg-[#25F4EE]/20 justify-end'
                      : 'border-white/15 bg-zinc-800 justify-start'
                  }`}
                >
                  <span
                    className={`flex h-6 w-8 items-center justify-center rounded-full text-[10px] font-extrabold ${
                      autoCaptions
                        ? 'bg-[#25F4EE] text-black'
                        : 'bg-zinc-600 text-white'
                    }`}
                  >
                    {autoCaptions ? 'ON' : 'OFF'}
                  </span>
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="rounded-xl border border-[#FE2C55]/40 bg-[#FE2C55]/10 px-4 py-3 text-xs sm:text-sm text-rose-200"
              >
                {errorMsg}
              </div>
            )}
          </div>
        </section>

        {/* Ad Box 2: Middle Adsterra Slot */}
        <AdPlaceholder position="middle" />

        {/* Generated Shorts Grid Section */}
        <section className="mx-auto max-w-[1100px] px-4 py-4">
          {segments.length > 0 ? (
            <div className="space-y-5">
              {/* Top Action Bar with Download All Shorts */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-2xl border border-white/10 bg-[#121218] p-4 sm:p-5">
                <div>
                  <h2 className="font-display text-lg sm:text-xl font-extrabold text-white">
                    Aapke Shorts Tayyar Hain ({segments.length} Parts)
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5">
                    {clipSize} sec ke hisaab se video automatic {segments.length} hisson mein cut ho gayi hai.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  {batchRunning ? (
                    <button
                      type="button"
                      onClick={() => {
                        batchCancelRef.current = true;
                      }}
                      className="inline-flex items-center gap-2 rounded-xl border border-[#FE2C55]/50 bg-[#FE2C55]/15 px-5 py-3 text-xs sm:text-sm font-bold text-[#FE2C55] cursor-pointer"
                    >
                      <Square className="h-4 w-4 fill-current" aria-hidden="true" />
                      <span>Rokein ({batchStatus || `${cutProgress}%`})</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={Boolean(cuttingKey)}
                      onClick={handleDownloadAllShorts}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#25F4EE] to-[#00d4cc] px-5 py-3 text-xs sm:text-sm font-extrabold text-black shadow-lg shadow-[#25F4EE]/20 hover:opacity-95 disabled:opacity-50 cursor-pointer w-full sm:w-auto"
                    >
                      <Download className="h-4 w-4" aria-hidden="true" />
                      <span>Download All Shorts ({segments.length})</span>
                    </button>
                  )}
                </div>
              </div>

              {batchStatus && !batchRunning && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{batchStatus}</span>
                </div>
              )}

              {/* 6-Clip Responsive TikTok Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {segments.map((seg) => {
                  const key = getCacheKey(seg);
                  const isCuttingThis = cuttingKey === key;
                  const isCached = Boolean(cutCache[key]);
                  const captionText = getSegmentCaption(seg);
                  const thumbSrc = thumbnails[seg.index];

                  return (
                    <article
                      key={`${clipSize}-${seg.index}`}
                      className="flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#121218] transition-colors hover:border-[#25F4EE]/40"
                    >
                      {/* TikTok Vertical Preview Frame */}
                      <div className="relative aspect-[9/14] max-h-[340px] w-full bg-black overflow-hidden">
                        {thumbSrc ? (
                          <img
                            src={thumbSrc}
                            alt={`${seg.label} (${seg.rangeText})`}
                            loading="lazy"
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-xs text-zinc-500">
                            Preview tayyar ho raha hai...
                          </div>
                        )}

                        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/45 pointer-events-none" />

                        {/* Top Badges */}
                        <div className="absolute top-3 left-3 right-3 flex items-center justify-between gap-2">
                          <span className="rounded-lg bg-[#FE2C55] px-2.5 py-1 text-xs font-extrabold text-white shadow-md">
                            {seg.label}
                          </span>
                          <span className="rounded-lg bg-black/75 border border-white/15 px-2.5 py-1 font-mono text-xs font-semibold text-[#25F4EE]">
                            {seg.rangeText}
                          </span>
                        </div>

                        {/* Center Play Trigger */}
                        <button
                          type="button"
                          onClick={() => setPlayingSegment(seg)}
                          aria-label={`Play ${seg.label}`}
                          className="absolute inset-0 flex items-center justify-center group cursor-pointer"
                        >
                          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/65 border border-white/25 text-white backdrop-blur-xs transition-transform group-hover:scale-110 group-hover:bg-[#FE2C55]">
                            <Play className="h-5 w-5 fill-current ml-0.5" aria-hidden="true" />
                          </span>
                        </button>

                        {/* Auto Caption Live Preview */}
                        {autoCaptions && (
                          <div className="absolute bottom-3 left-3 right-3 text-center pointer-events-none">
                            <span className="inline-block rounded-lg bg-black/85 border border-white/15 px-3 py-1.5 text-xs font-bold text-white shadow-lg">
                              {captionText}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Card Controls */}
                      <div className="p-4 space-y-3">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-bold text-white">
                            {seg.label}: <span className="font-mono text-zinc-300">{seg.rangeText}</span>
                          </span>
                          <span className="text-zinc-400">
                            {Math.round(seg.endTime - seg.startTime)}s
                          </span>
                        </div>

                        {autoCaptions && (
                          <input
                            type="text"
                            value={captionText}
                            onChange={(e) =>
                              setCustomCaptions((prev) => ({
                                ...prev,
                                [seg.index]: e.target.value,
                              }))
                            }
                            aria-label={`${seg.label} caption text`}
                            placeholder="Caption likhein..."
                            className="w-full rounded-lg border border-white/10 bg-[#09090D] px-3 py-2 text-xs text-zinc-200 placeholder:text-zinc-500 outline-none focus:border-[#25F4EE]"
                          />
                        )}

                        {isCuttingThis && (
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px] font-mono text-[#25F4EE]">
                              <span>Cut ho raha hai...</span>
                              <span>{cutProgress}%</span>
                            </div>
                            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                              <div
                                className="h-full bg-gradient-to-r from-[#25F4EE] to-[#FE2C55] transition-all duration-150"
                                style={{ width: `${cutProgress}%` }}
                              />
                            </div>
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2.5 pt-1">
                          <button
                            type="button"
                            onClick={() => setPlayingSegment(seg)}
                            className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 py-2.5 px-3 text-xs font-bold text-white hover:bg-white/15 transition-colors cursor-pointer"
                          >
                            <Play className="h-3.5 w-3.5 text-[#25F4EE]" aria-hidden="true" />
                            <span>Play</span>
                          </button>

                          <button
                            type="button"
                            disabled={Boolean(cuttingKey) || batchRunning}
                            onClick={() => handleDownloadSingle(seg)}
                            className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 px-3 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                              isCached
                                ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                : 'bg-[#FE2C55] hover:bg-[#e6234a] text-white'
                            }`}
                          >
                            {isCuttingThis ? (
                              <>
                                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                                <span>{cutProgress}%</span>
                              </>
                            ) : (
                              <>
                                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{isCached ? 'Saved ✓' : 'Download'}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>
          ) : (
            /* Empty Preview Guide showing 3-Min -> 6 Parts Breakdown */
            <div className="rounded-2xl border border-white/10 bg-[#121218] p-5 sm:p-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="font-display text-base sm:text-lg font-bold text-white">
                    Misal: 3 Minute Video (30 sec) = 6 Shorts
                  </h2>
                  <p className="text-xs text-zinc-400">
                    Upar apni MP4 video upload karein — aise 6 automatic parts ban jayenge:
                  </p>
                </div>
                <span className="text-[11px] font-mono text-[#25F4EE]">
                  100% Browser JavaScript Cutting
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                {[
                  { part: 'Part 1', time: '0:00 - 0:30' },
                  { part: 'Part 2', time: '0:30 - 1:00' },
                  { part: 'Part 3', time: '1:00 - 1:30' },
                  { part: 'Part 4', time: '1:30 - 2:00' },
                  { part: 'Part 5', time: '2:00 - 2:30' },
                  { part: 'Part 6', time: '2:30 - 3:00' },
                ].map((item) => (
                  <div
                    key={item.part}
                    className="rounded-xl border border-white/10 bg-[#09090D] p-3 text-center space-y-1"
                  >
                    <span className="inline-block rounded-md bg-[#FE2C55]/20 px-2 py-0.5 text-[11px] font-bold text-[#FE2C55]">
                      {item.part}
                    </span>
                    <p className="font-mono text-xs font-semibold text-zinc-300">{item.time}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Preserved TheClipMaker Link Downloader & Features Section */}
        <section className="mx-auto max-w-[1100px] px-4 pt-4 pb-2 space-y-5">
          <div className="rounded-2xl border border-white/10 bg-[#121218] p-5 sm:p-6 text-center space-y-4">
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-white">
              🎬 TheClipMaker — Link Se Clip / Thumbnail Nikalo
            </h2>
            <p className="text-xs sm:text-sm text-zinc-400">
              Link paste karo, clip preview aur thumbnail download karo.
            </p>

            <form
              onSubmit={async (e: FormEvent) => {
                e.preventDefault();
                const trimmed = linkUrlInput.trim();
                if (!trimmed) {
                  setLinkError('Please paste a video link first.');
                  return;
                }
                setLinkLoading(true);
                setLinkError(null);
                setLinkThumbFailed(false);
                try {
                  const parsed = new URL(trimmed);
                  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
                  if (host === 'youtu.be' || host.endsWith('youtube.com')) {
                    let videoId = parsed.searchParams.get('v');
                    if (!videoId && host === 'youtu.be') videoId = parsed.pathname.split('/').filter(Boolean)[0];
                    if (!videoId && parsed.pathname.includes('/shorts/')) videoId = parsed.pathname.split('/shorts/')[1]?.split('/')[0];
                    if (!videoId || !/^[a-zA-Z0-9_-]{6,20}$/.test(videoId)) {
                      setLinkResult(null);
                      setLinkError('Could not find a valid YouTube video ID in that URL.');
                      setLinkLoading(false);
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
                      // Fallback title
                    }
                    const thumbUrl = `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`;
                    setLinkResult({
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
                      ],
                      streams: [],
                      accessNote: 'Video link nahi mila, sirf thumbnail download karein',
                    });
                  } else {
                    setLinkResult({
                      ok: true,
                      platform: host.includes('insta') ? 'instagram' : host.includes('tik') ? 'tiktok' : host.includes('face') ? 'facebook' : 'web',
                      url: trimmed,
                      title: `${host.toUpperCase()} Clip Preview`,
                      author: 'Creator',
                      thumbnail: sampleReelPoster,
                      thumbnails: [{ label: 'Cover Poster', resolution: 'Original', url: sampleReelPoster }],
                      streams: [],
                      accessNote: 'Video link nahi mila, sirf thumbnail download karein',
                    });
                  }
                } catch {
                  setLinkResult(null);
                  setLinkError('Please enter a valid http:// or https:// video URL.');
                } finally {
                  setLinkLoading(false);
                }
              }}
              className="flex flex-col sm:flex-row items-center justify-center gap-3 max-w-xl mx-auto"
            >
              <div className="relative flex-1 w-full">
                <Link2 className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-500" aria-hidden="true" />
                <input
                  type="text"
                  value={linkUrlInput}
                  onChange={(e) => setLinkUrlInput(e.target.value)}
                  placeholder="Paste Video Link Here..."
                  aria-label="Paste Video Link Here..."
                  className="w-full rounded-xl border border-white/10 bg-[#09090D] py-3 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-[#FE2C55]"
                />
              </div>
              <button
                type="submit"
                disabled={linkLoading}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#FE2C55] px-6 py-3 text-sm font-bold text-white hover:bg-[#e6234a] disabled:opacity-60 cursor-pointer w-full sm:w-auto whitespace-nowrap"
              >
                {linkLoading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Checking...</span>
                  </>
                ) : (
                  <span>Generate Clip 🚀</span>
                )}
              </button>
            </form>

            {linkError && (
              <p role="alert" className="text-xs text-rose-400">
                {linkError}
              </p>
            )}

            {linkResult && (
              <div className="mx-auto max-w-lg rounded-xl border border-white/10 bg-[#09090D] p-4 text-left space-y-3">
                <p className="text-xs font-semibold text-amber-400">{linkResult.accessNote}</p>
                <div className="overflow-hidden rounded-lg bg-black aspect-video">
                  <img
                    src={linkResult.thumbnail && !linkThumbFailed ? linkResult.thumbnail : sampleReelPoster}
                    alt={linkResult.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    onError={() => setLinkThumbFailed(true)}
                    className="h-full w-full object-cover"
                  />
                </div>
                <p className="text-sm font-bold text-white">{linkResult.title}</p>
                <div className="flex flex-wrap gap-2">
                  {linkResult.thumbnails.map((thumb) => (
                    <a
                      key={thumb.url}
                      href={thumb.url}
                      download={`${linkResult.videoId || 'clip'}-thumbnail.jpg`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#FE2C55] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#e6234a]"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{thumb.label}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-left">
            <div className="rounded-2xl border border-white/10 bg-[#121218] p-5">
              <h3 className="text-sm font-bold text-[#25F4EE]">TikTok Video Downloader Without Watermark</h3>
              <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
                Paste any link to download video without watermark in clean HD directly from TheClipMaker.com.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#121218] p-5">
              <h3 className="text-sm font-bold text-[#FE2C55]">Instagram Story Downloader</h3>
              <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
                Fast Instagram story downloader &amp; Reels saver for saving public photos, stories, and covers.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#121218] p-5">
              <h3 className="text-sm font-bold text-[#25F4EE]">YouTube Shorts Downloader Free</h3>
              <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
                Use our YouTube Shorts downloader free online to grab HD thumbnails and clip previews in seconds.
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#121218] p-5">
              <h3 className="text-sm font-bold text-[#FE2C55]">Free Online Video Downloader</h3>
              <p className="mt-1.5 text-xs text-zinc-400 leading-relaxed">
                100% browser-based free online video downloader &amp; 3-minute MP4 to Shorts cutter with Auto Captions.
              </p>
            </div>
          </div>
        </section>

        {/* Ad Box 3: Old Bottom Adsterra Script */}
        <AdPlaceholder position="bottom" />
      </main>

      <footer className="border-t border-white/10 bg-[#050507] py-5 px-4 text-center text-xs text-zinc-500">
        <p>© 2026 TheClipMaker.com — Free Online Video Downloader &amp; TikTok Video Downloader Without Watermark</p>
      </footer>

      {/* TikTok Vertical Segment Player Modal */}
      {playingSegment && videoUrl && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm">
          <div className="relative w-full max-w-[360px] overflow-hidden rounded-3xl border border-white/15 bg-[#09090D] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
              <div>
                <span className="text-xs font-extrabold text-[#FE2C55]">{playingSegment.label}</span>
                <span className="ml-2 font-mono text-xs text-[#25F4EE]">
                  {playingSegment.rangeText}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  aria-label={playerMuted ? 'Unmute preview' : 'Mute preview'}
                  onClick={() => setPlayerMuted((m) => !m)}
                  className="rounded-lg p-1.5 text-zinc-300 hover:bg-white/10 cursor-pointer"
                >
                  {playerMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                </button>
                <button
                  type="button"
                  aria-label="Close preview player"
                  onClick={() => setPlayingSegment(null)}
                  className="rounded-lg p-1.5 text-zinc-300 hover:bg-white/10 cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="relative aspect-[9/16] max-h-[65vh] w-full bg-black">
              <video
                ref={modalVideoRef}
                src={videoUrl}
                muted={playerMuted}
                controls
                playsInline
                className="h-full w-full object-cover"
              />

              {autoCaptions && (
                <div className="pointer-events-none absolute bottom-14 left-4 right-4 text-center">
                  <span className="inline-block rounded-xl bg-black/85 border border-white/15 px-3.5 py-2 text-sm font-bold text-white shadow-xl">
                    {getSegmentCaption(playingSegment)}
                  </span>
                </div>
              )}
            </div>

            <div className="p-4 flex items-center gap-2.5">
              <button
                type="button"
                disabled={Boolean(cuttingKey) || batchRunning}
                onClick={() => handleDownloadSingle(playingSegment)}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-[#FE2C55] py-3 text-xs font-bold text-white hover:bg-[#e6234a] disabled:opacity-50 cursor-pointer"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download {playingSegment.label}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
