export interface VoiceAsset {
  voiceId: string;
  videoUrl: string;
  audioSampleUrl: string;
  thumbnailUrl?: string;
}

export const VOICE_ASSETS: Record<string, VoiceAsset> = {
  kyle: {
    voiceId: "kyle",
    videoUrl:
      "https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/videos/AI_Paralegal_Agent.mp4",
    audioSampleUrl: "/assets/voices/kyle-sample.mp3",
    thumbnailUrl: "/assets/voices/kyle-thumb.jpg",
  },
  sophia: {
    voiceId: "sophia",
    videoUrl:
      "https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/videos/AI_Customer_Service_Agent_Sophia.mp4",
    audioSampleUrl: "/assets/voices/sophia-sample.mp3",
    thumbnailUrl: "/assets/voices/sophia-thumb.jpg",
  },
  ashley: {
    voiceId: "ashley",
    videoUrl:
      "https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/videos/AI_Customer_Service_Agent.mp4",
    audioSampleUrl: "/assets/voices/ashley-sample.mp3",
    thumbnailUrl: "/assets/voices/ashley-thumb.jpg",
  },
  deborah: {
    voiceId: "deborah",
    videoUrl:
      "https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/videos/AI_Mortgage_LO_Agent.mp4",
    audioSampleUrl: "/assets/voices/deborah-sample.mp3",
    thumbnailUrl: "/assets/voices/deborah-thumb.jpg",
  },
  brittney: {
    voiceId: "brittney",
    videoUrl: "",
    audioSampleUrl: "/assets/voices/brittney-sample.mp3",
    thumbnailUrl: "",
  },
  josh: {
    voiceId: "josh",
    videoUrl: "",
    audioSampleUrl: "/assets/voices/josh-sample.mp3",
    thumbnailUrl: "",
  },
  lauren: {
    voiceId: "lauren",
    videoUrl: "",
    audioSampleUrl: "/assets/voices/lauren-sample.mp3",
    thumbnailUrl: "",
  },
  michael: {
    voiceId: "michael",
    videoUrl: "",
    audioSampleUrl: "/assets/voices/michael-sample.mp3",
    thumbnailUrl: "",
  },
};

export const getVoiceAsset = (voiceId: string): VoiceAsset | undefined => {
  return VOICE_ASSETS[voiceId.toLowerCase()];
};
