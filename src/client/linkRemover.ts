import {
  DEFAULT_API_ENDPOINT,
  downloadRemoteFile,
  extractTikTokUrl,
  resolveTikTokUrl,
  type TikTokMediaResult,
} from '../engine/tiktokApi';

const STORAGE_LAST_URL_KEY = 'cleantok_last_url';
const STORAGE_LAST_RESULT_KEY = 'cleantok_last_result';

function formatBytes(bytes: number | null): string {
  if (!bytes || bytes <= 0) return '';
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.round(bytes / 1024)} KB`;
}

function sanitizeFilename(input: string): string {
  return (
    input
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'tiktok'
  );
}

export function initLinkRemover(): void {
  const form = document.getElementById('link-form') as HTMLFormElement;
  const urlInput = document.getElementById('tiktok-url-input') as HTMLInputElement;
  const spinner = document.getElementById('loading-spinner')!;
  const errorBox = document.getElementById('link-error')!;
  const statusBox = document.getElementById('link-status')!;
  const resultContainer = document.getElementById('link-result')!;

  let activeController: AbortController | null = null;
  let lastProcessedUrl = '';

  function showError(msg: string): void {
    errorBox.textContent = msg;
    errorBox.classList.remove('hidden');
  }

  function clearError(): void {
    errorBox.textContent = '';
    errorBox.classList.add('hidden');
  }

  function setStatus(msg: string): void {
    statusBox.textContent = msg;
    statusBox.classList.toggle('hidden', !msg);
  }

  function setLoading(loading: boolean): void {
    spinner.classList.toggle('hidden', !loading);
    form.classList.toggle('is-loading', loading);
  }

  async function handleDownload(url: string, filename: string, btn: HTMLButtonElement): Promise<void> {
    const orig = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Downloading...';
    try {
      const method = await downloadRemoteFile(url, filename);
      if (method === 'fallback') {
        setStatus('Opened direct media link in a new tab.');
      } else {
        setStatus(`Downloaded ${filename}.`);
      }
    } finally {
      btn.disabled = false;
      btn.textContent = orig;
    }
  }

  function renderResult(media: TikTokMediaResult): void {
    resultContainer.innerHTML = '';
    resultContainer.classList.remove('hidden');

    const baseName = `${sanitizeFilename(media.author.uniqueId)}_${media.id}`;

    const card = document.createElement('div');
    card.className = 'result-card';

    // Header: author + title + media badge
    const header = document.createElement('div');
    header.className = 'result-header';

    if (media.author.avatar) {
      const avatar = document.createElement('img');
      avatar.src = media.author.avatar;
      avatar.alt = media.author.nickname;
      avatar.width = 46;
      avatar.height = 46;
      avatar.decoding = 'async';
      avatar.className = 'result-avatar';
      avatar.referrerPolicy = 'no-referrer';
      header.appendChild(avatar);
    }

    const meta = document.createElement('div');
    meta.className = 'result-meta';

    const authorLine = document.createElement('div');
    authorLine.className = 'result-author';
    authorLine.textContent = `${media.author.nickname} (@${media.author.uniqueId})`;

    const titleLine = document.createElement('div');
    titleLine.className = 'result-title';
    titleLine.textContent = media.title;

    const badge = document.createElement('span');
    badge.className = 'pill';
    badge.textContent =
      media.kind === 'images'
        ? `${media.images.length} Photos`
        : `Video${media.duration ? ` · ${media.duration}s` : ''}`;

    meta.append(authorLine, titleLine);
    header.append(meta, badge);
    card.appendChild(header);

    if (media.kind === 'video') {
      const body = document.createElement('div');
      body.className = 'result-video-layout';

      const videoUrl = media.hdUrl || media.sdUrl!;
      const videoEl = document.createElement('video');
      videoEl.src = videoUrl;
      videoEl.poster = media.cover;
      videoEl.controls = true;
      videoEl.playsInline = true;
      videoEl.preload = 'metadata';
      videoEl.className = 'result-video-player';
      body.appendChild(videoEl);

      const actions = document.createElement('div');
      actions.className = 'result-actions';

      if (media.hdUrl) {
        const hdBtn = document.createElement('button');
        hdBtn.type = 'button';
        hdBtn.className = 'btn btn-primary';
        const size = formatBytes(media.hdSizeBytes);
        hdBtn.textContent = size ? `Download HD Video (${size})` : 'Download HD Video (No Watermark)';
        hdBtn.addEventListener('click', () => handleDownload(media.hdUrl!, `${baseName}_hd.mp4`, hdBtn));
        actions.appendChild(hdBtn);
      }

      if (media.sdUrl && media.sdUrl !== media.hdUrl) {
        const sdBtn = document.createElement('button');
        sdBtn.type = 'button';
        sdBtn.className = media.hdUrl ? 'btn' : 'btn btn-primary';
        const size = formatBytes(media.sdSizeBytes);
        sdBtn.textContent = size ? `Download Standard Video (${size})` : 'Download Video (No Watermark)';
        sdBtn.addEventListener('click', () => handleDownload(media.sdUrl!, `${baseName}.mp4`, sdBtn));
        actions.appendChild(sdBtn);
      }

      if (media.musicUrl) {
        const audioBtn = document.createElement('button');
        audioBtn.type = 'button';
        audioBtn.className = 'btn';
        audioBtn.textContent = 'Download Audio (MP3)';
        audioBtn.addEventListener('click', () =>
          handleDownload(media.musicUrl!, `${baseName}_audio.mp3`, audioBtn),
        );
        actions.appendChild(audioBtn);
      }

      body.appendChild(actions);
      card.appendChild(body);
    } else {
      const toolbar = document.createElement('div');
      toolbar.className = 'slideshow-toolbar';

      const dlAllBtn = document.createElement('button');
      dlAllBtn.type = 'button';
      dlAllBtn.className = 'btn btn-primary';
      dlAllBtn.textContent = `Download All ${media.images.length} Images`;
      dlAllBtn.addEventListener('click', async () => {
        dlAllBtn.disabled = true;
        try {
          for (let i = 0; i < media.images.length; i++) {
            dlAllBtn.textContent = `Downloading ${i + 1}/${media.images.length}...`;
            await downloadRemoteFile(media.images[i], `${baseName}_photo_${i + 1}.jpg`);
            await new Promise((r) => setTimeout(r, 250));
          }
          setStatus(`Downloaded all ${media.images.length} images.`);
        } finally {
          dlAllBtn.disabled = false;
          dlAllBtn.textContent = `Download All ${media.images.length} Images`;
        }
      });
      toolbar.appendChild(dlAllBtn);

      if (media.musicUrl) {
        const audioBtn = document.createElement('button');
        audioBtn.type = 'button';
        audioBtn.className = 'btn';
        audioBtn.textContent = 'Download Slideshow Audio (MP3)';
        audioBtn.addEventListener('click', () =>
          handleDownload(media.musicUrl!, `${baseName}_audio.mp3`, audioBtn),
        );
        toolbar.appendChild(audioBtn);
      }

      card.appendChild(toolbar);

      const grid = document.createElement('div');
      grid.className = 'image-grid';

      media.images.forEach((imgUrl, idx) => {
        const item = document.createElement('div');
        item.className = 'image-card';

        const img = document.createElement('img');
        img.src = imgUrl;
        img.alt = `TikTok Photo ${idx + 1}`;
        img.loading = idx < 4 ? 'eager' : 'lazy';
        img.decoding = 'async';
        img.referrerPolicy = 'no-referrer';

        const dlBtn = document.createElement('button');
        dlBtn.type = 'button';
        dlBtn.className = 'btn btn-sm';
        dlBtn.textContent = `Download #${idx + 1}`;
        dlBtn.addEventListener('click', () =>
          handleDownload(imgUrl, `${baseName}_photo_${idx + 1}.jpg`, dlBtn),
        );

        item.append(img, dlBtn);
        grid.appendChild(item);
      });

      card.appendChild(grid);
    }

    resultContainer.appendChild(card);
  }

  async function processInput(raw: string, force = false): Promise<void> {
    const trimmed = raw.trim();
    if (!trimmed) return;

    const extracted = extractTikTokUrl(trimmed);
    if (!extracted) {
      showError('Please paste a valid TikTok video or photo link.');
      return;
    }

    if (!force && extracted === lastProcessedUrl) return;

    // Cancel any in-flight request so rapid re-pastes respond immediately
    activeController?.abort();
    const controller = new AbortController();
    activeController = controller;
    lastProcessedUrl = extracted;

    clearError();
    setStatus('');
    setLoading(true);
    resultContainer.classList.add('hidden');

    try {
      const result = await resolveTikTokUrl(extracted, {
        apiEndpoint: DEFAULT_API_ENDPOINT,
        signal: controller.signal,
      });
      if (controller.signal.aborted) return;
      try {
        localStorage.setItem(STORAGE_LAST_URL_KEY, extracted);
        localStorage.setItem(
          STORAGE_LAST_RESULT_KEY,
          JSON.stringify({ url: extracted, media: result }),
        );
      } catch {
        // Ignore storage quota / private mode errors
      }
      renderResult(result);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      lastProcessedUrl = '';
      showError(err instanceof Error ? err.message : 'Failed to fetch TikTok media.');
    } finally {
      if (activeController === controller) {
        activeController = null;
        setLoading(false);
      }
    }
  }

  // Persist URL as user types/clears
  urlInput.addEventListener('input', () => {
    const val = urlInput.value.trim();
    try {
      if (!val) {
        localStorage.removeItem(STORAGE_LAST_URL_KEY);
        localStorage.removeItem(STORAGE_LAST_RESULT_KEY);
        lastProcessedUrl = '';
        clearError();
        setStatus('');
        resultContainer.classList.add('hidden');
      } else {
        localStorage.setItem(STORAGE_LAST_URL_KEY, val);
      }
    } catch {
      // Ignore storage errors
    }
  });

  // Automatically process immediately when the user pastes a link
  urlInput.addEventListener('paste', (e) => {
    const pasted = e.clipboardData?.getData('text') || '';
    if (pasted) {
      // Wait a tick so the input value reflects the pasted content cleanly
      setTimeout(() => {
        void processInput(urlInput.value || pasted, true);
      }, 0);
    }
  });

  // Also support pressing Enter after typing/editing
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void processInput(urlInput.value, true);
  });

  // Restore last URL & resolved data on reload
  try {
    const savedUrl = localStorage.getItem(STORAGE_LAST_URL_KEY);
    if (savedUrl) {
      urlInput.value = savedUrl;
      const savedResultRaw = localStorage.getItem(STORAGE_LAST_RESULT_KEY);
      let restored = false;
      if (savedResultRaw) {
        const parsed = JSON.parse(savedResultRaw) as { url?: string; media?: TikTokMediaResult };
        if (parsed.url === extractTikTokUrl(savedUrl) && parsed.media) {
          lastProcessedUrl = parsed.url;
          renderResult(parsed.media);
          restored = true;
        }
      }
      if (!restored && extractTikTokUrl(savedUrl)) {
        void processInput(savedUrl, true);
      }
    }
  } catch {
    // Ignore storage/parse errors
  }
}
