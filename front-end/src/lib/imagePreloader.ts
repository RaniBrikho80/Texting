const PRELOAD_IMAGES = [
  'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/ai_robot_construction_hologram.png',
  'https://tlknuakuqrqktrjrfogv.supabase.co/storage/v1/object/public/images/ai_agent_library_hologram.png',
];

let preloadStarted = false;

export function preloadCriticalImages(): void {
  if (preloadStarted) return;
  preloadStarted = true;

  PRELOAD_IMAGES.forEach((src) => {
    const img = new Image();
    img.src = src;
  });
}

export function preloadImage(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = reject;
    img.src = src;
  });
}
