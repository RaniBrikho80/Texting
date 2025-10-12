# Voice Assets Directory

This directory contains video and audio assets for the premium voice selection library.

## How to Add Your Voice Assets

Simply drop your files into this directory following the naming convention below:

### Required Files for Each Voice:

**Kyle (Male Voice)**:
- `kyle-preview.mp4` - Video preview (10-15 seconds, portrait or square, MP4 format)
- `kyle-sample.mp3` - Audio sample (5-10 seconds intro message)
- `kyle-thumb.jpg` - Thumbnail image (optional, used during video loading)

**Sophia (Female Voice)**:
- `sophia-preview.mp4`
- `sophia-sample.mp3`
- `sophia-thumb.jpg`

**Ashley (Female Voice)**:
- `ashley-preview.mp4`
- `ashley-sample.mp3`
- `ashley-thumb.jpg`

**Deborah (Female Voice)**:
- `deborah-preview.mp4`
- `deborah-sample.mp3`
- `deborah-thumb.jpg`

## Recommended Specifications

### Video Files (.mp4)
- **Format**: MP4 with H.264 codec
- **Duration**: 10-15 seconds
- **Resolution**: 1080×1350 (portrait) or 1080×1080 (square)
- **Bitrate**: 5-8 Mbps
- **Loop-friendly**: Smooth transition from end to start
- **File size**: < 5MB each

### Audio Files (.mp3)
- **Format**: MP3
- **Duration**: 5-10 seconds
- **Bitrate**: 128-192 kbps
- **Content**: Short introduction (e.g., "Hi, I'm Kyle. I'm here to help your customers with professional service.")
- **File size**: < 500KB each

### Thumbnail Images (.jpg) - Optional
- **Format**: JPG or WebP
- **Resolution**: 400×500px
- **File size**: < 100KB each
- **Purpose**: Shown while video is loading

## Using External URLs

If you prefer to host your assets elsewhere (Supabase Storage, CDN, etc.), simply update the URLs in:

```
front-end/src/config/voiceAssets.ts
```

Change the URLs from local paths to your hosted URLs:

```typescript
kyle: {
  voiceId: 'kyle',
  videoUrl: 'https://your-cdn.com/kyle-preview.mp4',
  audioSampleUrl: 'https://your-cdn.com/kyle-sample.mp3',
  thumbnailUrl: 'https://your-cdn.com/kyle-thumb.jpg',
}
```

## Current Status

Currently using placeholder fallbacks (gradients) until you add your video and audio files.
The component will automatically detect and use your files once they're added to this directory.
