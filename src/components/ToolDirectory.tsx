import {
  ArrowUpRight,
  Clapperboard,
  FileImage,
  Film,
  Image as ImageIcon,
  Instagram,
  Music,
  Scissors,
  Share2,
} from 'lucide-react';
import type { ToolDefinition, ToolId } from '../types/studio';

export const TOOL_DEFINITIONS: ToolDefinition[] = [
  {
    id: 'instagram',
    title: 'Instagram Reels Downloader',
    summary: 'Inspect public Reels and posts to extract cover art and available video streams with no watermark.',
    specLabel: '4K · No Watermark · Cover Frame',
    actionLabel: 'Open Tool',
    category: 'downloader',
    placeholderUrl: 'https://www.instagram.com/reel/...',
  },
  {
    id: 'youtube',
    title: 'YouTube Downloader 4K',
    summary: 'Fetch video metadata, embed preview, and all four verified YouTube HD thumbnail resolutions.',
    specLabel: '360p to 4K · Metadata · Thumbnails',
    actionLabel: 'Open Tool',
    category: 'downloader',
    placeholderUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  },
  {
    id: 'facebook',
    title: 'Facebook Reels Downloader',
    summary: 'Extract public Facebook Reel posters, titles, and accessible video stream links cleanly.',
    specLabel: 'Reels & Videos · Public Links',
    actionLabel: 'Open Tool',
    category: 'downloader',
    placeholderUrl: 'https://www.facebook.com/reel/...',
  },
  {
    id: 'tiktok',
    title: 'TikTok Downloader',
    summary: 'Pull TikTok creator attribution, cover image, and clean video streams without watermarks.',
    specLabel: 'HD Quality · No Watermark',
    actionLabel: 'Open Tool',
    category: 'downloader',
    placeholderUrl: 'https://www.tiktok.com/@creator/video/...',
  },
  {
    id: 'clipper',
    title: 'The Clip Maker',
    summary: 'Trim any video down to the exact second, reframe for 9:16 or 1:1, and burn in custom captions.',
    specLabel: 'In-Browser · 9:16 & 16:9 · Captions',
    actionLabel: 'Open Tool',
    category: 'studio',
  },
  {
    id: 'audio',
    title: 'Video to Audio MP3',
    summary: 'Decode any video audio track, trim the waveform visually, and export real MP3 or lossless WAV.',
    specLabel: 'MP3 320kbps · WAV · Waveform',
    actionLabel: 'Open Tool',
    category: 'studio',
  },
  {
    id: 'thumbnail',
    title: 'Thumbnail Downloader',
    summary: 'Save YouTube 1280×720 HD thumbnails or capture any exact frame from a local video as PNG.',
    specLabel: '1280×720 HD · Frame Grabber',
    actionLabel: 'Open Tool',
    category: 'studio',
  },
  {
    id: 'pdf',
    title: 'PDF to JPG',
    summary: 'PDF to Image — render every page of any PDF document in HD and download crisp JPG images.',
    specLabel: 'PDF to Image · Multi-Page HD',
    actionLabel: 'Open Tool',
    category: 'studio',
  },
];

function ToolIcon({ id }: { id: ToolId }) {
  const cls = 'h-5 w-5 text-pink-400';
  switch (id) {
    case 'instagram':
      return <Instagram className={cls} aria-hidden="true" />;
    case 'youtube':
      return <Film className={cls} aria-hidden="true" />;
    case 'facebook':
      return <Share2 className={cls} aria-hidden="true" />;
    case 'tiktok':
      return <Clapperboard className={cls} aria-hidden="true" />;
    case 'clipper':
      return <Scissors className={cls} aria-hidden="true" />;
    case 'audio':
      return <Music className={cls} aria-hidden="true" />;
    case 'thumbnail':
      return <ImageIcon className={cls} aria-hidden="true" />;
    case 'pdf':
      return <FileImage className={cls} aria-hidden="true" />;
    case 'long-video':
      return <Film className={cls} aria-hidden="true" />;
  }
}

interface ToolDirectoryProps {
  activeTool: ToolId;
  onSelectTool: (id: ToolId) => void;
  onOpenPage?: (id: ToolId) => void;
}

const TOOL_PAGE_HREFS: Record<ToolId, string> = {
  youtube: '/youtube.html',
  instagram: '/instagram.html',
  facebook: '/facebook.html',
  tiktok: '/tiktok.html',
  clipper: '/clipmaker.html',
  audio: '/audio.html',
  thumbnail: '/thumbnail.html',
  pdf: '/pdf-to-jpg.html',
  'long-video': '/long-video-tools.html',
};

export function ToolDirectory({ activeTool, onSelectTool, onOpenPage }: ToolDirectoryProps) {
  return (
    <section id="tools" className="mx-auto max-w-[1200px] px-5 py-14 border-t border-white/10">
      <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between mb-8">
        <div>
          <h2 className="font-display text-2xl md:text-3xl font-bold tracking-tight text-white">
            All Free Creator Tools
          </h2>
          <p className="mt-1.5 text-sm md:text-base text-zinc-400 max-w-2xl">
            Eight focused utilities built for short-form editors. Inspect public video links or process local footage and PDFs directly in your browser.
          </p>
        </div>
        <div className="text-xs text-zinc-400 tabular-nums whitespace-nowrap shrink-0">
          8 Free Tools · Zero Account Required
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {TOOL_DEFINITIONS.map((tool) => {
          const isActive = activeTool === tool.id;

          return (
            <article
              key={tool.id}
              className={`flex flex-col justify-between rounded-2xl border p-5 transition-colors duration-150 ${
                isActive
                  ? 'border-pink-500/70 bg-[#180E29]'
                  : 'border-white/10 bg-[#120A1E] hover:border-white/25'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5 border border-white/10">
                    <ToolIcon id={tool.id} />
                  </div>
                  <span className="text-[11px] text-zinc-400 whitespace-nowrap truncate">
                    {tool.specLabel}
                  </span>
                </div>

                <h3 className="mt-4 font-display text-base font-bold text-white">
                  {tool.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                  {tool.summary}
                </p>
              </div>

              <div className="mt-5 pt-4 border-t border-white/10 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectTool(tool.id)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-pink-400 ${
                    isActive
                      ? 'bg-pink-600 text-white hover:bg-pink-500'
                      : 'bg-white/10 text-white hover:bg-pink-600'
                  }`}
                >
                  <span>{tool.actionLabel}</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>

                <a
                  href={TOOL_PAGE_HREFS[tool.id]}
                  onClick={(e) => {
                    if (onOpenPage) {
                      e.preventDefault();
                      onOpenPage(tool.id);
                    }
                  }}
                  className="text-xs font-medium text-zinc-400 hover:text-white underline decoration-white/20 underline-offset-4 whitespace-nowrap shrink-0 transition-colors"
                >
                  Open Page
                </a>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
