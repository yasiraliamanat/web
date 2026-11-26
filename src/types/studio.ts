export type ToolId =
  | 'instagram'
  | 'youtube'
  | 'facebook'
  | 'tiktok'
  | 'clipper'
  | 'audio'
  | 'thumbnail'
  | 'pdf'
  | 'long-video';

export type PlatformId = 'youtube' | 'instagram' | 'tiktok' | 'facebook' | 'direct' | 'web';

export interface ThumbnailOption {
  label: string;
  resolution: string;
  url: string;
}

export interface MediaStreamOption {
  label: string;
  format: string;
  quality: string;
  url: string;
}

export interface InspectResult {
  ok: boolean;
  platform: PlatformId;
  url: string;
  title: string;
  author?: string;
  authorUrl?: string;
  description?: string;
  thumbnail?: string;
  thumbnails: ThumbnailOption[];
  streams: MediaStreamOption[];
  embedUrl?: string;
  videoId?: string;
  accessNote?: string;
  error?: string;
}

export type AspectPreset = 'original' | '9:16' | '1:1' | '16:9';

export type CaptionPosition = 'bottom' | 'center' | 'top';

export type CaptionStyle = 'boxed' | 'shadow' | 'minimal';

export interface CaptionSettings {
  text: string;
  position: CaptionPosition;
  style: CaptionStyle;
  fontSize: number;
  textColor: string;
  accentColor: string;
}

export interface ToolDefinition {
  id: ToolId;
  title: string;
  summary: string;
  specLabel: string;
  actionLabel: string;
  category: 'downloader' | 'studio';
  placeholderUrl?: string;
}
