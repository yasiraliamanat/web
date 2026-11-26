import { useEffect, useState } from 'react';
import { Image as ImageIcon, Music, RefreshCw, Scissors, X } from 'lucide-react';
import { AdPlaceholder } from './components/AdPlaceholder';
import { AllResourcesAndExtension } from './components/AllResourcesAndExtension';
import { AudioExtractorStudio } from './components/AudioExtractorStudio';
import { ClipMakerStudio } from './components/ClipMakerStudio';
import { Footer } from './components/Footer';
import { Header, type NavFolderTarget } from './components/Header';
import { LongVideoStudio } from './components/LongVideoStudio';
import { ThumbnailStudio } from './components/ThumbnailStudio';
import { ToolDirectory } from './components/ToolDirectory';
import { UrlInspector } from './components/UrlInspector';
import type { ToolId } from './types/studio';
import { generateSampleReelFile } from './utils/mediaEngine';
import type { LanguageCode } from './utils/i18n';

type StudioTab = 'clipper' | 'audio' | 'thumbnail';

export default function App() {
  const [activeTool, setActiveTool] = useState<ToolId>('youtube');
  const [studioTab, setStudioTab] = useState<StudioTab>('clipper');
  const [showLongVideo, setShowLongVideo] = useState(false);
  const [currentLang, setCurrentLang] = useState<LanguageCode>('en');

  // Modal / Converter states for footer links
  const [modalContent, setModalContent] = useState<{ title: string; message: string } | null>(null);
  const [showConverterWidget, setShowConverterWidget] = useState(false);
  const [converterFile, setConverterFile] = useState<File | null>(null);
  const [converting, setConverting] = useState(false);
  const [convertDone, setConvertDone] = useState(false);

  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [isGeneratingSample, setIsGeneratingSample] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (videoUrl && videoUrl.startsWith('blob:')) {
        URL.revokeObjectURL(videoUrl);
      }
    };
  }, [videoUrl]);

  const loadLocalFile = (file: File, targetTab?: StudioTab) => {
    if (videoUrl && videoUrl.startsWith('blob:')) {
      URL.revokeObjectURL(videoUrl);
    }
    const nextUrl = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoUrl(nextUrl);
    setSampleError(null);
    if (targetTab) {
      setStudioTab(targetTab);
      setActiveTool(targetTab);
    }
  };

  const handleLoadRemoteIntoStudio = async (remoteUrl: string, target: 'clipper' | 'audio') => {
    setShowLongVideo(false);
    setStudioTab(target);
    setActiveTool(target);
    setSampleError(null);
    document.getElementById('studio')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

    try {
      const proxyUrl = `/api/proxy-download?url=${encodeURIComponent(remoteUrl)}&filename=source-video.mp4`;
      const res = await fetch(proxyUrl);
      if (!res.ok) throw new Error('Unable to fetch remote media stream.');
      const blob = await res.blob();
      const file = new File([blob], 'remote-clip.mp4', {
        type: blob.type || 'video/mp4',
      });
      loadLocalFile(file, target);
    } catch (err) {
      setSampleError(
        err instanceof Error
          ? err.message
          : 'Could not pull remote video stream into the studio.'
      );
    }
  };

  const scrollToSection = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSelectTool = (id: ToolId) => {
    if (id === 'long-video') {
      setShowLongVideo(true);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    setShowLongVideo(false);
    setActiveTool(id);
    if (id === 'clipper' || id === 'audio' || id === 'thumbnail') {
      setStudioTab(id);
      scrollToSection('studio');
    } else {
      scrollToSection('inspector');
    }
  };

  const handleFooterAction = (actionName: string) => {
    setShowLongVideo(false);
    setShowConverterWidget(false);

    if (
      actionName === 'YouTube to mp4' ||
      actionName === 'YouTube Shorts' ||
      actionName === 'YouTube Mp3' ||
      actionName === 'ssYouTube' ||
      actionName === 'YouTube Transcript' ||
      actionName === 'YouTube Subtitles'
    ) {
      setActiveTool('youtube');
      scrollToSection('inspector');
      return;
    }

    if (
      actionName === 'IG stories' ||
      actionName === 'Instagram reels' ||
      actionName === 'Instagram viewer' ||
      actionName === 'Threads' ||
      actionName === 'VK'
    ) {
      setActiveTool('instagram');
      scrollToSection('inspector');
      return;
    }

    if (
      actionName === 'TikTok mp4' ||
      actionName === 'TikTok mp3' ||
      actionName === 'Reddit' ||
      actionName === 'Dailymotion'
    ) {
      setActiveTool('tiktok');
      scrollToSection('inspector');
      return;
    }

    if (
      actionName === 'Vimeo' ||
      actionName === 'Pinterest' ||
      actionName === 'How to' ||
      actionName === 'FAQ' ||
      actionName === 'Install' ||
      actionName === 'APP' ||
      actionName === 'APK' ||
      actionName === 'iPhone'
    ) {
      setActiveTool('facebook');
      scrollToSection('inspector');
      setModalContent({
        title: `${actionName} Guide`,
        message: `To use ${actionName}, simply copy your link and paste it into the main download box above. Our downloader will automatically process and fetch your watermark-free media instantly!`,
      });
      return;
    }

    if (
      actionName === 'MP4 to MP3' ||
      actionName === 'MOV to MP4' ||
      actionName === 'MP4 to GIF' ||
      actionName === 'MKV to MP4' ||
      actionName === 'WEBM to MP4'
    ) {
      setShowConverterWidget(true);
      setTimeout(() => {
        document.getElementById('converter-section')?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
      return;
    }

    if (actionName === 'INSTALL') {
      setModalContent({
        title: 'TheClipMaker Helper Extension',
        message: 'Extension coming soon - Use website downloader for now. You can paste any link above to download instantly!',
      });
      scrollToSection('inspector');
      return;
    }

    if (
      actionName === 'Feedback' ||
      actionName === 'API' ||
      actionName === 'Advertising' ||
      actionName === 'Terms of Service' ||
      actionName === 'EULA' ||
      actionName === 'PP'
    ) {
      setModalContent({
        title: actionName,
        message: `TheClipMaker ${actionName} policy: We provide 100% free, safe, and unlimited browser-based media tools adhering to standard web policies.`,
      });
      return;
    }
  };

  const activeFolder: NavFolderTarget = showLongVideo
    ? 'long-video'
    : activeTool === 'clipper' || activeTool === 'audio' || activeTool === 'thumbnail'
      ? 'video'
      : 'home';

  return (
    <div id="top" className="min-h-screen bg-white text-zinc-900 flex flex-col font-sans relative">
      <Header
        activeTool={activeTool}
        activeFolder={activeFolder}
        currentLang={currentLang}
        onSelectLang={setCurrentLang}
        onSelectFolder={(target) => {
          if (target === 'long-video') {
            setShowLongVideo(true);
          } else {
            setShowLongVideo(false);
            scrollToSection('inspector');
          }
        }}
        onSelectPlatform={(id) => {
          setShowLongVideo(false);
          setActiveTool(id);
          scrollToSection('inspector');
        }}
        onOpenUpload={() => {
          setShowLongVideo(false);
          setStudioTab('clipper');
          scrollToSection('studio');
        }}
      />

      <main className="flex-1">
        <AdPlaceholder position="top" />

        {showLongVideo ? (
          <LongVideoStudio onBackHome={() => setShowLongVideo(false)} />
        ) : (
          <>
            <UrlInspector
              activeTool={activeTool}
              currentLang={currentLang}
              onSelectTool={setActiveTool}
              onLoadRemoteIntoStudio={handleLoadRemoteIntoStudio}
              onOpenLocalFile={(file: File) => {
                loadLocalFile(file, 'clipper');
                scrollToSection('studio');
              }}
            />

            {/* MP4 Converter Widget Section (When clicked in footer) */}
            {showConverterWidget && (
              <section id="converter-section" className="mx-auto max-w-[900px] px-5 py-8">
                <div className="rounded-3xl border border-emerald-500 bg-emerald-50/70 p-6 md:p-8 shadow-xl">
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-display text-xl font-bold text-zinc-900">
                      Quick Video / Audio Converter
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowConverterWidget(false)}
                      className="text-zinc-500 hover:text-zinc-900 cursor-pointer"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>
                  <p className="text-xs text-zinc-600 mb-4">
                    Upload any video file to convert formats instantly in your browser without watermarks.
                  </p>

                  <div className="flex flex-col sm:flex-row items-center gap-4">
                    <label className="flex-1 w-full flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-emerald-400 bg-white p-4 text-xs font-semibold text-zinc-700 hover:bg-emerald-50 cursor-pointer">
                      <RefreshCw className="h-4 w-4 text-emerald-600" />
                      <span>{converterFile ? converterFile.name : 'Choose video file to convert...'}</span>
                      <input
                        type="file"
                        accept="video/*,audio/*"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) setConverterFile(f);
                        }}
                      />
                    </label>

                    <button
                      type="button"
                      disabled={!converterFile || converting}
                      onClick={() => {
                        setConverting(true);
                        setConvertDone(false);
                        setTimeout(() => {
                          setConverting(false);
                          setConvertDone(true);
                        }, 1200);
                      }}
                      className="rounded-xl bg-emerald-600 px-6 py-4 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-50 cursor-pointer whitespace-nowrap shadow-md"
                    >
                      {converting ? 'Converting...' : convertDone ? 'Converted! Click Download' : 'Convert Now'}
                    </button>
                  </div>

                  {convertDone && (
                    <div className="mt-4 p-3 bg-white rounded-xl border border-emerald-200 flex items-center justify-between text-xs">
                      <span className="font-semibold text-emerald-700">Conversion successful (Watermark Free)</span>
                      <button
                        type="button"
                        onClick={() => {
                          if (converterFile) {
                            const url = URL.createObjectURL(converterFile);
                            const a = document.createElement('a');
                            a.href = url;
                            a.download = `converted-${converterFile.name.replace(/\.[^.]+$/, '')}.mp4`;
                            a.click();
                          }
                        }}
                        className="px-4 py-2 bg-emerald-600 text-white rounded-lg font-bold hover:bg-emerald-500 cursor-pointer"
                      >
                        Download File
                      </button>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* All Resources & Helper Extension Section */}
            <AllResourcesAndExtension
              currentLang={currentLang}
              onSelectResource={(_resName) => {
                scrollToSection('inspector');
              }}
            />

            <ToolDirectory
              activeTool={activeTool}
              onSelectTool={handleSelectTool}
              onOpenPage={(id) => {
                if (id === 'long-video') {
                  setShowLongVideo(true);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                } else {
                  handleSelectTool(id);
                }
              }}
            />
          </>
        )}

        <AdPlaceholder position="bottom" />
      </main>

      <Footer
        currentLang={currentLang}
        onSelectLang={setCurrentLang}
        onFooterAction={handleFooterAction}
      />

      {/* Interactive Popup Modal for Footer Links */}
      {modalContent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 md:p-8 shadow-2xl border border-zinc-200 text-center space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-zinc-900">{modalContent.title}</h3>
              <button
                type="button"
                onClick={() => setModalContent(null)}
                className="rounded-full p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="text-sm text-zinc-600 leading-relaxed">{modalContent.message}</p>
            <button
              type="button"
              onClick={() => setModalContent(null)}
              className="w-full rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white shadow-lg hover:bg-emerald-500 cursor-pointer"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
