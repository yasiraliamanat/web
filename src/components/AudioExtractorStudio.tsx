import { useEffect, useRef, useState } from 'react';
import {
  Download,
  Loader2,
  Music,
  Pause,
  Play,
  Sparkles,
  Upload,
} from 'lucide-react';
import {
  decodeAudioAndPeaks,
  encodeAudioSegment,
  formatBytes,
  formatTimecode,
  triggerBlobDownload,
} from '../utils/mediaEngine';

interface AudioExtractorStudioProps {
  videoFile: File | null;
  isGeneratingSample: boolean;
  onSelectFile: (file: File) => void;
  onLoadSample: () => void;
}

export function AudioExtractorStudio({
  videoFile,
  isGeneratingSample,
  onSelectFile,
  onLoadSample,
}: AudioExtractorStudioProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const previewCtxRef = useRef<AudioContext | null>(null);

  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [decoding, setDecoding] = useState(false);
  const [decodeError, setDecodeError] = useState<string | null>(null);

  const [startTime, setStartTime] = useState(0);
  const [endTime, setEndTime] = useState(0);
  const [format, setFormat] = useState<'mp3' | 'wav'>('mp3');
  const [kbps, setKbps] = useState<128 | 192 | 320>(320);
  const [encoding, setEncoding] = useState(false);
  const [playingPreview, setPlayingPreview] = useState(false);

  const stopPreview = () => {
    try {
      previewSourceRef.current?.stop();
    } catch {
      // ignore if already stopped
    }
    previewSourceRef.current = null;
    if (previewCtxRef.current) {
      previewCtxRef.current.close().catch(() => undefined);
      previewCtxRef.current = null;
    }
    setPlayingPreview(false);
  };

  useEffect(() => {
    stopPreview();
    if (!videoFile) {
      setAudioBuffer(null);
      setPeaks([]);
      setDecodeError(null);
      return;
    }

    let cancelled = false;
    setDecoding(true);
    setDecodeError(null);

    decodeAudioAndPeaks(videoFile)
      .then(({ audioBuffer: buf, peaks: p }) => {
        if (cancelled) return;
        setAudioBuffer(buf);
        setPeaks(p);
        setStartTime(0);
        setEndTime(buf.duration);
      })
      .catch(() => {
        if (cancelled) return;
        setAudioBuffer(null);
        setPeaks([]);
        setDecodeError(
          'Could not decode an audio track from this file. Make sure the video contains an audio stream.'
        );
      })
      .finally(() => {
        if (!cancelled) setDecoding(false);
      });

    return () => {
      cancelled = true;
      stopPreview();
    };
  }, [videoFile]);

  // Draw waveform canvas whenever peaks or trim range changes
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || peaks.length === 0 || !audioBuffer) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#090510';
    ctx.fillRect(0, 0, w, h);

    const dur = audioBuffer.duration || 1;
    const startFrac = startTime / dur;
    const endFrac = endTime / dur;

    const barWidth = w / peaks.length;
    peaks.forEach((amp, idx) => {
      const frac = idx / peaks.length;
      const inRange = frac >= startFrac && frac <= endFrac;
      const barH = Math.max(6, amp * (h * 0.78));
      const x = idx * barWidth + 1;
      const y = (h - barH) / 2;

      ctx.fillStyle = inRange ? '#EC4899' : '#3F3456';
      ctx.beginPath();
      ctx.roundRect(x, y, Math.max(2, barWidth - 3), barH, 2);
      ctx.fill();
    });
  }, [peaks, startTime, endTime, audioBuffer]);

  const toggleAudioPreview = () => {
    if (!audioBuffer) return;
    if (playingPreview) {
      stopPreview();
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    const source = ctx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(ctx.destination);
    const clipLen = Math.max(0.2, endTime - startTime);
    source.onended = () => {
      setPlayingPreview(false);
      ctx.close().catch(() => undefined);
    };
    previewCtxRef.current = ctx;
    previewSourceRef.current = source;
    source.start(0, startTime, clipLen);
    setPlayingPreview(true);
  };

  const handleConvertAndDownload = () => {
    if (!audioBuffer || encoding) return;
    setEncoding(true);

    setTimeout(() => {
      try {
        const blob = encodeAudioSegment({
          audioBuffer,
          startTime,
          endTime,
          format,
          kbps,
        });
        const baseName = videoFile?.name.replace(/\.[^.]+$/, '') || 'theclipmaker-audio';
        triggerBlobDownload(blob, `${baseName}.${format}`);
      } finally {
        setEncoding(false);
      }
    }, 30);
  };

  return (
    <div className="space-y-5">
      {!videoFile ? (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-white/20 bg-[#090510] px-6 py-14 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/5 border border-white/10">
            <Music className="h-6 w-6 text-pink-400" aria-hidden="true" />
          </div>
          <h3 className="mt-4 font-display text-lg font-bold text-white">
            Convert Any Video to MP3 or Lossless WAV
          </h3>
          <p className="mt-1.5 text-sm text-zinc-400 max-w-md">
            Upload an MP4, WebM, MOV, or audio file to inspect its waveform, trim the segment you want, and export MP3 up to 320 kbps.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <label className="inline-flex items-center gap-2 rounded-xl bg-pink-600 px-5 py-2.5 text-sm font-semibold text-white cursor-pointer hover:bg-pink-500 transition-colors whitespace-nowrap shrink-0">
              <Upload className="h-4 w-4" aria-hidden="true" />
              <span>Choose Video or Audio</span>
              <input
                type="file"
                accept="video/*,audio/*"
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
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 rounded-2xl border border-white/10 bg-[#090510] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10 text-xs text-zinc-400">
              <span className="font-medium text-white truncate max-w-[260px]">
                {videoFile.name}
              </span>
              <div className="flex items-center gap-3 tabular-nums">
                <span>{formatBytes(videoFile.size)}</span>
                {audioBuffer && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{(audioBuffer.sampleRate / 1000).toFixed(1)} kHz</span>
                    <span aria-hidden="true">·</span>
                    <span>{audioBuffer.numberOfChannels === 2 ? 'Stereo' : 'Mono'}</span>
                  </>
                )}
                <label className="text-pink-400 hover:text-pink-300 underline underline-offset-4 cursor-pointer whitespace-nowrap">
                  Replace
                  <input
                    type="file"
                    accept="video/*,audio/*"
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

            {decoding ? (
              <div className="flex items-center justify-center gap-3 py-14 text-sm text-zinc-300">
                <Loader2 className="h-5 w-5 animate-spin text-pink-400" aria-hidden="true" />
                <span>Decoding audio waveform...</span>
              </div>
            ) : decodeError ? (
              <p className="py-10 text-center text-sm text-rose-400" role="alert">
                {decodeError}
              </p>
            ) : audioBuffer ? (
              <>
                <canvas
                  ref={canvasRef}
                  width={760}
                  height={140}
                  className="w-full h-36 rounded-xl border border-white/10"
                />

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <label className="block text-xs text-zinc-400">
                    <div className="flex items-center justify-between mb-1">
                      <span>Audio Start</span>
                      <span className="font-mono text-white tabular-nums">
                        {formatTimecode(startTime)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0.2, audioBuffer.duration)}
                      step={0.1}
                      value={startTime}
                      onChange={(e) =>
                        setStartTime(Math.min(Number(e.target.value), Math.max(0, endTime - 0.2)))
                      }
                      className="w-full accent-pink-500 cursor-pointer"
                    />
                  </label>

                  <label className="block text-xs text-zinc-400">
                    <div className="flex items-center justify-between mb-1">
                      <span>Audio End</span>
                      <span className="font-mono text-white tabular-nums">
                        {formatTimecode(endTime)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0.2, audioBuffer.duration)}
                      step={0.1}
                      value={endTime}
                      onChange={(e) =>
                        setEndTime(
                          Math.max(Number(e.target.value), Math.min(audioBuffer.duration, startTime + 0.2))
                        )
                      }
                      className="w-full accent-pink-500 cursor-pointer"
                    />
                  </label>
                </div>

                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    onClick={toggleAudioPreview}
                    className="inline-flex items-center gap-2 rounded-xl bg-white/10 px-4 py-2 text-xs font-semibold text-white hover:bg-white/15 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {playingPreview ? (
                      <>
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Stop Preview</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Play Selection</span>
                      </>
                    )}
                  </button>

                  <span className="font-mono text-xs text-zinc-400 tabular-nums">
                    Selected: {formatTimecode(Math.max(0, endTime - startTime))}
                  </span>
                </div>
              </>
            ) : null}
          </div>

          <div className="lg:col-span-4 rounded-2xl border border-white/10 bg-[#090510] p-5 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div>
                <p className="text-xs font-semibold text-zinc-300 mb-2">Audio Format</p>
                <div className="grid grid-cols-2 gap-2">
                  {(['mp3', 'wav'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setFormat(fmt)}
                      className={`rounded-xl border px-3 py-2.5 text-xs font-bold uppercase transition-colors cursor-pointer ${
                        format === fmt
                          ? 'border-pink-500 bg-pink-600/20 text-white'
                          : 'border-white/10 bg-white/5 text-zinc-400 hover:text-white'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>

              {format === 'mp3' && (
                <div>
                  <p className="text-xs font-semibold text-zinc-300 mb-2">MP3 Bitrate</p>
                  <div className="grid grid-cols-3 gap-2">
                    {([128, 192, 320] as const).map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => setKbps(rate)}
                        className={`rounded-xl border px-2 py-2 font-mono text-xs font-semibold tabular-nums transition-colors cursor-pointer ${
                          kbps === rate
                            ? 'border-pink-500 bg-pink-600/20 text-white'
                            : 'border-white/10 bg-white/5 text-zinc-400 hover:text-white'
                        }`}
                      >
                        {rate}k
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              disabled={!audioBuffer || decoding || encoding}
              onClick={handleConvertAndDownload}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-pink-600 px-5 py-3 text-sm font-bold text-white whitespace-nowrap hover:bg-pink-500 disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              {encoding ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  <span>Encoding {format.toUpperCase()}...</span>
                </>
              ) : (
                <>
                  <Download className="h-4 w-4" aria-hidden="true" />
                  <span>Download {format.toUpperCase()}</span>
                </>
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
