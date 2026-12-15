/**
 * Client-side video compression.
 *
 * Before uploading a video we redraw it through a scaled canvas and record the
 * result with MediaRecorder, keeping audio through WebAudio. The original file
 * is returned untouched when the browser cannot do this (older Safari, very
 * long clips) or when the result would not be smaller — so uploads never fail
 * just because compression is unavailable.
 */

export interface VideoCompressOptions {
  maxWidth?: number;
  maxHeight?: number;
  videoBitsPerSecond?: number;
  audioBitsPerSecond?: number;
  onProgress?: (percent: number) => void;
}

export interface VideoCompressResult {
  file: File;
  compressed: boolean;
  bytesBefore: number;
  bytesAfter: number;
}

/** Files under this size are left alone — re-encoding would not save much. */
const MIN_BYTES_TO_COMPRESS = 2 * 1024 * 1024;
/** Real-time capture: cap the length we are willing to re-encode on a phone. */
const MAX_REALTIME_SECONDS = 240;

function pickRecorderMime(): string | null {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return null;
  }
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4',
  ];
  return candidates.find((mime) => MediaRecorder.isTypeSupported(mime)) ?? null;
}

function even(value: number) {
  return Math.max(2, Math.round(value / 2) * 2);
}

export async function compressVideoFile(
  file: File,
  options: VideoCompressOptions = {},
): Promise<VideoCompressResult> {
  const unchanged: VideoCompressResult = {
    file,
    compressed: false,
    bytesBefore: file.size,
    bytesAfter: file.size,
  };

  if (file.size < MIN_BYTES_TO_COMPRESS) return unchanged;

  const mime = pickRecorderMime();
  if (!mime) return unchanged;
  if (typeof HTMLCanvasElement === 'undefined' || typeof HTMLCanvasElement.prototype.captureStream !== 'function') {
    return unchanged;
  }

  const objectUrl = URL.createObjectURL(file);
  let video: HTMLVideoElement | null = null;
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let audioContext: AudioContext | null = null;
  let frameHandle = 0;
  let stopped = false;

  try {
    video = await new Promise<HTMLVideoElement>((resolve, reject) => {
      const el = document.createElement('video');
      el.preload = 'auto';
      el.playsInline = true;
      el.src = objectUrl;
      el.onloadedmetadata = () => {
        if (
          !el.videoWidth ||
          !el.videoHeight ||
          !Number.isFinite(el.duration) ||
          el.duration <= 0
        ) {
          reject(new Error('Could not read this video.'));
          return;
        }
        resolve(el);
      };
      el.onerror = () => reject(new Error('Could not read this video.'));
    });

    if (video.duration > MAX_REALTIME_SECONDS) return unchanged;

    const maxWidth = options.maxWidth ?? 1280;
    const maxHeight = options.maxHeight ?? 720;
    const scale = Math.min(1, maxWidth / video.videoWidth, maxHeight / video.videoHeight);
    const targetWidth = even(video.videoWidth * scale);
    const targetHeight = even(video.videoHeight * scale);

    // Already small dimensions and a modest file: re-encoding is not worth it.
    if (scale === 1 && file.size < 8 * 1024 * 1024) return unchanged;

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const context = canvas.getContext('2d');
    if (!context) return unchanged;

    const canvasStream = canvas.captureStream(30);
    stream = new MediaStream(canvasStream.getVideoTracks());

    // Keep audio by routing the video element through WebAudio into the
    // recorder, without playing sound out of the speakers.
    try {
      const AudioContextCtor =
        window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioContextCtor) {
        audioContext = new AudioContextCtor();
        const source = audioContext.createMediaElementSource(video);
        const destination = audioContext.createMediaStreamDestination();
        source.connect(destination);
        destination.stream.getAudioTracks().forEach((track) => stream?.addTrack(track));
        if (audioContext.state === 'suspended') {
          await audioContext.resume().catch(() => undefined);
        }
      }
    } catch {
      // Video-only fallback when audio capture is unavailable.
    }

    recorder = new MediaRecorder(stream, {
      mimeType: mime,
      videoBitsPerSecond: options.videoBitsPerSecond ?? 1_800_000,
      audioBitsPerSecond: options.audioBitsPerSecond ?? 96_000,
    });

    const chunks: BlobPart[] = [];
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) chunks.push(event.data);
    };

    const finished = new Promise<void>((resolve, reject) => {
      if (!recorder) {
        reject(new Error('Recorder unavailable.'));
        return;
      }
      recorder.onstop = () => resolve();
      recorder.onerror = () => reject(new Error('Video compression failed.'));
    });

    const drawFrame = () => {
      if (!video || stopped) return;
      context.drawImage(video, 0, 0, targetWidth, targetHeight);
      frameHandle = requestAnimationFrame(drawFrame);
    };

    video.ontimeupdate = () => {
      if (!video || !video.duration) return;
      options.onProgress?.(Math.min(99, Math.round((video.currentTime / video.duration) * 100)));
    };
    video.onended = () => {
      cancelAnimationFrame(frameHandle);
      if (video) context.drawImage(video, 0, 0, targetWidth, targetHeight);
      if (recorder && recorder.state !== 'inactive') recorder.stop();
    };

    recorder.start(500);
    drawFrame();
    await video.play();
    await finished;
    options.onProgress?.(100);

    const blob = new Blob(chunks, { type: mime.split(';')[0] });
    if (!blob.size || blob.size >= file.size * 0.98) return unchanged;

    const extension = mime.includes('mp4') ? 'mp4' : 'webm';
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'video';
    const compressed = new File([blob], `${baseName}-compressed.${extension}`, {
      type: blob.type,
    });
    return {
      file: compressed,
      compressed: true,
      bytesBefore: file.size,
      bytesAfter: compressed.size,
    };
  } catch {
    return unchanged;
  } finally {
    stopped = true;
    cancelAnimationFrame(frameHandle);
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        // Ignore.
      }
    }
    stream?.getTracks().forEach((track) => track.stop());
    if (video) {
      try {
        video.pause();
      } catch {
        // Ignore.
      }
      video.removeAttribute('src');
      try {
        video.load();
      } catch {
        // Ignore.
      }
    }
    URL.revokeObjectURL(objectUrl);
    if (audioContext) {
      try {
        await audioContext.close();
      } catch {
        // Ignore.
      }
    }
  }
}
