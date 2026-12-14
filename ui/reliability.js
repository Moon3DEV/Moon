'use strict';

function formatWhyFromRows(rows, goal, taskId) {
  const all = Array.isArray(rows) ? rows : [];
  const id = taskId || all.at(-1)?.task;
  const selected = all.filter(row => !id || row.task === id).slice(-3);
  if (!selected.length) return 'I do not have a recorded desktop action for this session. I can explain only the steps saved in local task history.';
  const limit = value => String(value || '').replace(/\s+/g, ' ').trim().slice(0, 170);
  const steps = selected.map(row => {
    const action = limit(row.action) || 'an action';
    const method = limit(row.method) || 'the desktop agent';
    const result = limit(row.result) || 'the result was not recorded';
    const reason = limit(row.reason) || 'it was the next step in the requested task';
    return `${action} via ${method} because ${reason}; ${result}`;
  });
  const task = limit(goal || selected.at(-1)?.goal) || 'your request';
  return `I was working on “${task}”. The latest logged steps were: ${steps.join('; ')}.`;
}

function teachDraftFromEvents(app, name, events) {
  const sensitive = /password|passcode|secret|api\s*key|access\s*token|security\s*code|one.time\s*code|\botp\b|\b2fa\b/i;
  const safe = (events || []).filter(event => event && ['click', 'focus', 'type'].includes(event.kind) &&
    typeof event.element === 'string' && event.element.trim() && !sensitive.test(event.element)).slice(0, 60).map(event => ({
      kind: event.kind,
      element: String(event.element).slice(0, 160),
      ...(event.kind === 'type' && typeof event.text === 'string' ? { text: event.text.slice(0, 500) } : {})
    }));
  return { app: String(app || '').trim().slice(0, 48), name: String(name || 'Taught task').trim().slice(0, 80), steps: safe };
}

function teachEventLabel(event) {
  if (event.kind === 'click') return `Clicked ${event.element}`;
  if (event.kind === 'focus') return `Focused ${event.element}`;
  if (event.kind === 'type') return `Typed in ${event.element}: ${event.text || ''}`;
  if (event.kind === 'ended') return `Recording stopped · ${event.reason || 'Stopped'}`;
  return 'Recording started';
}

if (typeof window !== 'undefined') window.sophiaReliability = { formatWhyFromRows, teachDraftFromEvents };

if (typeof document !== 'undefined') {
  const $ = id => document.getElementById(id);
  const whyButton = $('agent-why');
  if (whyButton) whyButton.onclick = () => {
    const input = $('question');
    if (!input) return;
    input.value = 'why did you do that?';
    $('chat-form')?.requestSubmit();
  };

  const box = $('teach-dialog'), target = $('teach-target'), start = $('teach-start'), stop = $('teach-stop');
  const status = $('teach-status'), list = $('teach-events'), preview = $('teach-draft'), save = $('teach-save');
  let teachId = '', pollTimer = 0, offset = 0, seen = new Set(), latestEvents = [];
  $('agent-teach')?.addEventListener('click', () => {
    if (!target.value) { try { target.value = targetContext?.label || recentTarget?.()?.label || ''; } catch { target.value = ''; } }
    box.showModal();
  });
  function appendEvent(event) {
    const key = `${event.at || 0}:${event.step || 0}:${event.kind}:${event.element || ''}`;
    if (seen.has(key)) return;
    seen.add(key); latestEvents.push(event);
    const row = document.createElement('li'); row.textContent = teachEventLabel(event); list.append(row);
    while (list.children.length > 12) list.firstElementChild.remove();
  }
  function renderDraft() {
    const draft = teachDraftFromEvents(target.value, $('teach-name').value, latestEvents);
    preview.value = JSON.stringify(draft, null, 2);
    save.disabled = !draft.app || !draft.steps.length;
  }
  async function poll() {
    if (!teachId) return;
    try {
      const state = await native('teach_events', { id: teachId, offset });
      offset = state.nextOffset || offset;
      for (const event of state.events || []) appendEvent(event);
      const ended = latestEvents.findLast?.(event => event.kind === 'ended');
      if (ended) { await finishTeach(false); return; }
    } catch (error) {
      status.textContent = String(error?.message || error);
      await finishTeach(false); return;
    }
    pollTimer = setTimeout(poll, 450);
  }
  async function finishTeach(showReview = true) {
    if (!teachId) return;
    clearTimeout(pollTimer); const id = teachId; teachId = '';
    let events = latestEvents;
    try { const result = await native('teach_stop', { id }); events = result.events || events; }
    catch (error) { status.textContent = String(error?.message || error); }
    latestEvents = events;
    start.disabled = false; stop.disabled = true;
    for (const event of events) appendEvent(event);
    renderDraft();
    status.textContent = `Recording stopped · ${events.filter(event => ['click', 'focus', 'type'].includes(event.kind)).length} steps captured locally.`;
    if (!showReview && !box.open) return;
    preview.focus({ preventScroll: true });
  }
  start?.addEventListener('click', async () => {
    const app = target.value.trim();
    if (!app) { status.textContent = 'Enter the app or window to record.'; target.focus(); return; }
    try {
      if (!await consent('Manage windows') || !await consent('Screen snapshot')) { status.textContent = 'Recording cancelled.'; return; }
      const id = await native('teach_start', { target: app, confirmed: true });
      teachId = id; offset = 0; seen = new Set(); latestEvents = []; list.replaceChildren(); preview.value = ''; save.disabled = true;
      start.disabled = true; stop.disabled = false;
      status.textContent = `Recording ${app}. Switch to that app; Moon will only record while it is in front.`;
      pollTimer = setTimeout(poll, 250);
    } catch (error) { status.textContent = String(error?.message || error); }
  });
  stop?.addEventListener('click', () => void finishTeach());
  $('teach-close')?.addEventListener('click', async () => { if (teachId) await finishTeach(false); box.close(); });
  $('teach-save')?.addEventListener('click', async () => {
    try {
      const draft = JSON.parse(preview.value);
      const path = await native('teach_draft_save', { draft, approved: true });
      status.textContent = `Saved locally as an unapproved playbook draft · ${path}`;
      save.disabled = true;
    } catch (error) { status.textContent = String(error?.message || error); }
  });
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && teachId) { event.preventDefault(); event.stopImmediatePropagation(); void finishTeach(false); }
  }, true);
  window.addEventListener('sophia-stop', () => { if (teachId) void finishTeach(false); });
}
