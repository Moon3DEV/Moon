'use strict';

function playbackPosition(track, sampledAt, now = Date.now()) {
  const duration = Math.max(0, Number(track.duration) || 0);
  const position = Number(track.position) || 0;
  const rate = Number.isFinite(track.rate) ? track.rate : 1;
  const elapsed = track.playing ? Math.max(0, now - sampledAt) / 1000 : 0;
  return Math.min(duration, Math.max(0, position + elapsed * rate));
}

function updatePlaybackTime(track, sampledAt, bar, elapsed, total) {
  const known = Number.isFinite(track?.duration) && track.duration > 0;
  // Keep the detached controls in place while a live stream has no timeline.
  bar.parentElement.style.visibility = known ? 'visible' : 'hidden';
  bar.parentElement.hidden = false;
  if (!known) return;
  const clock = seconds => Math.floor(seconds / 60) + ':' + String(Math.floor(seconds % 60)).padStart(2, '0');
  const position = playbackPosition(track, sampledAt);
  bar.max = track.duration;
  bar.value = position;
  elapsed.textContent = clock(position);
  total.textContent = clock(track.duration);
}
