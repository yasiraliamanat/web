import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  Clock,
  Download,
  Film,
  Globe,
  Loader2,
  Move,
  Music,
  Pause,
  Play,
  Plus,
  Scissors,
  Trophy,
  Type,
  Upload,
} from 'lucide-react';
import {
  decodeAudioAndPeaks,
  encodeAudioSegment,
  exportTrimmedClip,
  formatBytes,
  triggerBlobDownload,
} from './utils/mediaEngine';

type ShortSize = 15 | 30 | 45 | 60;
type LanguageId = 'Urdu' | 'English' | 'Hindi' | 'Arabic' | 'Punjabi';
type SportType = 'Cricket' | 'Football';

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

const ADS_TXT_LINE = 'google.com, pub-2859182728126467, DIRECT, f08c47fec0942fa0';
const BUSINESS_STORAGE_KEY = 'theclipmaker_business_v1';

const FONT_OPTIONS = [
  { label: 'Plus Jakarta Sans (Bold)', value: '"Plus Jakarta Sans"' },
  { label: 'Oswald (Shorts Impact)', value: '"Oswald"' },
  { label: 'DM Sans (Clean)', value: '"DM Sans"' },
  { label: 'Noto Naskh Arabic / Urdu', value: '"Noto Naskh Arabic"' },
  { label: 'Georgia (Classic Serif)', value: 'Georgia' },
  { label: 'JetBrains Mono (Code)', value: '"JetBrains Mono"' },
];

const TEXT_COLOR_SWATCHES = ['#FFFFFF', '#10B981', '#FACC15', '#EF4444', '#38BDF8', '#000000'];

const LANGUAGE_META: Record<
  LanguageId,
  {
    nativeLabel: string;
    rtl: boolean;
    helperText: string;
    scoreHint: string;
    textPlaceholder: string;
  }
> = {
  Urdu: {
    nativeLabel: 'اردو',
    rtl: true,
    helperText: 'ویڈیو ٹیکسٹ اور اسکور کے لیے اردو فعال ہے',
    scoreHint: 'پاکستان 184/4 (18.2 اوور) بمقابلہ بھارت',
    textPlaceholder: 'ویڈیو پر لکھنے کے لیے اردو یا رومن اردو ٹیکسٹ لکھیں...',
  },
  English: {
    nativeLabel: 'English',
    rtl: false,
    helperText: 'English active for video overlay & score ticker',
    scoreHint: 'PAK 184/4 (18.2 ov) vs IND',
    textPlaceholder: 'Type text to drag & place anywhere on your 9:16 video...',
  },
  Hindi: {
    nativeLabel: 'हिन्दी',
    rtl: false,
    helperText: 'वीडियो टेक्स्ट और स्कोर के लिए हिन्दी सक्रिय है',
    scoreHint: 'IND 192/3 (19.1 ov) vs PAK',
    textPlaceholder: 'वीडियो पर लिखने के लिए हिन्दी टेक्स्ट लिखें...',
  },
  Arabic: {
    nativeLabel: 'العربية',
    rtl: true,
    helperText: 'اللغة العربية مفعلة للنص والنتيجة على الفيديو',
    scoreHint: 'الهلال 2 - 1 النصر · الدقيقة 78',
    textPlaceholder: 'اكتب النص لسحبه ووضعه في أي مكان على الفيديو...',
  },
  Punjabi: {
    nativeLabel: 'ਪੰਜਾਬੀ / پنجابی',
    rtl: false,
    helperText: 'Punjabi active for video text & match score',
    scoreHint: 'LAH 176/5 (18.0 ov) vs KAR',
    textPlaceholder: 'Apna Punjabi ya Roman text likho video te laan layi...',
  },
};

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

export default function App() {
  if (typeof window !== 'undefined' && window.location.pathname.replace(/\/+$/, '') === '/ads.txt') {
    return (
      <pre className="m-0 p-2 min-h-screen bg-white text-black font-mono text-sm whitespace-pre-wrap">
        {ADS_TXT_LINE}
      </pre>
    );
  }

  return <SinglePageStudio />;
}

