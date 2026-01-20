import { VOICE_ASSETS } from '../config/voiceAssets';

const preloadedVideos = new Set<string>();
const failedVideos = new Set<string>();
const videoElements: HTMLVideoElement[] = [];
let isPreloading = false;

const MAX_CONCURRENT_LOADS = 2;
const IDLE_DELAY_MS = 2000;

function loadVideo(url: string): Promise<void> {
  return new Promise((resolve) => {
    if (preloadedVideos.has(url) || failedVideos.has(url)) {
      resolve();
      return;
    }

    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.style.display = 'none';

    video.onloadedmetadata = () => {
      preloadedVideos.add(url);
      resolve();
    };

    video.onerror = () => {
      failedVideos.add(url);
      resolve();
    };

    video.src = url;
    video.load();
    videoElements.push(video);
  });
}

async function loadVideosWithConcurrency(urls: string[], concurrency: number): Promise<void> {
  const queue = [...urls];
  const workers: Promise<void>[] = [];

  for (let i = 0; i < concurrency; i++) {
    workers.push((async () => {
      while (queue.length > 0) {
        const url = queue.shift();
        if (url) {
          await loadVideo(url);
        }
      }
    })());
  }

  await Promise.all(workers);
}

export function preloadVoiceVideos(): void {
  if (isPreloading) {
    return;
  }

  const allUrls = Object.values(VOICE_ASSETS).map(a => a.videoUrl);
  const urlsToLoad = allUrls.filter(url => !preloadedVideos.has(url) && !failedVideos.has(url));

  if (urlsToLoad.length === 0) {
    return;
  }

  isPreloading = true;

  const startPreload = () => {
    loadVideosWithConcurrency(urlsToLoad, MAX_CONCURRENT_LOADS).finally(() => {
      isPreloading = false;
    });
  };

  if ('requestIdleCallback' in window) {
    (window as any).requestIdleCallback(startPreload, { timeout: 5000 });
  } else {
    setTimeout(startPreload, IDLE_DELAY_MS);
  }
}

export function isVideoPreloaded(videoUrl: string): boolean {
  return preloadedVideos.has(videoUrl);
}

export function getPreloadedCount(): number {
  return preloadedVideos.size;
}
