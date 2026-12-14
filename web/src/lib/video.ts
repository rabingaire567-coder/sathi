/**
 * One video at a time.
 *
 * The feed, reels, stories and the create preview can all mount <video>
 * elements. Browsers happily play every element that starts, so a user who
 * unmutes one clip hears two soundtracks after scrolling. This coordinator
 * listens for every `play` event and pauses anything else that is playing.
 */

let installed = false;

function pauseOthers(current: HTMLVideoElement) {
  document.querySelectorAll<HTMLVideoElement>('video').forEach((video) => {
    if (video === current) return;
    if (!video.paused) {
      try {
        video.pause();
      } catch {
        // Ignore elements the browser has already detached.
      }
    }
  });
}

export function installVideoCoordinator() {
  if (installed || typeof document === 'undefined') return;
  installed = true;

  document.addEventListener(
    'play',
    (event) => {
      const target = event.target;
      if (target instanceof HTMLVideoElement) pauseOthers(target);
    },
    true,
  );

  // A backgrounded WebView should not keep playing audio.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') pauseAllVideos();
  });
}

export function playVideo(video: HTMLVideoElement | null | undefined) {
  if (!video) return;
  pauseOthers(video);
  const result = video.play();
  if (result && typeof result.catch === 'function') result.catch(() => undefined);
}

export function pauseAllVideos(except?: HTMLVideoElement | null) {
  if (typeof document === 'undefined') return;
  document.querySelectorAll<HTMLVideoElement>('video').forEach((video) => {
    if (video === except) return;
    if (!video.paused) video.pause();
  });
}
