import { Mp3Encoder } from '@breezystack/lamejs';
import type { AspectPreset, CaptionSettings } from '../types/studio';

export function formatTimecode(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00.0';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  const tenths = Math.floor((seconds % 1) * 10);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Generates a real playable 5-second vertical 720x1280 demo reel (.webm)
 * using our generated sample frame + smooth motion + Web Audio ambient chord.
 */
export async function generateSampleReelFile(posterSrc: string): Promise<File> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not load sample poster image.'));
    el.src = posterSrc;
  });

  const width = 720;
  const height = 1280;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable.');

  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const audioCtx = new AudioCtx();
  const dest = audioCtx.createMediaStreamDestination();

  // Gentle ambient chord (A minor 9th pad)
  const masterGain = audioCtx.createGain();
  masterGain.gain.setValueAtTime(0.001, audioCtx.currentTime);
  masterGain.gain.exponentialRampToValueAtTime(0.16, audioCtx.currentTime + 0.8);
  masterGain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 4.9);
  masterGain.connect(dest);

  const freqs = [220, 261.63, 329.63, 392, 493.88];
  const oscs = freqs.map((f, idx) => {
    const osc = audioCtx.createOscillator();
    osc.type = idx % 2 === 0 ? 'sine' : 'triangle';
    osc.frequency.setValueAtTime(f, audioCtx.currentTime);
    const g = audioCtx.createGain();
    g.gain.value = 0.2;
    osc.connect(g);
    g.connect(masterGain);
    osc.start();
    return osc;
  });

  const videoStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...videoStream.getVideoTracks(),
    ...dest.stream.getAudioTracks(),
  ]);

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
    ? 'video/webm;codecs=vp9,opus'
    : 'video/webm';

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 2_800_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const durationMs = 4600;
  const startTs = performance.now();

  recorder.start(100);

  await new Promise<void>((resolve) => {
    const drawFrame = () => {
      const elapsed = performance.now() - startTs;
      const t = Math.min(elapsed / durationMs, 1);

      const scale = 1.0 + t * 0.08;
      const drawW = width * scale;
      const drawH = height * scale;
      const offsetX = (width - drawW) / 2;
      const offsetY = (height - drawH) / 2;

      ctx.fillStyle = '#090510';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, offsetX, offsetY, drawW, drawH);

      // Subtle vignette for crisp legibility
      const grad = ctx.createLinearGradient(0, height * 0.65, 0, height);
      grad.addColorStop(0, 'rgba(9, 5, 16, 0)');
      grad.addColorStop(1, 'rgba(9, 5, 16, 0.55)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, height * 0.65, width, height * 0.35);

      if (elapsed < durationMs) {
        requestAnimationFrame(drawFrame);
      } else {
        recorder.stop();
        oscs.forEach((o) => o.stop());
        audioCtx.close().catch(() => undefined);
        resolve();
      }
    };
    requestAnimationFrame(drawFrame);
  });

  const blob = await new Promise<Blob>((resolve) => {
    if (recorder.state === 'inactive') {
      resolve(new Blob(chunks, { type: 'video/webm' }));
      return;
    }
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: 'video/webm' }));
    };
  });

  return new File([blob], 'sample-creator-reel.webm', { type: 'video/webm' });
}

function getExportDimensions(
  srcWidth: number,
  srcHeight: number,
  aspect: AspectPreset
): { width: number; height: number } {
  if (aspect === '9:16') return { width: 720, height: 1280 };
  if (aspect === '1:1') return { width: 1080, height: 1080 };
  if (aspect === '16:9') return { width: 1280, height: 720 };
  const safeW = Math.max(2, Math.round(srcWidth / 2) * 2) || 1280;
  const safeH = Math.max(2, Math.round(srcHeight / 2) * 2) || 720;
  return { width: safeW, height: safeH };
}

