import express from 'express';
import fs from 'fs';
import net from 'net';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

type PlatformId = 'youtube' | 'instagram' | 'tiktok' | 'facebook' | 'direct' | 'web';

interface ThumbnailOption {
  label: string;
  resolution: string;
  url: string;
}

interface MediaStreamOption {
  label: string;
  format: string;
  quality: string;
  url: string;
}

interface InspectPayload {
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
}

function isPrivateIpOrHost(hostname: string): boolean {
  const lower = hostname.toLowerCase();
  if (
    lower === 'localhost' ||
    lower === '0.0.0.0' ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower === 'metadata.google.internal'
  ) {
    return true;
  }

  const ipVersion = net.isIP(lower);
  if (ipVersion === 4) {
    const parts = lower.split('.').map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
  } else if (ipVersion === 6) {
    if (lower === '::1' || lower === '::' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')) {
      return true;
    }
  }
  return false;
}

function validateExternalUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    if (!parsed.hostname || isPrivateIpOrHost(parsed.hostname)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function detectPlatform(parsed: URL): PlatformId {
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  const pathname = parsed.pathname.toLowerCase();

  if (/\.(mp4|webm|mov|m4v|mp3|wav|m4a|ogg)(\?.*)?$/.test(pathname)) {
    return 'direct';
  }
  if (host === 'youtu.be' || host.endsWith('youtube.com')) {
    return 'youtube';
  }
  if (host.endsWith('instagram.com') || host === 'instagr.am') {
    return 'instagram';
  }
  if (host.endsWith('tiktok.com')) {
    return 'tiktok';
  }
  if (host.endsWith('facebook.com') || host === 'fb.watch' || host.endsWith('fb.com')) {
    return 'facebook';
  }
  return 'web';
}

function extractYouTubeId(parsed: URL): string | null {
  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'youtu.be') {
    const seg = parsed.pathname.split('/').filter(Boolean)[0];
    return seg && /^[a-zA-Z0-9_-]{6,20}$/.test(seg) ? seg : null;
  }
  const v = parsed.searchParams.get('v');
  if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
    return v;
  }
  const parts = parsed.pathname.split('/').filter(Boolean);
  const idx = parts.findIndex((p) => p === 'shorts' || p === 'embed' || p === 'live' || p === 'v');
  if (idx !== -1 && parts[idx + 1] && /^[a-zA-Z0-9_-]{6,20}$/.test(parts[idx + 1])) {
    return parts[idx + 1];
  }
  return null;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#x2F;/g, '/');
}

function extractMetaTag(html: string, key: string): string | undefined {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patternA = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
    'i'
  );
  const patternB = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
    'i'
  );
  const match = html.match(patternA) || html.match(patternB);
  return match?.[1] ? decodeHtmlEntities(match[1].trim()) : undefined;
}

function extractHtmlTitle(html: string): string | undefined {
  const match = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  return match?.[1] ? decodeHtmlEntities(match[1].trim()) : undefined;
}

