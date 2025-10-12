export interface VoiceAsset {
  voiceId: string;
  videoUrl: string;
  audioSampleUrl: string;
  thumbnailUrl?: string;
}

export const VOICE_ASSETS: Record<string, VoiceAsset> = {
  kyle: {
    voiceId: 'kyle',
    videoUrl: '/assets/voices/kyle-preview.mp4',
    audioSampleUrl: '/assets/voices/kyle-sample.mp3',
    thumbnailUrl: '/assets/voices/kyle-thumb.jpg',
  },
  sophia: {
    voiceId: 'sophia',
    videoUrl: '/assets/voices/sophia-preview.mp4',
    audioSampleUrl: '/assets/voices/sophia-sample.mp3',
    thumbnailUrl: '/assets/voices/sophia-thumb.jpg',
  },
  ashley: {
    voiceId: 'ashley',
    videoUrl: '/assets/voices/ashley-preview.mp4',
    audioSampleUrl: '/assets/voices/ashley-sample.mp3',
    thumbnailUrl: '/assets/voices/ashley-thumb.jpg',
  },
  deborah: {
    voiceId: 'deborah',
    videoUrl: '/assets/voices/deborah-preview.mp4',
    audioSampleUrl: '/assets/voices/deborah-sample.mp3',
    thumbnailUrl: '/assets/voices/deborah-thumb.jpg',
  },
};

export const getVoiceAsset = (voiceId: string): VoiceAsset | undefined => {
  return VOICE_ASSETS[voiceId.toLowerCase()];
};
