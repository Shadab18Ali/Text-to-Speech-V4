# VoiceCraft v3

Premium static text-to-speech studio for GitHub Pages.

## What's new

- 3D glassmorphism interface with aurora glow, hover tilt, and premium cards
- Chunked speech playback for long text
- Pause, resume, and stop controls
- Voice search and language filtering
- Speed, pitch, and volume controls
- Character count, word count, and duration estimate
- Saved presets with localStorage
- Favorite voices
- Recent text history
- Dark/light theme toggle
- PWA support with manifest, service worker, and PNG install icons
- Safer external short-preview messaging
- Browser speech support fallback
- Stable voice persistence by name and language

## Files

```text
voicecraft-v3/
├── index.html
├── manifest.json
├── service-worker.js
├── assets/icon.svg
├── assets/icon-192.png
├── assets/icon-512.png
├── css/base.css
├── css/effects.css
├── css/components.css
├── css/responsive.css
├── js/storage.js
├── js/speech.js
└── js/app.js
```

## Deploy

Upload all files/folders to your GitHub Pages repository root and enable Pages from Settings > Pages.

## Note about audio download

Browser `speechSynthesis` audio cannot be reliably recorded directly in every browser. VoiceCraft v3 provides a short-text external preview link, but it is not a real download feature. A production-grade export feature should use a proper TTS provider.
