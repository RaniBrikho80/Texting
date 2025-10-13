export interface VoiceAsset {
  voiceId: string;
  videoUrl: string;
  audioSampleUrl: string;
  thumbnailUrl?: string;
}

export const VOICE_ASSETS: Record<string, VoiceAsset> = {
  // Kyle - Use actual database voice_id
  'Conversationalist-English': {
    voiceId: 'Conversationalist-English',
    videoUrl:
      'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/AI_Paralegal_Agent.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvQUlfUGFyYWxlZ2FsX0FnZW50Lm1wNCIsImlhdCI6MTc2MDM3NzM0MiwiZXhwIjozMzY4NzEzMzQyfQ.pWwY0J6qQXWj1s2Zam-Ml690RLqtFzbv7mFvh1uHqmo',
    audioSampleUrl: '/assets/voices/kyle-sample.mp3',
    thumbnailUrl: '/assets/voices/kyle-thumb.jpg',
  },
  
  // Sophia - Use actual database voice_id
  'e5562b04-3d9b-401d-95de-27817ef40083': {
    voiceId: 'e5562b04-3d9b-401d-95de-27817ef40083',
    videoUrl:
      'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/AI_Customer_Service_Agent_Sophia.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvQUlfQ3VzdG9tZXJfU2VydmljZV9BZ2VudF9Tb3BoaWEubXA0IiwiaWF0IjoxNzYwMzc3NTQ3LCJleHAiOjMzNjg3MTM1NDd9.sc7Z9PRHQKwo1JFIlsIB_dv_1Qhfn50XgH3q-0Fx7gg',
    audioSampleUrl: '/assets/voices/sophia-sample.mp3',
    thumbnailUrl: '/assets/voices/sophia-thumb.jpg',
  },
  
  // Ashley - Use actual database voice_id
  '54ebeae1-88df-4d66-af13-6c41283b4332': {
    voiceId: '54ebeae1-88df-4d66-af13-6c41283b4332',
    videoUrl:
      'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/AI_Customer_Service_Agent.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvQUlfQ3VzdG9tZXJfU2VydmljZV9BZ2VudC5tcDQiLCJpYXQiOjE3NjAzNzc1MDIsImV4cCI6MzM2ODcxMzUwMn0.HF1B6NKf879546y01SKbIQ6JKO7xrW9-4RsGQJ5yXM4',
    audioSampleUrl: '/assets/voices/ashley-sample.mp3',
    thumbnailUrl: '/assets/voices/ashley-thumb.jpg',
  },
  
  // Deborah - Use actual database voice_id
  'ac329809-3b43-4ab7-a16a-b40448212e1c': {
    voiceId: 'ac329809-3b43-4ab7-a16a-b40448212e1c',
    videoUrl:
      'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/AI_Mortgage_LO_Agent.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvQUlfTW9ydGdhZ2VfTE9fQWdlbnQubXA0IiwiaWF0IjoxNzYwMzc3NDc3LCJleHAiOjMzNjg3MTM0Nzd9.UqFHUZ-M_smiotRHjU6yr7taO9AQ2au20MO2iIyaZz0',
    audioSampleUrl: '/assets/voices/deborah-sample.mp3',
    thumbnailUrl: '/assets/voices/deborah-thumb.jpg',
  },

  // Backwards compatibility - name aliases
  kyle: {
    voiceId: 'Conversationalist-English',
    videoUrl:
      'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/AI_Paralegal_Agent.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvQUlfUGFyYWxlZ2FsX0FnZW50Lm1wNCIsImlhdCI6MTc2MDM3NzM0MiwiZXhwIjozMzY4NzEzMzQyfQ.pWwY0J6qQXWj1s2Zam-Ml690RLqtFzbv7mFvh1uHqmo',
    audioSampleUrl: '/assets/voices/kyle-sample.mp3',
    thumbnailUrl: '/assets/voices/kyle-thumb.jpg',
  },
  sophia: {
    voiceId: 'e5562b04-3d9b-401d-95de-27817ef40083',
    videoUrl:
      'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/AI_Customer_Service_Agent_Sophia.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvQUlfQ3VzdG9tZXJfU2VydmljZV9BZ2VudF9Tb3BoaWEubXA0IiwiaWF0IjoxNzYwMzc3NTQ3LCJleHAiOjMzNjg3MTM1NDd9.sc7Z9PRHQKwo1JFIlsIB_dv_1Qhfn50XgH3q-0Fx7gg',
    audioSampleUrl: '/assets/voices/sophia-sample.mp3',
    thumbnailUrl: '/assets/voices/sophia-thumb.jpg',
  },
  ashley: {
    voiceId: '54ebeae1-88df-4d66-af13-6c41283b4332',
    videoUrl:
      'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/AI_Customer_Service_Agent.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvQUlfQ3VzdG9tZXJfU2VydmljZV9BZ2VudC5tcDQiLCJpYXQiOjE3NjAzNzc1MDIsImV4cCI6MzM2ODcxMzUwMn0.HF1B6NKf879546y01SKbIQ6JKO7xrW9-4RsGQJ5yXM4',
    audioSampleUrl: '/assets/voices/ashley-sample.mp3',
    thumbnailUrl: '/assets/voices/ashley-thumb.jpg',
  },
  deborah: {
    voiceId: 'ac329809-3b43-4ab7-a16a-b40448212e1c',
    videoUrl:
      'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/sign/videos/AI_Mortgage_LO_Agent.mp4?token=eyJraWQiOiJzdG9yYWdlLXVybC1zaWduaW5nLWtleV9kNjMwMzIzMS1lYzM1LTQxMmQtYWE4Mi00YmFhYmEyNzc3MzIiLCJhbGciOiJIUzI1NiJ9.eyJ1cmwiOiJ2aWRlb3MvQUlfTW9ydGdhZ2VfTE9fQWdlbnQubXA0IiwiaWF0IjoxNzYwMzc3NDc3LCJleHAiOjMzNjg3MTM0Nzd9.UqFHUZ-M_smiotRHjU6yr7taO9AQ2au20MO2iIyaZz0',
    audioSampleUrl: '/assets/voices/deborah-sample.mp3',
    thumbnailUrl: '/assets/voices/deborah-thumb.jpg',
  },
};

export const getVoiceAsset = (voiceId: string): VoiceAsset | undefined => {
  // Try exact match first
  if (VOICE_ASSETS[voiceId]) {
    return VOICE_ASSETS[voiceId];
  }
  
  // Try lowercase for backwards compatibility
  return VOICE_ASSETS[voiceId.toLowerCase()];
};