export function drawCaptionOnCanvas(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  caption: CaptionSettings
): void {
  const trimmed = caption.text.trim();
  if (!trimmed) return;

  const scaleFactor = canvasWidth / 720;
  const fontPx = Math.round(caption.fontSize * scaleFactor);
  ctx.font = `700 ${fontPx}px "Plus Jakarta Sans", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const maxLineWidth = canvasWidth * 0.84;
  const words = trimmed.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxLineWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);

  const lineHeight = fontPx * 1.28;
  const totalHeight = lines.length * lineHeight;

  let centerY = canvasHeight * 0.82;
  if (caption.position === 'top') centerY = canvasHeight * 0.16;
  if (caption.position === 'center') centerY = canvasHeight * 0.5;

  const startY = centerY - totalHeight / 2 + lineHeight / 2;

  lines.forEach((line, idx) => {
    const y = startY + idx * lineHeight;
    const metrics = ctx.measureText(line);
    const padX = fontPx * 0.45;
    const padY = fontPx * 0.22;

    if (caption.style === 'boxed') {
      ctx.fillStyle = 'rgba(9, 5, 16, 0.86)';
      const boxW = metrics.width + padX * 2;
      const boxH = fontPx + padY * 2;
      const x = canvasWidth / 2 - boxW / 2;
      const boxY = y - boxH / 2;
      ctx.beginPath();
      ctx.roundRect(x, boxY, boxW, boxH, 10 * scaleFactor);
      ctx.fill();
    } else if (caption.style === 'shadow') {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.9)';
      ctx.shadowBlur = 12 * scaleFactor;
      ctx.shadowOffsetY = 3 * scaleFactor;
    }

    ctx.fillStyle = caption.textColor;
    ctx.fillText(line, canvasWidth / 2, y);

    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
  });
}

export interface ExportTextOverlay {
  text: string;
  xPct: number;
  yPct: number;
  fontSize: number;
  color: string;
  fontFamily: string;
  isRtl?: boolean;
}

export interface ExportBusinessOverlay {
  show: boolean;
  factoryName: string;
  phone: string;
}

export interface ExportScoreOverlay {
  show: boolean;
  sport: 'Cricket' | 'Football';
  text: string;
  isRtl?: boolean;
}

function drawCustomOverlays(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: {
    textOverlay?: ExportTextOverlay;
    businessOverlay?: ExportBusinessOverlay;
    scoreOverlay?: ExportScoreOverlay;
  }
): void {
  const scaleFactor = width / 720;

  // 1. Scoreboard bar (Form 5) at top
  const score = options.scoreOverlay;
  if (score && score.show && score.text.trim()) {
    const padX = 22 * scaleFactor;
    const barH = 66 * scaleFactor;
    const barY = 38 * scaleFactor;
    const barW = width - padX * 2;

    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.84)';
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.75)';
    ctx.lineWidth = 2 * scaleFactor;
    ctx.beginPath();
    ctx.roundRect(padX, barY, barW, barH, 14 * scaleFactor);
    ctx.fill();
    ctx.stroke();

    const badgeW = 128 * scaleFactor;
    ctx.fillStyle = '#10B981';
    ctx.beginPath();
    ctx.roundRect(padX + 10 * scaleFactor, barY + 11 * scaleFactor, badgeW, barH - 22 * scaleFactor, 9 * scaleFactor);
    ctx.fill();

    ctx.fillStyle = '#000000';
    ctx.font = `800 ${Math.round(21 * scaleFactor)}px "Plus Jakarta Sans", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(score.sport.toUpperCase(), padX + 10 * scaleFactor + badgeW / 2, barY + barH / 2);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(24 * scaleFactor)}px "Plus Jakarta Sans", "Noto Naskh Arabic", system-ui, sans-serif`;
    ctx.textAlign = 'left';
    if ('direction' in ctx) {
      ctx.direction = score.isRtl ? 'rtl' : 'ltr';
    }
    const textStartX = score.isRtl ? width - padX - 18 * scaleFactor : padX + badgeW + 24 * scaleFactor;
    if (score.isRtl) ctx.textAlign = 'right';
    ctx.fillText(score.text.trim().slice(0, 48), textStartX, barY + barH / 2);
    ctx.restore();
  }

  // 2. Draggable Text Overlay (Form 3)
  const txt = options.textOverlay;
  if (txt && txt.text.trim()) {
    ctx.save();
    const fontPx = Math.round(txt.fontSize * 1.95 * scaleFactor);
    ctx.font = `800 ${fontPx}px ${txt.fontFamily}, "Noto Naskh Arabic", "Noto Sans Devanagari", "Noto Sans Gurmukhi", system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if ('direction' in ctx) {
      ctx.direction = txt.isRtl ? 'rtl' : 'ltr';
    }

    const anchorX = (Math.min(92, Math.max(8, txt.xPct)) / 100) * width;
    const anchorY = (Math.min(92, Math.max(8, txt.yPct)) / 100) * height;
    const maxLineW = width * 0.84;
    const lines = txt.text.trim().split(/\n/).flatMap((para) => {
      const words = para.split(/\s+/);
      const wrapped: string[] = [];
      let line = '';
      for (const w of words) {
        const candidate = line ? `${line} ${w}` : w;
        if (ctx.measureText(candidate).width > maxLineW && line) {
          wrapped.push(line);
          line = w;
        } else {
          line = candidate;
        }
      }
      if (line) wrapped.push(line);
      return wrapped;
    });

    const lineHeight = fontPx * 1.25;
    const startY = anchorY - ((lines.length - 1) * lineHeight) / 2;

    lines.forEach((line, idx) => {
      const y = startY + idx * lineHeight;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.92)';
      ctx.shadowBlur = 12 * scaleFactor;
      ctx.shadowOffsetY = 3 * scaleFactor;
      ctx.lineWidth = Math.max(2, Math.round(fontPx * 0.08));
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.75)';
      ctx.strokeText(line, anchorX, y);
      ctx.fillStyle = txt.color;
      ctx.fillText(line, anchorX, y);
    });
    ctx.restore();
  }

  // 3. Factory / Business Watermark Bar (Form 4) at bottom
  const biz = options.businessOverlay;
  if (biz && biz.show && (biz.factoryName.trim() || biz.phone.trim())) {
    ctx.save();
    const padX = 24 * scaleFactor;
    const cardH = 104 * scaleFactor;
    const cardY = height - cardH - 36 * scaleFactor;
    const cardW = width - padX * 2;

    ctx.fillStyle = 'rgba(5, 5, 8, 0.88)';
    ctx.strokeStyle = 'rgba(16, 185, 129, 0.65)';
    ctx.lineWidth = 2 * scaleFactor;
    ctx.beginPath();
    ctx.roundRect(padX, cardY, cardW, cardH, 16 * scaleFactor);
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (biz.factoryName.trim()) {
      ctx.fillStyle = '#FFFFFF';
      ctx.font = `800 ${Math.round(28 * scaleFactor)}px "Plus Jakarta Sans", "Noto Naskh Arabic", system-ui, sans-serif`;
      const nameY = biz.phone.trim() ? cardY + cardH * 0.36 : cardY + cardH * 0.5;
      ctx.fillText(biz.factoryName.trim().slice(0, 42), width / 2, nameY);
    }

    if (biz.phone.trim()) {
      ctx.fillStyle = '#34D399';
      ctx.font = `700 ${Math.round(24 * scaleFactor)}px "JetBrains Mono", monospace`;
      const phoneY = biz.factoryName.trim() ? cardY + cardH * 0.72 : cardY + cardH * 0.5;
      ctx.fillText(`WhatsApp: ${biz.phone.trim().slice(0, 28)}`, width / 2, phoneY);
    }
    ctx.restore();
  }
}

