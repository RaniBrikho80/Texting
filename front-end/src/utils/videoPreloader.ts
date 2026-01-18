import { VOICE_ASSETS } from '../config/voiceAssets';

const preloadedVideos = new Set<string>();
const failedVideos = new Set<string>();
const videoElements: HTMLVideoElement[] = [];
let preloadPromise: Promise<void> | null = null;

export function preloadVoiceVideos(): Promise<void> {
  if (preloadPromise) {
    return preloadPromise;
  }

  const allUrls = Object.values(VOICE_ASSETS).map(a => a.videoUrl);
  const urlsToLoad = allUrls.filter(url => !preloadedVideos.has(url) && !failedVideos.has(url));

  if (urlsToLoad.length === 0) {
    return Promise.resolve();
  }

  preloadPromise = new Promise<void>((resolve) => {
    let pending = urlsToLoad.length;

    const onComplete = () => {
      pending--;
      if (pending === 0) {
        preloadPromise = null;
        resolve();
      }
    };

    urlsToLoad.forEach((url) => {
      const video = document.createElement('video');
      video.preload = 'auto';
      video.muted = true;
      video.playsInline = true;
      video.style.display = 'none';

      video.onloadeddata = () => {
        preloadedVideos.add(url);
        onComplete();
      };

      video.onerror = () => {
        failedVideos.add(url);
        onComplete();
      };

      video.src = url;
      video.load();
      videoElements.push(video);
    });
  });

  return preloadPromise;
}

export function isVideoPreloaded(videoUrl: string): boolean {
  return preloadedVideos.has(videoUrl);
}

export function getPreloadedCount(): number {
  return preloadedVideos.size;
}