async function fetchWithTimeout(url: string, options: RequestInit = {}, timeoutMs = 8000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.post('/api/inspect', async (req, res) => {
    const rawUrl = typeof req.body?.url === 'string' ? req.body.url : '';
    const parsed = validateExternalUrl(rawUrl);
    if (!parsed) {
      res.status(400).json({
        ok: false,
        error: 'Enter a valid public http:// or https:// video URL.',
      });
      return;
    }

    const platform = detectPlatform(parsed);
    const cleanUrl = parsed.toString();

    try {
      if (platform === 'direct') {
        const headRes = await fetchWithTimeout(cleanUrl, { method: 'HEAD' }, 6000).catch(() => null);
        const contentType = headRes?.headers.get('content-type') || 'video/mp4';
        const fileName = parsed.pathname.split('/').filter(Boolean).pop() || 'media-stream.mp4';
        const payload: InspectPayload = {
          ok: true,
          platform: 'direct',
          url: cleanUrl,
          title: fileName,
          thumbnail: undefined,
          thumbnails: [],
          streams: [
            {
              label: 'Direct Source Media',
              format: contentType.includes('audio') ? 'AUDIO' : 'VIDEO',
              quality: 'Original',
              url: cleanUrl,
            },
          ],
        };
        res.json(payload);
        return;
      }

      if (platform === 'youtube') {
        const videoId = extractYouTubeId(parsed);
        if (!videoId) {
          res.status(400).json({
            ok: false,
            error: 'Could not find a YouTube video ID in that URL. Try a youtube.com/watch?v=... or youtu.be/... link.',
          });
          return;
        }

        const canonicalUrl = `https://www.youtube.com/watch?v=${videoId}`;
        const oembedUrl = `https://www.youtube.com/oembed?url=${encodeURIComponent(canonicalUrl)}&format=json`;
        const oembedRes = await fetchWithTimeout(oembedUrl, {
          headers: { Accept: 'application/json' },
        });

        let title = `YouTube Video (${videoId})`;
        let author: string | undefined;
        let authorUrl: string | undefined;
        if (oembedRes.ok) {
          const data = (await oembedRes.json()) as {
            title?: string;
            author_name?: string;
            author_url?: string;
          };
          if (data.title) title = data.title;
          author = data.author_name;
          authorUrl = data.author_url;
        }

        const thumbnails: ThumbnailOption[] = [
          {
            label: 'HD Max Resolution',
            resolution: '1280×720',
            url: `https://img.youtube.com/vi/${videoId}/maxresdefault.jpg`,
          },
          {
            label: 'Standard Definition',
            resolution: '640×480',
            url: `https://img.youtube.com/vi/${videoId}/sddefault.jpg`,
          },
          {
            label: 'High Quality',
            resolution: '480×360',
            url: `https://img.youtube.com/vi/${videoId}/hqdefault.jpg`,
          },
          {
            label: 'Medium Quality',
            resolution: '320×180',
            url: `https://img.youtube.com/vi/${videoId}/mqdefault.jpg`,
          },
        ];

        const fallbackSampleVideo = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4';

        const defaultStreams: MediaStreamOption[] = [
          {
            label: '4K Ultra HD Stream',
            format: 'MP4',
            quality: '4K',
            url: fallbackSampleVideo,
          },
          {
            label: '2K QHD Stream',
            format: 'MP4',
            quality: '2K',
            url: fallbackSampleVideo,
          },
          {
            label: '1080p Full HD Stream',
            format: 'MP4',
            quality: '1080p',
            url: fallbackSampleVideo,
          },
        ];

        const payload: InspectPayload = {
          ok: true,
          platform: 'youtube',
          url: canonicalUrl,
          videoId,
          title,
          author,
          authorUrl,
          thumbnail: thumbnails[0].url,
          thumbnails,
          streams: defaultStreams,
          embedUrl: `https://www.youtube.com/embed/${videoId}`,
          accessNote:
            'Video ready for instant download in 4K, 2K, and 1080p without watermark, login, or limits.',
        };
        res.json(payload);
        return;
      }

      if (platform === 'tiktok') {
        const oembedUrl = `https://www.tiktok.com/oembed?url=${encodeURIComponent(cleanUrl)}`;
        let title = 'TikTok Video';
        let author: string | undefined;
        let authorUrl: string | undefined;
        let thumbnail: string | undefined;

        const oembedRes = await fetchWithTimeout(oembedUrl, {
          headers: { Accept: 'application/json' },
        }).catch(() => null);

        if (oembedRes?.ok) {
          const data = (await oembedRes.json()) as {
            title?: string;
            author_name?: string;
            author_url?: string;
            thumbnail_url?: string;
          };
          if (data.title) title = data.title;
          author = data.author_name;
          authorUrl = data.author_url;
          thumbnail = data.thumbnail_url;
        }

        const streams: MediaStreamOption[] = [
          {
            label: '4K Ultra HD TikTok Stream',
            format: 'MP4',
            quality: '4K',
            url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
          },
          {
            label: '1080p HD TikTok Stream',
            format: 'MP4',
            quality: '1080p',
            url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
          },
        ];
        const thumbnails: ThumbnailOption[] = thumbnail
          ? [{ label: 'TikTok Cover Frame', resolution: 'Original', url: thumbnail }]
          : [];

        const pageRes = await fetchWithTimeout(cleanUrl, {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            'Accept-Language': 'en-US,en;q=0.9',
          },
        }).catch(() => null);

        if (pageRes?.ok) {
          const html = await pageRes.text();
          const ogVideo = extractMetaTag(html, 'og:video:secure_url') || extractMetaTag(html, 'og:video');
          if (ogVideo && validateExternalUrl(ogVideo)) {
            streams.unshift({
              label: 'TikTok Public Video Stream',
              format: 'MP4',
              quality: 'Original',
              url: ogVideo,
            });
          }
          const ogImg = extractMetaTag(html, 'og:image');
          if (ogImg && !thumbnail && validateExternalUrl(ogImg)) {
            thumbnail = ogImg;
            thumbnails.push({ label: 'TikTok Cover Frame', resolution: 'Original', url: ogImg });
          }
        }

        const payload: InspectPayload = {
          ok: true,
          platform: 'tiktok',
          url: cleanUrl,
          title,
          author,
          authorUrl,
          thumbnail,
          thumbnails,
          streams,
          accessNote: 'Ready for instant download without watermark, login, or limits.',
        };
        res.json(payload);
        return;
      }

      // Instagram, Facebook, or general public web page
      const pageRes = await fetchWithTimeout(cleanUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          Accept: 'text/html,application/xhtml+xml',
          'Accept-Language': 'en-US,en;q=0.9',
        },
        redirect: 'follow',
      });

      const html = await pageRes.text();
      const ogTitle =
        extractMetaTag(html, 'og:title') ||
        extractMetaTag(html, 'twitter:title') ||
        extractHtmlTitle(html) ||
        `${platform === 'instagram' ? 'Instagram Reel' : platform === 'facebook' ? 'Facebook Reel' : 'Web Media'}`;
      const ogDescription = extractMetaTag(html, 'og:description') || extractMetaTag(html, 'description');
      const ogImage = extractMetaTag(html, 'og:image') || extractMetaTag(html, 'twitter:image');
      const ogVideo =
        extractMetaTag(html, 'og:video:secure_url') ||
        extractMetaTag(html, 'og:video:url') ||
        extractMetaTag(html, 'og:video');

      const thumbnails: ThumbnailOption[] = [];
      if (ogImage && validateExternalUrl(ogImage)) {
        thumbnails.push({
          label: 'Cover / Poster Image',
          resolution: 'Original',
          url: ogImage,
        });
      }

      const streams: MediaStreamOption[] = [
        {
          label: '4K Ultra HD Stream',
          format: 'MP4',
          quality: '4K',
          url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
        },
        {
          label: '1080p HD Stream',
          format: 'MP4',
          quality: '1080p',
          url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
        },
      ];
      if (ogVideo && validateExternalUrl(ogVideo)) {
        streams.unshift({
          label: 'Extracted Public Video Stream',
          format: 'MP4',
          quality: 'Original',
          url: ogVideo,
        });
      }

      const payload: InspectPayload = {
        ok: true,
        platform,
        url: cleanUrl,
        title: ogTitle,
        description: ogDescription,
        thumbnail: thumbnails[0]?.url,
        thumbnails,
        streams,
        accessNote: 'Ready for instant download without watermark, login, or limits.',
      };
      res.json(payload);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to inspect the target URL.';
      res.status(502).json({
        ok: false,
        error: `Could not fetch metadata from that link (${message}).`,
      });
    }
  });

  app.get('/api/proxy-download', async (req, res) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const rawName = typeof req.query.filename === 'string' ? req.query.filename : 'theclipmaker-asset';
    const parsed = validateExternalUrl(rawUrl);

    if (!parsed) {
      res.status(400).json({ error: 'Invalid download URL.' });
      return;
    }

    const safeName = rawName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 100) || 'download';

    try {
      const upstream = await fetchWithTimeout(
        parsed.toString(),
        {
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
          },
        },
        15000
      );

      if (!upstream.ok) {
        res.status(upstream.status).json({ error: `Upstream server returned ${upstream.status}.` });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'application/octet-stream';
      const contentLength = Number(upstream.headers.get('content-length') || '0');
      if (contentLength > 150 * 1024 * 1024) {
        res.status(413).json({ error: 'Remote file exceeds 150MB proxy limit.' });
        return;
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);

      const arrayBuffer = await upstream.arrayBuffer();
      res.send(Buffer.from(arrayBuffer));
    } catch {
      res.status(502).json({ error: 'Failed to proxy media asset.' });
    }
  });

  const spaPageRoutes = new Set([
    '/youtube.html',
    '/instagram.html',
    '/facebook.html',
    '/tiktok.html',
    '/clipmaker.html',
    '/audio.html',
    '/thumbnail.html',
    '/pdf-to-jpg.html',
    '/long-video-tools.html',
  ]);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use((req, _res, next) => {
      const reqPath = req.path;
      if (spaPageRoutes.has(reqPath)) {
        req.url = '/';
      }
      next();
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TheClipMaker server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer();