export async function exportTrimmedClip(params: {
  sourceUrl: string;
  startTime: number;
  endTime: number;
  aspect: AspectPreset;
  fitMode?: 'contain' | 'cover';
  caption: CaptionSettings;
  textOverlay?: ExportTextOverlay;
  businessOverlay?: ExportBusinessOverlay;
  scoreOverlay?: ExportScoreOverlay;
  onProgress: (pct: number) => void;
}): Promise<{ blob: Blob; extension: string }> {
  const {
    sourceUrl,
    startTime,
    endTime,
    aspect,
    fitMode = 'contain',
    caption,
    textOverlay,
    businessOverlay,
    scoreOverlay,
    onProgress,
  } = params;
  const duration = Math.max(0.5, endTime - startTime);

  const video = document.createElement('video');
  video.src = sourceUrl;
  video.crossOrigin = 'anonymous';
  video.playsInline = true;

  await new Promise<void>((resolve, reject) => {
    video.onloadedmetadata = () => resolve();
    video.onerror = () => reject(new Error('Could not load video for export.'));
  });

  const { width, height } = getExportDimensions(video.videoWidth, video.videoHeight, aspect);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas context unavailable.');

  video.currentTime = startTime;
  await new Promise<void>((resolve) => {
    video.onseeked = () => resolve();
  });

  const canvasStream = canvas.captureStream(30);
  const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

  let audioCtx: AudioContext | null = null;
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    audioCtx = new AudioCtx();
    const sourceNode = audioCtx.createMediaElementSource(video);
    const dest = audioCtx.createMediaStreamDestination();
    sourceNode.connect(dest);
    tracks.push(...dest.stream.getAudioTracks());
  } catch {
    // Video might not have an audio track or browser blocked capture; continue video-only
  }

  const combined = new MediaStream(tracks);
  const preferredMimes = [
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
  ];
  const selectedMime = preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';
  const extension = selectedMime.includes('mp4') ? 'mp4' : 'webm';

  const recorder = new MediaRecorder(combined, {
    mimeType: selectedMime,
    videoBitsPerSecond: 4_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (ev) => {
    if (ev.data.size > 0) chunks.push(ev.data);
  };

  const stoppedPromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: selectedMime }));
    };
  });

  const drawVideoFrame = () => {
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, 0, width, height);

    const srcRatio = (video.videoWidth || 16) / (video.videoHeight || 9);
    const dstRatio = width / height;

    let drawW = width;
    let drawH = height;
    let drawX = 0;
    let drawY = 0;

    if (aspect === 'original') {
      drawW = width;
      drawH = height;
    } else if (fitMode === 'contain') {
      if (srcRatio > dstRatio) {
        drawW = width;
        drawH = width / srcRatio;
        drawY = (height - drawH) / 2;
      } else {
        drawH = height;
        drawW = height * srcRatio;
        drawX = (width - drawW) / 2;
      }
    } else {
      if (srcRatio > dstRatio) {
        drawH = height;
        drawW = height * srcRatio;
        drawX = (width - drawW) / 2;
      } else {
        drawW = width;
        drawH = width / srcRatio;
        drawY = (height - drawH) / 2;
      }
    }

    ctx.drawImage(video, drawX, drawY, drawW, drawH);
    drawCaptionOnCanvas(ctx, width, height, caption);
    drawCustomOverlays(ctx, width, height, {
      textOverlay,
      businessOverlay,
      scoreOverlay,
    });
  };

  recorder.start(100);
  await video.play();

  await new Promise<void>((resolve) => {
    const tick = () => {
      drawVideoFrame();
      const progress = Math.min(100, Math.max(0, ((video.currentTime - startTime) / duration) * 100));
      onProgress(Math.round(progress));

      if (video.currentTime >= endTime || video.ended) {
        video.pause();
        if (recorder.state !== 'inactive') recorder.stop();
        resolve();
        return;
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });

  const blob = await stoppedPromise;

  if (audioCtx) {
    await audioCtx.close().catch(() => undefined);
  }
  onProgress(100);
  return { blob, extension };
}

export async function decodeAudioAndPeaks(file: File): Promise<{
  audioBuffer: AudioBuffer;
  peaks: number[];
}> {
  const arrayBuffer = await file.arrayBuffer();
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const audioBuffer = await ctx.decodeAudioData(arrayBuffer);
    const channelData = audioBuffer.getChannelData(0);
    const barCount = 96;
    const blockSize = Math.max(1, Math.floor(channelData.length / barCount));
    const peaks: number[] = [];
    for (let i = 0; i < barCount; i++) {
      let max = 0;
      const offset = i * blockSize;
      for (let j = 0; j < blockSize && offset + j < channelData.length; j += 4) {
        const val = Math.abs(channelData[offset + j]);
        if (val > max) max = val;
      }
      peaks.push(Math.min(1, max));
    }
    return { audioBuffer, peaks };
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

function floatToInt16(float32: Float32Array): Int16Array {
  const out = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const clamped = Math.max(-1, Math.min(1, float32[i]));
    out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }
  return out;
}

export function encodeAudioSegment(params: {
  audioBuffer: AudioBuffer;
  startTime: number;
  endTime: number;
  format: 'mp3' | 'wav';
  kbps: 128 | 192 | 320;
}): Blob {
  const { audioBuffer, startTime, endTime, format, kbps } = params;
  const sampleRate = audioBuffer.sampleRate;
  const startSample = Math.max(0, Math.floor(startTime * sampleRate));
  const endSample = Math.min(audioBuffer.length, Math.floor(endTime * sampleRate));
  const length = Math.max(1, endSample - startSample);
  const channels = Math.min(2, audioBuffer.numberOfChannels);

  const leftSlice = audioBuffer.getChannelData(0).slice(startSample, startSample + length);
  const rightSlice =
    channels > 1 ? audioBuffer.getChannelData(1).slice(startSample, startSample + length) : leftSlice;

  if (format === 'wav') {
    const bytesPerSample = 2;
    const blockAlign = channels * bytesPerSample;
    const dataSize = length * blockAlign;
    const buffer = new ArrayBuffer(44 + dataSize);
    const view = new DataView(buffer);

    const writeStr = (offset: number, str: string) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + dataSize, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, channels, true);
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * blockAlign, true);
    view.setUint16(32, blockAlign, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, dataSize, true);

    let offset = 44;
    for (let i = 0; i < length; i++) {
      const l = Math.max(-1, Math.min(1, leftSlice[i]));
      view.setInt16(offset, l < 0 ? l * 0x8000 : l * 0x7fff, true);
      offset += 2;
      if (channels === 2) {
        const r = Math.max(-1, Math.min(1, rightSlice[i]));
        view.setInt16(offset, r < 0 ? r * 0x8000 : r * 0x7fff, true);
        offset += 2;
      }
    }
    return new Blob([buffer], { type: 'audio/wav' });
  }

  const encoder = new Mp3Encoder(channels, sampleRate, kbps);
  const left16 = floatToInt16(leftSlice);
  const right16 = channels === 2 ? floatToInt16(rightSlice) : undefined;
  const mp3Chunks: Uint8Array[] = [];
  const sampleBlockSize = 1152;

  for (let i = 0; i < left16.length; i += sampleBlockSize) {
    const leftChunk = left16.subarray(i, i + sampleBlockSize);
    const rightChunk = right16 ? right16.subarray(i, i + sampleBlockSize) : undefined;
    const encoded = encoder.encodeBuffer(leftChunk, rightChunk);
    if (encoded.length > 0) {
      mp3Chunks.push(new Uint8Array(encoded));
    }
  }
  const flushed = encoder.flush();
  if (flushed.length > 0) {
    mp3Chunks.push(new Uint8Array(flushed));
  }

  const blobParts: BlobPart[] = mp3Chunks.map((chunk) => {
    const copy = new Uint8Array(chunk.byteLength);
    copy.set(chunk);
    return copy.buffer;
  });

  return new Blob(blobParts, { type: 'audio/mpeg' });
}

export async function captureVideoFrame(
  video: HTMLVideoElement,
  format: 'image/png' | 'image/jpeg'
): Promise<Blob> {
  const width = video.videoWidth || 1280;
  const height = video.videoHeight || 720;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas unavailable.');
  ctx.drawImage(video, 0, 0, width, height);

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode frame image.'));
      },
      format,
      0.94
    );
  });
}