function SinglePageStudio() {
  // Form 1: Long to Short (up to 10-min MP4 + multi-video switcher + 9:16 preview)
  const [videos, setVideos] = useState<UploadedVideo[]>([]);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [shortSize, setShortSize] = useState<ShortSize>(30);
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');
  const [startTime, setStartTime] = useState<number>(0);
  const [endTime, setEndTime] = useState<number>(30);
  const [currentPlayhead, setCurrentPlayhead] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [segmentPlayEnd, setSegmentPlayEnd] = useState<number | null>(null);
  const [cuttingId, setCuttingId] = useState<string | null>(null);
  const [cutProgress, setCutProgress] = useState<number>(0);
  const [cutCache, setCutCache] = useState<Record<string, { blob: Blob; extension: string }>>({});
  const [shortsError, setShortsError] = useState<string | null>(null);

  // Form 2: MP4 to MP3 (linked automatically to Form 1 uploaded video)
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [audioBitrate, setAudioBitrate] = useState<128 | 192 | 320>(192);
  const [convertingMp3, setConvertingMp3] = useState<boolean>(false);
  const [mp3Result, setMp3Result] = useState<Mp3Result | null>(null);
  const [mp3Error, setMp3Error] = useState<string | null>(null);

  // Form 3: Text Add (Text box + Drag & Drop anywhere in 9:16 + Size, Color, Font)
  const [overlayText, setOverlayText] = useState<string>('');
  const [textX, setTextX] = useState<number>(50);
  const [textY, setTextY] = useState<number>(48);
  const [textSize, setTextSize] = useState<number>(28);
  const [textColor, setTextColor] = useState<string>('#FFFFFF');
  const [textFont, setTextFont] = useState<string>(FONT_OPTIONS[0].value);
  const [isDraggingText, setIsDraggingText] = useState<boolean>(false);

  // Form 4: Factory / Business (Factory Name + Phone/WhatsApp + Save + Show in video tick)
  const [factoryName, setFactoryName] = useState<string>('');
  const [businessPhone, setBusinessPhone] = useState<string>('');
  const [showBusinessInVideo, setShowBusinessInVideo] = useState<boolean>(false);
  const [businessSavedMsg, setBusinessSavedMsg] = useState<boolean>(false);

  // Form 5: Language + Score (Urdu, English, Hindi, Arabic, Punjabi + Cricket/Football Score box)
  const [language, setLanguage] = useState<LanguageId>('English');
  const [sport, setSport] = useState<SportType>('Cricket');
  const [scoreText, setScoreText] = useState<string>('');
  const [showScoreInVideo, setShowScoreInVideo] = useState<boolean>(true);

  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const previewFrameRef = useRef<HTMLDivElement | null>(null);
  const miniPadRef = useRef<HTMLDivElement | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const videosRef = useRef<UploadedVideo[]>([]);
  videosRef.current = videos;

  const activeVideo = useMemo(
    () => videos.find((v) => v.id === activeVideoId) ?? null,
    [videos, activeVideoId]
  );

  // Load saved Factory / Business profile once
  useEffect(() => {
    try {
      const raw = localStorage.getItem(BUSINESS_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          factoryName?: string;
          businessPhone?: string;
          showBusinessInVideo?: boolean;
        };
        if (parsed.factoryName) setFactoryName(parsed.factoryName);
        if (parsed.businessPhone) setBusinessPhone(parsed.businessPhone);
        if (typeof parsed.showBusinessInVideo === 'boolean') {
          setShowBusinessInVideo(parsed.showBusinessInVideo);
        }
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  // Cleanup object URLs on unmount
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

  // Reset timeline & audio file sync when active video changes
  useEffect(() => {
    if (!activeVideo) {
      setStartTime(0);
      setEndTime(shortSize);
      setIsPlaying(false);
      return;
    }
    if (activeVideo.duration > 0) {
      setStartTime(0);
      setEndTime(Math.min(activeVideo.duration, shortSize));
    }
    setCurrentPlayhead(0);
    setSegmentPlayEnd(null);
    setIsPlaying(false);
    setAudioFile(activeVideo.file);
    setMp3Result(null);
    setMp3Error(null);
  }, [activeVideo?.id]);

  // Adjust End Time when user switches 15s / 30s / 45s / 60s
  useEffect(() => {
    if (!activeVideo || activeVideo.duration <= 0) return;
    setEndTime(Math.min(activeVideo.duration, startTime + shortSize));
  }, [shortSize, activeVideo?.duration]);

  const shortParts = useMemo(
    () => (activeVideo ? buildShortParts(activeVideo.duration, shortSize) : []),
    [activeVideo, shortSize]
  );

  const langMeta = LANGUAGE_META[language];

  const overlaySignature = `${overlayText}|${Math.round(textX)}|${Math.round(textY)}|${textSize}|${textColor}|${textFont}|${fitMode}|${showBusinessInVideo ? `${factoryName}:${businessPhone}` : 'nobiz'}|${showScoreInVideo ? `${sport}:${scoreText}` : 'noscore'}|${language}`;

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
    setAudioFile(file);
    setMp3Result(null);
    setMp3Error(null);
  };

  const handleVideoMetadata = (dur: number) => {
    if (!activeVideoId || !Number.isFinite(dur) || dur <= 0) return;
    setVideos((prev) =>
      prev.map((v) => (v.id === activeVideoId ? { ...v, duration: dur } : v))
    );
    setStartTime(0);
    setEndTime(Math.min(dur, shortSize));
  };

  const togglePreviewPlayback = () => {
    const vid = previewVideoRef.current;
    if (!vid || !activeVideo) return;
    if (vid.paused) {
      vid.play().catch(() => undefined);
    } else {
      vid.pause();
    }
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

  const updatePointerCoords = (clientX: number, clientY: number, container: HTMLElement | null) => {
    if (!container) return;
    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = Math.min(90, Math.max(10, ((clientX - rect.left) / rect.width) * 100));
    const yPct = Math.min(90, Math.max(10, ((clientY - rect.top) / rect.height) * 100));
    setTextX(Math.round(xPct * 10) / 10);
    setTextY(Math.round(yPct * 10) / 10);
  };

  const handleDownloadShort = async (
    s: number,
    e: number,
    cacheKey: string,
    fileSuffix: string
  ) => {
    if (!activeVideo || cuttingId) return;
    setShortsError(null);

    const fullKey = `${cacheKey}-${overlaySignature}`;
    const cached = cutCache[fullKey];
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
        fitMode,
        caption: {
          text: '',
          position: 'bottom',
          style: 'boxed',
          fontSize: 32,
          textColor: '#FFFFFF',
          accentColor: '#10B981',
        },
        textOverlay: {
          text: overlayText,
          xPct: textX,
          yPct: textY,
          fontSize: textSize,
          color: textColor,
          fontFamily: textFont,
          isRtl: langMeta.rtl,
        },
        businessOverlay: {
          show: showBusinessInVideo,
          factoryName,
          phone: businessPhone,
        },
        scoreOverlay: {
          show: showScoreInVideo,
          sport,
          text: scoreText,
          isRtl: langMeta.rtl,
        },
        onProgress: setCutProgress,
      });

      setCutCache((prev) => ({ ...prev, [fullKey]: result }));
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
      setMp3Error('Please upload an MP4 video in Form 1 or choose a video here first.');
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
          : 'Could not extract MP3 audio from this video file.'
      );
    } finally {
      setConvertingMp3(false);
    }
  };

  const handleSaveBusiness = (e: React.FormEvent) => {
    e.preventDefault();
    try {
      localStorage.setItem(
        BUSINESS_STORAGE_KEY,
        JSON.stringify({
          factoryName,
          businessPhone,
          showBusinessInVideo,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
    setBusinessSavedMsg(true);
    setTimeout(() => setBusinessSavedMsg(false), 3000);
  };

  return (
    <div className="min-h-screen bg-black text-white flex flex-col font-sans">
      {/* Compact 3-Zone Header Navigation */}
      <header className="sticky top-0 z-40 border-b border-zinc-800 bg-black/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1160px] items-center justify-between gap-4 sm:gap-8 px-4 py-3">
          <a
            href="#form-1"
            className="font-display text-base sm:text-lg font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            TheClipMaker<span className="text-emerald-400">.com</span>
          </a>

          <nav
            aria-label="Forms quick jump"
            className="hidden md:flex items-center gap-6 text-xs font-semibold text-zinc-300"
          >
            <a href="#form-1" className="hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              1. Long to Short
            </a>
            <a href="#form-2" className="hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              2. MP4 to MP3
            </a>
            <a href="#form-3" className="hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              3. Text Add
            </a>
            <a href="#form-4" className="hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              4. Factory / Business
            </a>
            <a href="#form-5" className="hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0">
              5. Language + Score
            </a>
          </nav>

          <button
            type="button"
            onClick={() => uploadInputRef.current?.click()}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-extrabold text-black hover:bg-emerald-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer min-h-[40px]"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{videos.length > 0 ? 'Add Video' : 'Upload MP4'}</span>
          </button>

          <input
            ref={uploadInputRef}
            type="file"
            accept="video/mp4,video/*"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleUploadVideo(f);
              e.target.value = '';
            }}
          />
        </div>
      </header>

      <main className="flex-1 mx-auto w-full max-w-[1160px] px-4 py-6 sm:py-8 space-y-8">
        {/* Clean Hero Heading */}
        <section className="text-center space-y-2">
          <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-white [text-wrap:balance]">
            MP4 to 9:16 Vertical Shorts &amp; MP3 Studio
          </h1>
          <p className="text-xs sm:text-sm text-zinc-400 max-w-2xl mx-auto">
            Upload up to 10-minute MP4 video · Download MP3 · Drag &amp; drop text, Factory branding, and Cricket/Football score on one clean page.
          </p>
        </section>

        {/* FORM 1 — LONG to SHORT */}
        <section
          id="form-1"
          aria-labelledby="form-1-title"
          className="rounded-2xl border border-zinc-800 bg-[#0b0b0e] p-4 sm:p-6 space-y-6 scroll-mt-20"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-4">
            <div className="flex items-center gap-2.5">
              <Film className="h-5 w-5 text-emerald-400 shrink-0" aria-hidden="true" />
              <div>
                <h2 id="form-1-title" className="font-display text-lg font-bold text-white">
                  Form 1 — Long to Short (9:16 Vertical)
                </h2>
                <p className="text-xs text-zinc-400">
                  Upload LONG Video (10 Minute Tak, MP4) · Output 9:16 Vertical Short Preview
                </p>
              </div>
            </div>

            <label className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-2.5 text-xs font-extrabold text-black hover:bg-emerald-400 transition-colors cursor-pointer shrink-0 min-h-[44px]">
              {videos.length > 0 ? <Plus className="h-4 w-4" aria-hidden="true" /> : <Upload className="h-4 w-4" aria-hidden="true" />}
              <span>{videos.length > 0 ? 'Upload 2nd / New MP4' : 'Upload LONG MP4 (10 Min)'}</span>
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
                    className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer min-h-[40px] whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    <span>Video {idx + 1}:</span>
                    <span className="max-w-[140px] truncate">{v.name}</span>
                    {v.duration > 0 && (
                      <span className="font-mono tabular-nums text-[11px] text-zinc-400">
                        ({formatClock(v.duration)})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}

          {/* Main 9:16 Preview + Clip Controls */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Output 9:16 Vertical Short Preview Stage */}
            <div className="lg:col-span-6 flex flex-col items-center space-y-3">
              <div className="w-full max-w-[320px] flex items-center justify-between text-xs text-zinc-400">
                <span className="font-semibold text-zinc-200">Output 9:16 Vertical Short Preview</span>
                <div className="inline-flex rounded-lg border border-zinc-800 bg-black p-0.5">
                  <button
                    type="button"
                    onClick={() => setFitMode('contain')}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                      fitMode === 'contain' ? 'bg-emerald-500 text-black' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Fit
                  </button>
                  <button
                    type="button"
                    onClick={() => setFitMode('cover')}
                    className={`px-2.5 py-1 text-[11px] font-semibold rounded-md cursor-pointer ${
                      fitMode === 'cover' ? 'bg-emerald-500 text-black' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    Fill
                  </button>
                </div>
              </div>

              <div
                ref={previewFrameRef}
                onPointerMove={(e) => {
                  if (!isDraggingText) return;
                  updatePointerCoords(e.clientX, e.clientY, previewFrameRef.current);
                }}
                onPointerUp={() => setIsDraggingText(false)}
                onPointerCancel={() => setIsDraggingText(false)}
                className="relative w-full max-w-[320px] aspect-[9/16] overflow-hidden rounded-2xl border border-zinc-800 bg-black shadow-2xl select-none"
              >
                {activeVideo ? (
                  <video
                    ref={previewVideoRef}
                    src={activeVideo.url}
                    playsInline
                    onLoadedMetadata={(e) => handleVideoMetadata(e.currentTarget.duration)}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                    onTimeUpdate={(e) => {
                      const t = e.currentTarget.currentTime;
                      setCurrentPlayhead(t);
                      if (segmentPlayEnd !== null && t >= segmentPlayEnd) {
                        e.currentTarget.pause();
                        setSegmentPlayEnd(null);
                      }
                    }}
                    onClick={togglePreviewPlayback}
                    className={`h-full w-full cursor-pointer ${
                      fitMode === 'cover' ? 'object-cover' : 'object-contain'
                    }`}
                  />
                ) : (
                  <label className="flex h-full w-full flex-col items-center justify-center p-6 text-center cursor-pointer hover:bg-zinc-950/70 transition-colors">
                    <Upload className="h-9 w-9 text-emerald-400 mb-3" aria-hidden="true" />
                    <span className="text-sm font-bold text-white">
                      Upload LONG MP4 Video (Up to 10 Min)
                    </span>
                    <span className="mt-1.5 text-xs text-zinc-400">
                      Tap here to choose your MP4 file · 9:16 vertical Short preview appears here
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
                )}

                {/* Form 5 Live Scoreboard Bar inside 9:16 Video */}
                {showScoreInVideo && scoreText.trim().length > 0 && (
                  <div className="pointer-events-none absolute top-3 left-3 right-3 rounded-xl border border-emerald-500/70 bg-black/85 px-2.5 py-2 flex items-center gap-2">
                    <span className="rounded-md bg-emerald-500 px-2 py-0.5 text-[10px] font-extrabold text-black uppercase shrink-0">
                      {sport}
                    </span>
                    <span
                      dir={langMeta.rtl ? 'rtl' : 'ltr'}
                      className="text-xs font-bold text-white truncate flex-1"
                    >
                      {scoreText}
                    </span>
                  </div>
                )}

                {/* Form 3 Live Draggable Text Overlay inside 9:16 Video */}
                {overlayText.trim().length > 0 && (
                  <div
                    role="button"
                    tabIndex={0}
                    aria-label="Drag text anywhere inside 9:16 video"
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setIsDraggingText(true);
                    }}
                    onPointerMove={(e) => {
                      if (!isDraggingText) return;
                      e.stopPropagation();
                      updatePointerCoords(e.clientX, e.clientY, previewFrameRef.current);
                    }}
                    onPointerUp={(e) => {
                      e.stopPropagation();
                      setIsDraggingText(false);
                    }}
                    dir={langMeta.rtl ? 'rtl' : 'ltr'}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 max-w-[86%] text-center font-extrabold leading-tight cursor-grab active:cursor-grabbing touch-none px-2 py-1 rounded-lg border ${
                      isDraggingText ? 'border-emerald-400 bg-black/40' : 'border-transparent hover:border-white/30'
                    }`}
                    style={{
                      left: `${textX}%`,
                      top: `${textY}%`,
                      color: textColor,
                      fontSize: `${Math.round(textSize * 0.72)}px`,
                      fontFamily: `${textFont}, "Noto Naskh Arabic", "Noto Sans Devanagari", "Noto Sans Gurmukhi", sans-serif`,
                      textShadow: '0 2px 10px rgba(0,0,0,0.95)',
                    }}
                  >
                    {overlayText}
                  </div>
                )}

                {/* Form 4 Live Factory / Business Watermark inside 9:16 Video */}
                {showBusinessInVideo && (factoryName.trim() || businessPhone.trim()) && (
                  <div className="pointer-events-none absolute bottom-3 left-3 right-3 rounded-xl border border-emerald-500/60 bg-black/88 px-3 py-2 text-center">
                    {factoryName.trim() && (
                      <p className="text-xs font-extrabold text-white truncate">{factoryName}</p>
                    )}
                    {businessPhone.trim() && (
                      <p className="text-[11px] font-mono font-bold text-emerald-400 truncate">
                        WhatsApp: {businessPhone}
                      </p>
                    )}
                  </div>
                )}
              </div>

              {/* Compact Video Transport Bar under 9:16 Frame */}
              {activeVideo && (
                <div className="w-full max-w-[320px] flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-black px-3 py-2">
                  <button
                    type="button"
                    onClick={togglePreviewPlayback}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400 hover:text-emerald-300 cursor-pointer min-h-[36px]"
                  >
                    {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    <span>{isPlaying ? 'Pause' : 'Play'}</span>
                  </button>
                  <span className="font-mono tabular-nums text-[11px] text-zinc-400">
                    {formatClock(currentPlayhead)} / {formatClock(activeVideo.duration)}
                  </span>
                </div>
              )}
            </div>

            {/* Right Column: Clip Size, Timeline, Start/End & Auto Shorts */}
            <div className="lg:col-span-6 space-y-5">
              <div className="rounded-xl border border-zinc-800 bg-black p-4 space-y-4">
                <div>
                  <p className="text-xs font-bold text-white mb-2 flex items-center gap-1.5">
                    <Clock className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                    <span>Select Short Clip Length</span>
                  </p>
                  <div className="grid grid-cols-4 gap-2">
                    {([15, 30, 45, 60] as const).map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => setShortSize(sec)}
                        className={`rounded-lg py-2.5 text-xs font-bold border transition-colors cursor-pointer min-h-[44px] ${
                          shortSize === sec
                            ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                            : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>

                {activeVideo && activeVideo.duration > 0 ? (
                  <div className="space-y-4 border-t border-zinc-800 pt-4">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-400">
                        <span>Timeline · {formatClock(currentPlayhead)}</span>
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
                        <div
                          className="absolute top-0 bottom-0 bg-emerald-500/30 border-x-2 border-emerald-400"
                          style={{
                            left: `${(startTime / activeVideo.duration) * 100}%`,
                            width: `${Math.max(1, ((endTime - startTime) / activeVideo.duration) * 100)}%`,
                          }}
                        />
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-white"
                          style={{
                            left: `${(currentPlayhead / activeVideo.duration) * 100}%`,
                          }}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <label className="block text-xs text-zinc-300 space-y-1">
                        <div className="flex justify-between font-mono tabular-nums">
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

                      <label className="block text-xs text-zinc-300 space-y-1">
                        <div className="flex justify-between font-mono tabular-nums">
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
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={() => handlePreviewRange(startTime, endTime)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-zinc-700 bg-zinc-900 py-2.5 px-3 text-xs font-bold text-white hover:bg-zinc-800 cursor-pointer min-h-[44px]"
                      >
                        <Play className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                        <span>Preview 9:16</span>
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
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 py-2.5 px-3 text-xs font-extrabold text-black hover:bg-emerald-400 disabled:opacity-50 cursor-pointer min-h-[44px]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {cuttingId === `custom-${activeVideo.id}-${Math.round(startTime)}-${Math.round(endTime)}`
                            ? `Exporting ${cutProgress}%`
                            : 'Download 9:16 Short'}
                        </span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-zinc-400 border-t border-zinc-800 pt-3">
                    Upload an MP4 video (up to 10 minutes) to unlock Start/End trimming, 9:16 preview, and auto-split Shorts clips. All overlays from Forms 3, 4, and 5 appear live on the 9:16 preview and export into your Short.
                  </p>
                )}
              </div>

              {shortsError && (
                <div role="alert" className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-300">
                  {shortsError}
                </div>
              )}

              {/* Auto-Split Shorts Clips Grid */}
              {shortParts.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-sm font-bold text-white">
                      Auto Shorts ({shortParts.length} Clips · {shortSize}s)
                    </h3>
                    <span className="text-[11px] text-zinc-400">
                      Includes Text, Factory &amp; Score overlays
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[340px] overflow-y-auto pr-1">
                    {shortParts.map((part) => {
                      const key = `part-${activeVideo?.id}-${shortSize}-${part.index}`;
                      const isCutting = cuttingId === key;

                      return (
                        <div
                          key={key}
                          className="rounded-xl border border-zinc-800 bg-black p-3 flex flex-col gap-2.5"
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-emerald-400">{part.label}</span>
                            <span className="font-mono tabular-nums text-zinc-400">{part.rangeText}</span>
                          </div>

                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => handlePreviewRange(part.startTime, part.endTime)}
                              className="inline-flex items-center justify-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 py-2 text-xs font-semibold text-white hover:bg-zinc-800 cursor-pointer min-h-[40px]"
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
                              className="inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-500 py-2 text-xs font-bold text-black hover:bg-emerald-400 cursor-pointer disabled:opacity-50 min-h-[40px]"
                            >
                              {isCutting ? (
                                <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                              ) : (
                                <Download className="h-3 w-3" aria-hidden="true" />
                              )}
                              <span>{isCutting ? `${cutProgress}%` : 'Download'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* FORM 2 — MP4 to MP3 */}
        <section
          id="form-2"
          aria-labelledby="form-2-title"
          className="rounded-2xl border border-zinc-800 bg-[#0b0b0e] p-4 sm:p-6 space-y-5 scroll-mt-20"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-4">
            <div className="flex items-center gap-2.5">
              <Music className="h-5 w-5 text-emerald-400 shrink-0" aria-hidden="true" />
              <div>
                <h2 id="form-2-title" className="font-display text-lg font-bold text-white">
                  Form 2 — MP4 to MP3
                </h2>
                <p className="text-xs text-zinc-400">
                  Same video se MP3 Audio download option — convert directly in your browser
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
            <div className="md:col-span-5 space-y-2">
              <span className="block text-xs font-semibold text-zinc-300">
                Video Source (Auto-linked from Form 1)
              </span>
              <label className="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-black px-4 py-3 text-xs text-zinc-200 hover:border-emerald-500/60 cursor-pointer min-h-[44px]">
                <span className="truncate">
                  {audioFile ? audioFile.name : 'Upload MP4 in Form 1 or tap to choose video'}
                </span>
                <span className="text-emerald-400 font-bold shrink-0">Browse</span>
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
            </div>

            <div className="md:col-span-3 space-y-2">
              <span className="block text-xs font-semibold text-zinc-300">MP3 Bitrate</span>
              <div className="grid grid-cols-3 gap-1.5">
                {([128, 192, 320] as const).map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setAudioBitrate(rate)}
                    className={`rounded-xl py-2.5 text-xs font-mono font-bold border cursor-pointer min-h-[44px] ${
                      audioBitrate === rate
                        ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                        : 'border-zinc-800 bg-black text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    {rate}k
                  </button>
                ))}
              </div>
            </div>

            <div className="md:col-span-4">
              <button
                type="button"
                disabled={convertingMp3 || (!audioFile && !activeVideo)}
                onClick={() => handleConvertToMp3(audioFile)}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-xs font-extrabold text-black hover:bg-emerald-400 disabled:opacity-40 cursor-pointer min-h-[44px]"
              >
                {convertingMp3 ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Converting MP3...</span>
                  </>
                ) : (
                  <>
                    <Music className="h-4 w-4" aria-hidden="true" />
                    <span>Convert Same Video to MP3</span>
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
                <p className="text-xs font-semibold text-emerald-400">
                  MP3 Ready · {formatClock(mp3Result.duration)} · {formatBytes(mp3Result.blob.size)}
                </p>
                <audio controls src={mp3Result.url} className="w-full h-10" />
              </div>

              <button
                type="button"
                onClick={() => triggerBlobDownload(mp3Result.blob, mp3Result.filename)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-xs font-extrabold text-black hover:bg-emerald-400 cursor-pointer shrink-0 w-full sm:w-auto min-h-[44px]"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download MP3</span>
              </button>
            </div>
          )}
        </section>

        {/* FORM 3 — TEXT ADD */}
        <section
          id="form-3"
          aria-labelledby="form-3-title"
          className="rounded-2xl border border-zinc-800 bg-[#0b0b0e] p-4 sm:p-6 space-y-5 scroll-mt-20"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-4">
            <div className="flex items-center gap-2.5">
              <Type className="h-5 w-5 text-emerald-400 shrink-0" aria-hidden="true" />
              <div>
                <h2 id="form-3-title" className="font-display text-lg font-bold text-white">
                  Form 3 — Text Add (Drag &amp; Drop in 9:16 Video)
                </h2>
                <p className="text-xs text-zinc-400">
                  Add custom text, adjust Size, Color &amp; Font, and drag anywhere inside the 9:16 video
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 space-y-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-zinc-300">Text Box</span>
                <textarea
                  rows={3}
                  dir={langMeta.rtl ? 'rtl' : 'ltr'}
                  value={overlayText}
                  onChange={(e) => setOverlayText(e.target.value)}
                  placeholder={langMeta.textPlaceholder}
                  className="w-full rounded-xl border border-zinc-800 bg-black px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-emerald-500"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Size */}
                <label className="block space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="font-semibold text-zinc-300">Text Size</span>
                    <span className="font-mono tabular-nums text-emerald-400">{textSize}px</span>
                  </div>
                  <input
                    type="range"
                    min={16}
                    max={64}
                    step={1}
                    value={textSize}
                    onChange={(e) => setTextSize(Number(e.target.value))}
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </label>

                {/* Font */}
                <label className="block space-y-1.5">
                  <span className="block text-xs font-semibold text-zinc-300">Font Style</span>
                  <select
                    value={textFont}
                    onChange={(e) => setTextFont(e.target.value)}
                    className="w-full rounded-xl border border-zinc-800 bg-black px-3 py-2.5 text-xs text-white outline-none focus:border-emerald-500 min-h-[44px]"
                  >
                    {FONT_OPTIONS.map((f) => (
                      <option key={f.value} value={f.value}>
                        {f.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              {/* Color Picker + Swatches */}
              <div className="space-y-2">
                <span className="block text-xs font-semibold text-zinc-300">Text Color</span>
                <div className="flex flex-wrap items-center gap-2.5">
                  <input
                    type="color"
                    aria-label="Custom text color"
                    value={textColor}
                    onChange={(e) => setTextColor(e.target.value)}
                    className="h-10 w-12 rounded-lg border border-zinc-700 bg-black p-1 cursor-pointer"
                  />
                  {TEXT_COLOR_SWATCHES.map((swatch) => (
                    <button
                      key={swatch}
                      type="button"
                      aria-label={`Set color ${swatch}`}
                      onClick={() => setTextColor(swatch)}
                      className={`h-9 w-9 rounded-lg border cursor-pointer transition-transform ${
                        textColor.toUpperCase() === swatch ? 'border-emerald-400 scale-110' : 'border-zinc-700'
                      }`}
                      style={{ backgroundColor: swatch }}
                    />
                  ))}
                  {overlayText && (
                    <button
                      type="button"
                      onClick={() => setOverlayText('')}
                      className="ml-auto text-xs font-semibold text-zinc-400 hover:text-white underline underline-offset-4 cursor-pointer"
                    >
                      Clear Text
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Synchronized 9:16 Drag & Drop Position Pad */}
            <div className="lg:col-span-5 flex flex-col items-center space-y-2.5">
              <div className="w-full max-w-[210px] flex items-center justify-between text-[11px] text-zinc-400">
                <span className="inline-flex items-center gap-1 font-semibold text-zinc-300">
                  <Move className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  Drag &amp; Drop 9:16 Position
                </span>
                <span className="font-mono tabular-nums">
                  {Math.round(textX)}%, {Math.round(textY)}%
                </span>
              </div>

              <div
                ref={miniPadRef}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  setIsDraggingText(true);
                  updatePointerCoords(e.clientX, e.clientY, miniPadRef.current);
                }}
                onPointerMove={(e) => {
                  if (!isDraggingText) return;
                  updatePointerCoords(e.clientX, e.clientY, miniPadRef.current);
                }}
                onPointerUp={() => setIsDraggingText(false)}
                onPointerCancel={() => setIsDraggingText(false)}
                className="relative w-full max-w-[210px] aspect-[9/16] rounded-xl border border-zinc-800 bg-black overflow-hidden cursor-crosshair touch-none select-none"
              >
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                  <span className="text-[11px] text-zinc-600 text-center px-3">
                    Drag here or directly on the 9:16 video above
                  </span>
                </div>
                <div
                  dir={langMeta.rtl ? 'rtl' : 'ltr'}
                  className="absolute -translate-x-1/2 -translate-y-1/2 max-w-[88%] truncate rounded-md border border-emerald-500/70 bg-emerald-500/15 px-2 py-1 text-center font-bold pointer-events-none"
                  style={{
                    left: `${textX}%`,
                    top: `${textY}%`,
                    color: textColor,
                    fontSize: `${Math.max(11, Math.round(textSize * 0.45))}px`,
                    fontFamily: textFont,
                  }}
                >
                  {overlayText.trim() || 'Sample Text'}
                </div>
              </div>

              <div className="flex items-center gap-2">
                {[
                  { label: 'Top', y: 20 },
                  { label: 'Center', y: 50 },
                  { label: 'Bottom', y: 78 },
                ].map((pos) => (
                  <button
                    key={pos.label}
                    type="button"
                    onClick={() => {
                      setTextX(50);
                      setTextY(pos.y);
                    }}
                    className="rounded-lg border border-zinc-800 bg-black px-3 py-1.5 text-[11px] font-semibold text-zinc-300 hover:border-emerald-500 hover:text-white cursor-pointer"
                  >
                    {pos.label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* FORM 4 — FACTORY / BUSINESS */}
        <section
          id="form-4"
          aria-labelledby="form-4-title"
          className="rounded-2xl border border-zinc-800 bg-[#0b0b0e] p-4 sm:p-6 space-y-5 scroll-mt-20"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-4">
            <div className="flex items-center gap-2.5">
              <Building2 className="h-5 w-5 text-emerald-400 shrink-0" aria-hidden="true" />
              <div>
                <h2 id="form-4-title" className="font-display text-lg font-bold text-white">
                  Form 4 — Factory / Business
                </h2>
                <p className="text-xs text-zinc-400">
                  Save your Factory / Business Name and WhatsApp number, and tick to show on your 9:16 video
                </p>
              </div>
            </div>
          </div>

          <form onSubmit={handleSaveBusiness} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-zinc-300">Factory / Business Name</span>
                <input
                  type="text"
                  value={factoryName}
                  onChange={(e) => setFactoryName(e.target.value)}
                  placeholder="e.g., Al-Noor Textile Factory"
                  className="w-full rounded-xl border border-zinc-800 bg-black px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-emerald-500 min-h-[44px]"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs font-semibold text-zinc-300">Phone / WhatsApp Number</span>
                <input
                  type="tel"
                  value={businessPhone}
                  onChange={(e) => setBusinessPhone(e.target.value)}
                  placeholder="e.g., +92 300 1234567"
                  className="w-full rounded-xl border border-zinc-800 bg-black px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-emerald-500 min-h-[44px]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
              <label className="inline-flex items-center gap-3 cursor-pointer min-h-[44px] select-none">
                <input
                  type="checkbox"
                  checked={showBusinessInVideo}
                  onChange={(e) => setShowBusinessInVideo(e.target.checked)}
                  className="h-5 w-5 rounded border-zinc-700 bg-black accent-emerald-500 cursor-pointer"
                />
                <span className="text-xs sm:text-sm font-semibold text-white">
                  Show in video (Display Factory &amp; WhatsApp bar on 9:16 Short)
                </span>
              </label>

              <div className="flex items-center gap-3">
                {businessSavedMsg && (
                  <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-400">
                    <Check className="h-4 w-4" aria-hidden="true" />
                    Saved
                  </span>
                )}
                <button
                  type="submit"
                  className="rounded-xl bg-emerald-500 px-6 py-2.5 text-xs font-extrabold text-black hover:bg-emerald-400 transition-colors cursor-pointer min-h-[44px]"
                >
                  Save
                </button>
              </div>
            </div>
          </form>
        </section>

        {/* FORM 5 — LANGUAGE + SCORE */}
        <section
          id="form-5"
          aria-labelledby="form-5-title"
          className="rounded-2xl border border-zinc-800 bg-[#0b0b0e] p-4 sm:p-6 space-y-5 scroll-mt-20"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-zinc-800 pb-4">
            <div className="flex items-center gap-2.5">
              <Trophy className="h-5 w-5 text-emerald-400 shrink-0" aria-hidden="true" />
              <div>
                <h2 id="form-5-title" className="font-display text-lg font-bold text-white">
                  Form 5 — Language + Score
                </h2>
                <p className="text-xs text-zinc-400">
                  Choose Language (Urdu, English, Hindi, Arabic, Punjabi) and add live Cricket / Football Score
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-5">
            {/* Language Buttons */}
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-300">
                  <Globe className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  <span>Select Language</span>
                </span>
                <span dir={langMeta.rtl ? 'rtl' : 'ltr'} className="text-xs text-emerald-400">
                  {langMeta.helperText}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(['Urdu', 'English', 'Hindi', 'Arabic', 'Punjabi'] as const).map((lang) => {
                  const active = language === lang;
                  return (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => setLanguage(lang)}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition-colors cursor-pointer min-h-[44px] ${
                        active
                          ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                          : 'border-zinc-800 bg-black text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      <span>{lang}</span>
                      {LANGUAGE_META[lang].nativeLabel !== lang && (
                        <span className="ml-1.5 text-[11px] font-normal text-zinc-400">
                          ({LANGUAGE_META[lang].nativeLabel})
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Cricket / Football Score Box */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end border-t border-zinc-800 pt-4">
              <div className="md:col-span-4 space-y-1.5">
                <span className="block text-xs font-semibold text-zinc-300">Sport Type</span>
                <div className="grid grid-cols-2 gap-2">
                  {(['Cricket', 'Football'] as const).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setSport(s)}
                      className={`rounded-xl border py-2.5 text-xs font-bold cursor-pointer min-h-[44px] ${
                        sport === s
                          ? 'border-emerald-500 bg-emerald-500/20 text-emerald-300'
                          : 'border-zinc-800 bg-black text-zinc-300 hover:border-zinc-700'
                      }`}
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>

              <label className="md:col-span-8 block space-y-1.5">
                <span className="block text-xs font-semibold text-zinc-300">
                  Cricket / Football Score Box
                </span>
                <input
                  type="text"
                  dir={langMeta.rtl ? 'rtl' : 'ltr'}
                  value={scoreText}
                  onChange={(e) => {
                    setScoreText(e.target.value);
                    if (e.target.value.trim() && !showScoreInVideo) {
                      setShowScoreInVideo(true);
                    }
                  }}
                  placeholder={langMeta.scoreHint}
                  className="w-full rounded-xl border border-zinc-800 bg-black px-4 py-3 text-sm text-white placeholder:text-zinc-500 outline-none focus:border-emerald-500 min-h-[44px]"
                />
              </label>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex items-center gap-3 cursor-pointer min-h-[44px] select-none">
                <input
                  type="checkbox"
                  checked={showScoreInVideo}
                  onChange={(e) => setShowScoreInVideo(e.target.checked)}
                  className="h-5 w-5 rounded border-zinc-700 bg-black accent-emerald-500 cursor-pointer"
                />
                <span className="text-xs sm:text-sm font-semibold text-white">
                  Show {sport} Score Bar in 9:16 Video
                </span>
              </label>

              {scoreText.trim() && (
                <button
                  type="button"
                  onClick={() => setScoreText('')}
                  className="text-xs font-semibold text-zinc-400 hover:text-white underline underline-offset-4 cursor-pointer"
                >
                  Clear Score
                </button>
              )}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-800 bg-black py-6 px-4 text-center text-xs text-zinc-500">
        <div className="mx-auto max-w-[1160px] flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>© 2026 TheClipMaker.com · Browser-Based 9:16 Shorts &amp; MP3 Studio</span>
          <span>Videos stay private inside your device browser</span>
        </div>
      </footer>
    </div>
  );
}
