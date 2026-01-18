import { VOICE_ASSETS } from '../config/voiceAssets';

const preloadedVideos = new Set<string>();
let isPreloading = false;

export function preloadVoiceVideos(): void {
  if (isPreloading || preloadedVideos.size === Object.keys(VOICE_ASSETS).length) {
    return;
  }

  isPreloading = true;

  Object.values(VOICE_ASSETS).forEach((asset) => {
    if (preloadedVideos.has(asset.videoUrl)) {
      return;
    }

    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;

    video.onloadeddata = () => {
      preloadedVideos.add(asset.videoUrl);
    };

    video.onerror = () => {
      console.warn(`Failed to preload video: ${asset.voiceId}`);
    };

    video.src = asset.videoUrl;
    video.load();
  });

  isPreloading = false;
}

export function isVideoPreloaded(videoUrl: string): boolean {
  return preloadedVideos.has(videoUrl);
}

export function getPreloadedCount(): number {
  return preloadedVideos.size;
}
