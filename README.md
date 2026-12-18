# TikTok Watermark Remover

Minimal, open-source web app to download watermark-free TikTok HD videos, photo slideshows, and MP3 audio directly from a link. Built for speed and hosted statically on GitHub Pages.

**Live site:** https://devyatsu.github.io/TikTokRemover/

- Paste any public TikTok video or photo slideshow link (`tiktok.com`, `vm.tiktok.com`, `vt.tiktok.com`) — processes automatically on paste.
- Download watermark-free HD/SD MP4 videos, full-resolution slideshow images (individually or all at once), and original MP3 audio.
- Persists the last link and result in `localStorage` across page reloads.
- Lightweight static bundle (~6.8 kB gzipped total, zero render-blocking CSS, no backend required).

## How It Works

The app resolves TikTok share URLs client-side via a CORS-enabled API (`tikwm.com`) to retrieve the original watermark-free video stream, slideshow images, and audio track without re-encoding.
