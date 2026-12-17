'use strict';

const channel = new BroadcastChannel('sophie-player');
const invoke = window.__TAURI__.core.invoke;
const buttons = [...document.querySelectorAll('[data-action]')];
const title = document.querySelector('h1');
const subtitle = document.querySelector('.metadata p');
const bar = document.querySelector('progress');
const elapsed = document.querySelector('#elapsed');
const total = document.querySelector('#total');
let current = null;
let sampledAt = 0;
let feedbackUntil = 0;

function tick() {
  updatePlaybackTime(current, sampledAt, bar, elapsed, total);
}

function render(track, timestamp = Date.now()) {
  window.musicView?.(track,timestamp);
  current = track;
  sampledAt = timestamp;
  title.title = title.textContent = track?.title || (track?.error ? 'Player unavailable' : track?.playing ? 'Playing' : 'No track playing');
  if (Date.now() >= feedbackUntil) {
    subtitle.title = subtitle.textContent = track?.error || track?.artist || (track?.title ? 'Windows media' : 'Waiting for playback');
  }
  for (const button of buttons) button.disabled = !track?.[button.dataset.action];
  buttons[1].setAttribute('aria-label', track?.playing ? 'Pause' : 'Play');
  document.querySelector('#play-icon').setAttribute('d', track?.playing ? 'M8 5v14m8-14v14' : 'm8 5 11 7-11 7z');
  tick();
}

channel.onmessage = ({data}) => {
  if (data && typeof data === 'object' && 'track' in data) render(data.track, data.sampledAt);
  if (typeof data?.feedback === 'string') {
    feedbackUntil = Date.now() + 3200;
    subtitle.title = subtitle.textContent = data.feedback;
    setTimeout(() => render(current, sampledAt), 3250);
  }
};
for (const button of buttons) button.onclick = () => channel.postMessage(button.dataset.action);
render(null);
animateFrame(document.querySelector('#remote'));
channel.postMessage('ready');
setInterval(tick, 500);
document.querySelector('header').onpointerdown = event => {
  if (event.button === 0 && event.target.closest('.little-moon,header strong') && !event.target.closest('button')) invoke('move_window', {horizontal: false});
};
document.querySelector('#dismiss').onclick = () => invoke('close_player');
