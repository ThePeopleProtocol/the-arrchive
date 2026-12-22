const get = id => document.getElementById(id);
const {intent, localPath, destination} = window.arrchiveNavigation;
let params = new URLSearchParams(location.search);
let target = intent(params);
let screen, status, refreshing = false, navigating = false, authOptions;
let qualityDirty = false, themeDirty = false, qualitySaved = false;
let sourceState, sourceRequest, sourceTimer, sourceRun, sourceRevision = 0;
const panels = ['settings', 'source-panel', 'quality-panel', 'devices', 'tools', 'viewer'];

function notice(message = '', error = false) {
  get('message').hidden = !message;
  get('message').dataset.error = String(error);
  get('message').textContent = message;
}
function stopSources() {
  sourceRevision++;
  clearTimeout(sourceTimer);
  sourceRun?.abort();
  sourceRun = null;
}
function show(next) {
  if (screen === 'source-panel' && screen !== next) stopSources();
  const changed = screen !== next;
  screen = next;
  const content = panels.includes(next);
  get('main').className = next === 'sign-in' ? 'welcome' : 'sheet';
  document.body.classList.toggle('sheet-view', next !== 'sign-in');
  for (const id of ['sign-in', 'opening', 'recovery', ...panels]) get(id).hidden = next !== id;
  get('content').hidden = !content;
  const setup = content && !target.settings && status?.canManage && ['source-panel', 'quality-panel'].includes(next);
  const quality = next === 'quality-panel';
  document.querySelector('.setup-chrome').hidden = !setup;
  get('step-label').textContent = quality ? 'Step 2 of 2' : 'Step 1 of 2';
  get('setup-progress').value = quality ? 2 : 1;
  get('sources-next').hidden = !setup;
  get('quality-back').hidden = !setup;
  get('quality-submit').textContent = setup ? 'Open Jellyfin' : 'Save quality';
  get('settings-back').hidden = !target.settings || !status?.canManage || !content || next === 'settings';
  get('session-footer').hidden = !content || setup;
  get('viewer-back').hidden = next !== 'devices' || status?.canManage;
  if (changed) get(next).querySelector('h1')?.focus({preventScroll: true});
  if (next === 'source-panel') void refreshSources().catch(sourceError);
}

async function api(route, method = 'GET', data, signal) {
  let response;
  try {
    response = await fetch('/api/' + route, {
      method, signal,
      ...(data === undefined ? {} : {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)})
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Arrchive could not be reached. Check the connection and try again.');
  }
  if (response.status === 401 && !['login', 'status'].includes(route)) requireSignIn();
  let result;
  try {
    result = await response.json();
  } catch {
    throw new Error('Arrchive did not respond as expected. Please try again.');
  }
  if (!response.ok) throw Object.assign(new Error(result.error || 'Please try again.'), {status: response.status});
  return result;
}

function renderSignIn(mode) {
  const title = get('welcome-title');
  const description = get('welcome-description');
  title.textContent = mode === 'paused' ? 'Resume setup' : 'Welcome';
  description.textContent = mode === 'paused' ? 'Sign in when you’re ready to finish setting up Jellyfin.' :
    target.settings || target.returnTo ? 'Sign in to continue to your Arrchive settings.' :
      'Sign in to set up your media library.';
  const mos = authOptions?.mos === true;
  const email = mode === 'failed' || !mos;
  get('mos-sign-in').hidden = !mos;
  get('email-entry').hidden = email;
  get('password-sign-in').hidden = !email;
  get('sign-in-back').hidden = !mos;
  const query = new URL(localPath(target, 'resume'), location.origin).searchParams;
  query.delete('signIn');
  get('mos-sign-in').href = '/auth/mos' + (query.size ? '?' + query : '');
}
function requireSignIn(mode, message) {
  status = null;
  show('sign-in');
  renderSignIn(mode);
  if (message) notice(message, mode !== 'paused');
}
const signInOptions = api('sign-in').then(options => {
  authOptions = options;
  if (screen === 'sign-in' || !screen) renderSignIn(params.get('signIn'));
}).catch(() => {
  authOptions = {mos: false};
  if (screen === 'sign-in' || !screen) renderSignIn(params.get('signIn'));
});

function coverage(count) {
  if (count === undefined || count === null) return 'unavailable';
  if (!count) return 'no search or RSS sources enabled';
  return count + (count === 1 ? ' source enabled' : ' sources enabled') + ' for search or RSS';
}
function renderStatus(next) {
  status = next;
  const {urls} = status;
  for (const key of ['watch', 'requests', 'movies', 'series', 'sources', 'downloads']) {
    get(key)?.setAttribute('href', urls[key]);
  }
  get('requests-tool').href = urls.requests;
  get('sources-tool').href = urls.sources;
  for (const element of document.querySelectorAll('[data-watch]')) element.href = status.watchSignIn || urls.watch;
  get('watch-address').value = urls.watch;
  get('requests-address').value = urls.requests;
  get('device-username').value = status.username;
  if (!qualityDirty && get('quality-form').elements.quality) get('quality-form').elements.quality.value = status.quality;
  if (!themeDirty) get('theme-form').elements.theme.checked = status.themeEnabled !== false;
  const summary = status.sources === null ? 'Source status unavailable' :
    status.sources + (status.sources === 1 ? ' source configured' : ' sources configured');
  get('settings-sources').textContent = summary;
  get('sources-status').textContent = summary + '. Movies: ' + coverage(status.searchable?.movies) +
    '. Series: ' + coverage(status.searchable?.series) + '.';
  get('settings-quality').textContent = {saver: 'Storage saver · 720p', balanced: 'Balanced · 1080p', bluray: 'Blu-ray · 1080p'}[status.quality] || '';
  get('services-status').textContent = status.ready ? 'All services are reachable.' :
    !status.storage ? 'Media storage is unavailable. Check your selected drive in MOS.' :
      'Some services are unavailable. Check the installation in MOS.';
  const settingsTarget = {...target, settings: true, section: null, returnTo: null};
  get('settings-back').href = localPath(settingsTarget);
  get('recovery-settings').href = localPath(settingsTarget);
  for (const link of get('settings').querySelectorAll('a[href^="/?view=settings"]')) {
    const section = new URL(link.href).searchParams.get('section');
    link.href = localPath({...settingsTarget, section});
  }
}
function recover(error) {
  let title = 'Arrchive is temporarily unavailable';
  let description = error?.message || 'Check the installation in My Own Suite, then try again.';
  if (status?.canManage) {
    if (status.onboardingError) {
      title = 'Setup progress unavailable';
      description = status.onboardingError;
    } else if (!status.configured) {
      title = 'Finish account setup in My Own Suite';
      description = 'Open Arrchive in My Own Suite and check its administrator account, then check again here.';
    } else if (!status.storage) {
      title = 'Media drive unavailable';
      description = 'Check that your selected drive is connected and readable in My Own Suite.';
    } else if (!status.services?.jellyfin) {
      title = 'Jellyfin is unavailable';
      description = 'Check that Jellyfin is running in My Own Suite, then check again.';
    }
  }
  get('recovery-title').textContent = title;
  get('recovery-description').textContent = description;
  get('recovery-settings').hidden = !status?.canManage;
  show('recovery');
}
function openWatch() {
  if (navigating) return;
  navigating = true;
  show('opening');
  history.replaceState({...history.state, arrchiveWatchHandoff: true}, '');
  requestAnimationFrame(() => requestAnimationFrame(() => location.assign(status.watchSignIn || status.urls.watch)));
}
function showWatchReturn() {
  get('opening-title').textContent = 'The Arrchive';
  get('opening-description').textContent = 'Continue to your library or manage Arrchive.';
  get('watch-settings').hidden = false;
  show('opening');
}
async function enter({returningFromWatch = false} = {}) {
  if (refreshing || navigating) return;
  refreshing = true;
  try {
    const mode = params.get('signIn');
    if (['failed', 'paused', 'signed-out'].includes(mode)) {
      requireSignIn(mode, {
        failed: 'My Own Suite sign-in failed. Try again or sign in with email.',
        paused: 'Your setup progress is saved.',
        'signed-out': 'Signed out of Arrchive. Jellyfin and Seerr sessions are separate.'
      }[mode]);
      return;
    }
    const next = await api('status');
    renderStatus(next);
    switch (destination({target, status})) {
      case 'manager': location.replace(target.returnTo); break;
      case 'settings':
        show(({sources: 'source-panel', quality: 'quality-panel', devices: 'devices', tools: 'tools'})[target.section] || 'settings');
        break;
      case 'viewer':
        show('viewer');
        if (target.settings || target.returnTo) notice('Only Arrchive administrators can manage this installation.', true);
        break;
      case 'onboarding': show(status.onboarding === 'quality' ? 'quality-panel' : 'source-panel'); break;
      case 'watch': if (returningFromWatch) showWatchReturn(); else openWatch(); break;
      case 'recovery': recover(); break;
    }
  } catch (error) {
    if (error.status === 401) requireSignIn();
    else recover(error);
  } finally {
    refreshing = false;
  }
}
async function refreshStatus() {
  if (!status || refreshing || navigating || document.hidden) return;
  refreshing = true;
  try {
    const next = await api('status');
    renderStatus(next);
    if (!next.canManage && (target.settings || !['viewer', 'devices'].includes(screen))) show('viewer');
    if (screen === 'source-panel') await refreshSources();
  } catch (error) {
    if (error.status === 401) requireSignIn(null, 'Your Arrchive session ended. Sign in to continue.');
    else notice(error.message, true);
  } finally {
    refreshing = false;
  }
}

async function action(button, run) {
  if (button.disabled) return;
  button.disabled = true;
  notice();
  try { await run(); }
  catch (error) { notice(error.message, true); }
  finally { button.disabled = false; }
}
get('email-entry').onclick = () => {
  get('email-entry').hidden = true;
  get('mos-sign-in').hidden = true;
  get('password-sign-in').hidden = false;
  get('login').elements.username.focus();
};
get('sign-in-back').onclick = () => {
  renderSignIn();
  get('email-entry').focus();
};
get('login').onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  void action(event.submitter, async () => {
    await api('login', 'POST', {username: form.elements.username.value, password: form.elements.password.value});
    form.elements.password.value = '';
    history.replaceState(null, '', localPath(target, 'resume'));
    params = new URLSearchParams(location.search);
    await enter();
  });
};
get('recheck').onclick = () => void action(get('recheck'), enter);
get('viewer-devices').onclick = () => show('devices');
get('logout').onclick = () => void action(get('logout'), async () => {
  await api('logout', 'POST', {});
  location.replace(localPath(target, 'signed-out'));
});
get('pair-device').onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  void action(event.submitter, async () => {
    await api('quick-connect', 'POST', {code: form.elements.code.value});
    form.reset();
    notice('Device approved. It can now sign in as your Arrchive account.');
  });
};
for (const button of document.querySelectorAll('[data-copy]')) button.onclick = async () => {
  const field = get(button.dataset.copy);
  try {
    await navigator.clipboard.writeText(field.value);
    notice('Copied.');
  } catch {
    field.focus();
    field.select();
    notice('Select and copy the highlighted value.');
  }
};
async function setStep(step) {
  const from = screen === 'quality-panel' ? 'quality' : 'sources';
  const changed = await api('onboarding', 'PUT', {from, step});
  status.onboarding = changed.step;
}
let savingStep = false;
function setupAction(button, run) {
  if (savingStep || sourceRun || sourceState?.job?.running && screen === 'source-panel') return;
  return action(button, async () => {
    savingStep = true;
    updateSourceControls();
    try { await run(); }
    finally { savingStep = false; updateSourceControls(); }
  });
}
get('save-exit').onclick = () => void setupAction(get('save-exit'), async () => {
  await setStep(screen === 'quality-panel' ? 'quality' : 'sources');
  await api('logout', 'POST', {});
  location.replace('/?signIn=paused');
});
for (const id of ['continue-sources', 'defer-sources']) get(id).onclick = () => void setupAction(get(id), async () => {
  await setStep('quality');
  show('quality-panel');
});
get('quality-back').onclick = () => void setupAction(get('quality-back'), async () => {
  await setStep('sources');
  show('source-panel');
});
get('quality-form').onchange = () => { qualityDirty = true; qualitySaved = false; };
get('quality-form').onsubmit = event => {
  event.preventDefault();
  const form = event.currentTarget;
  void setupAction(event.submitter, async () => {
    const quality = form.elements.quality.value;
    get('quality').disabled = true;
    try {
      if (!qualitySaved) {
        const saved = await api('quality', 'PUT', {quality, ...(target.settings ? {} : {onboardingStep: 'quality'})});
        status.quality = saved.quality;
        qualitySaved = true;
      }
    } finally {
      get('quality').disabled = false;
    }
    if (target.settings) {
      location.assign(get('settings-back').href);
      return;
    }
    await setStep('complete');
    openWatch();
  });
};
get('theme-form').onchange = () => { themeDirty = true; };
get('theme-form').onsubmit = event => {
  event.preventDefault();
  const choice = event.currentTarget.elements.theme;
  void action(event.submitter, async () => {
    const enabled = choice.checked;
    choice.disabled = true;
    try {
      const saved = await api('jellyfin-theme', 'PUT', {enabled});
      themeDirty = false;
      notice(saved.warning || 'Appearance saved. Reload Jellyfin Web to see the change.', Boolean(saved.warning));
    } finally { choice.disabled = false; }
  });
};

const groupLabels = {
  selected: ['Selected public sources', 'Clearer provenance, fewer identified concerns. Mostly TV and anime, with limited movie coverage.'],
  additional: ['Additional public sources', 'Broader coverage, with additional privacy, moderation or reputation concerns.']
};
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}
function mountSources(sources) {
  const container = get('source-presets');
  if (container.querySelector('[data-preset]')) return;
  for (const [preset, [title, description]] of Object.entries(groupLabels)) {
    const group = element('div', '', 'source-group');
    group.dataset.preset = preset;
    const label = element('label', '', 'choice');
    const box = element('input');
    box.type = 'checkbox';
    box.name = 'preset';
    box.value = preset;
    const descriptionBlock = element('span');
    const progress = element('small', '', 'group-progress');
    progress.setAttribute('aria-live', 'polite');
    descriptionBlock.append(element('strong', title), element('small', description), progress);
    label.append(box, descriptionBlock);
    const details = element('details');
    const rows = sources.filter(item => item.preset === preset);
    details.append(element('summary', 'Review ' + rows.length + ' providers'));
    const list = element('ul', '', 'source-list');
    for (const source of rows) {
      const row = element('li');
      row.dataset.source = source.id;
      row.append(element('strong', source.name, 'source-name'), element('span', '', 'source-badge'),
        element('small', new URL(source.url).hostname), element('small', source.note), element('small', '', 'source-reason'));
      list.append(row);
    }
    const policy = element('p', 'Checks one reviewed address per provider. Alternate URLs and mirrors are not tried automatically.');
    const sync = element('p', '', 'sync');
    const retry = element('button', 'Retry missing sources', 'quiet');
    retry.type = 'button';
    retry.hidden = true;
    retry.onclick = () => void runSources([preset]);
    details.append(policy, list, sync, retry);
    group.append(label, details);
    container.append(group);
  }
}
function sourceError(error) {
  if (error.name === 'AbortError' || screen !== 'source-panel') return;
  get('source-recheck').hidden = false;
  notice(error.message, true);
}
function pickPresets() {
  return [...document.querySelectorAll('#source-presets input:checked')].map(box => box.value);
}
function updateSourceControls() {
  const sourceBusy = Boolean(sourceRun || sourceState?.job?.running);
  const busy = savingStep || sourceBusy;
  get('source-submit').disabled = busy || !pickPresets().length;
  get('source-submit').textContent = sourceBusy ? 'Checking sources…' : 'Check selected sources';
  get('source-presets').disabled = busy;
  for (const id of ['continue-sources', 'defer-sources']) get(id).disabled = busy;
  get('save-exit').disabled = savingStep || screen === 'source-panel' && sourceBusy;
}
function renderSources(state) {
  sourceState = state;
  mountSources(state.sources);
  get('source-recheck').hidden = true;
  const labels = {added: 'Added', 'already configured': 'Already configured', waiting: 'Waiting', testing: 'Testing'};
  for (const group of document.querySelectorAll('[data-preset]')) {
    const preset = group.dataset.preset;
    const job = state.jobs[preset];
    if (job?.running) group.querySelector('details').open = true;
    const rows = [...group.querySelectorAll('[data-source]')];
    let configured = 0;
    let failed = 0;
    for (const row of rows) {
      const id = row.dataset.source;
      const result = job?.results.find(item => item.id === id)?.status;
      const installed = state.configured?.includes(id) ?? ['added', 'already configured'].includes(result);
      const missing = !installed && result && !['waiting', 'testing'].includes(result);
      configured += Number(installed);
      failed += Number(Boolean(missing));
      const badge = row.querySelector('.source-badge');
      badge.dataset.status = installed ? 'ready' : missing ? 'failed' : '';
      badge.textContent = installed ? labels[result] || 'Already configured' :
        missing ? 'Not added' : labels[result] || 'Not checked';
      const reason = row.querySelector('.source-reason');
      reason.hidden = !missing;
      reason.textContent = result === 'definition unavailable' ? 'Prowlarr does not have the current provider definition.' :
        result === 'not added' ? 'Checks stopped before this provider could be added.' : 'Connection or validation failed. Open Prowlarr for details.';
    }
    const progress = group.querySelector('.group-progress');
    const progressText = job?.running ? 'Checking sources…' :
      state.configured === null && !job ? 'Configured sources could not be checked' : configured + ' of ' + rows.length + ' configured';
    if (progress.textContent !== progressText) progress.textContent = progressText;
    const sync = group.querySelector('.sync');
    sync.textContent = !job || job.sync === 'waiting' ? '' :
      job.sync.startsWith('requested') ? 'Sync requested for Radarr and Sonarr.' :
        job.sync === 'requesting' ? 'Requesting manager sync…' : 'Sync ' + job.sync + '.';
    group.querySelector('button').hidden = !failed || !!job?.running;
  }
  updateSourceControls();
}
async function refreshSources() {
  if (screen !== 'source-panel') return;
  if (sourceRequest) return sourceRequest;
  clearTimeout(sourceTimer);
  const revision = sourceRevision;
  sourceRequest = (async () => {
    const state = await api('source-setup');
    if (revision !== sourceRevision || screen !== 'source-panel') return;
    const wasRunning = sourceState?.job?.running;
    renderSources(state);
    if (state.job?.running && !sourceRun) {
      sourceTimer = setTimeout(() => void refreshSources().catch(sourceError), 1000);
    }
    if (wasRunning && !state.job?.running && !sourceRun) void refreshStatus();
    return state;
  })().finally(() => { sourceRequest = null; });
  return sourceRequest;
}
function waitForSources(signal) {
  return new Promise(resolve => {
    function finish() {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    }
    const timer = setTimeout(finish, 1000);
    signal.addEventListener('abort', finish, {once: true});
  });
}
async function runSources(presets) {
  if (!presets.length || sourceRun || sourceState?.job?.running || savingStep) return;
  const run = new AbortController();
  sourceRun = run;
  const {signal} = run;
  updateSourceControls();
  notice();
  try {
    for (const preset of presets) {
      if (signal.aborted) return;
      const {job} = await api('source-setup', 'POST', {preset}, signal);
      if (job.preset !== preset) throw Error('A different source group is being checked. Refresh source status and try again.');
      let current = job;
      while (current.running && !signal.aborted) {
        await waitForSources(signal);
        if (signal.aborted) return;
        const state = await refreshSources();
        current = state?.jobs[preset];
        if (!current) throw Error('The previous check could not be confirmed. Refresh source status before retrying.');
        if (state.job?.running && state.job.preset !== preset) throw Error('Another source group is being checked. Refresh source status and retry.');
      }
      const choice = document.querySelector('[data-preset="' + preset + '"] input');
      choice.checked = false;
    }
    if (!signal.aborted) {
      const incomplete = presets.some(preset => sourceState?.jobs[preset]?.results.some(row => !['added', 'already configured'].includes(row.status)));
      notice(incomplete ? 'Some sources could not be added. Review the results, retry missing sources, or continue.' : 'Source checks finished. Review the results below.');
      void refreshStatus();
    }
  } catch (error) {
    sourceError(error);
  } finally {
    if (sourceRun === run) {
      sourceRun = null;
      updateSourceControls();
    }
  }
}
get('source-form').onchange = updateSourceControls;
get('source-form').onsubmit = event => {
  event.preventDefault();
  void runSources(pickPresets());
};
get('source-recheck').onclick = () => void refreshSources().catch(sourceError);
window.addEventListener('pagehide', stopSources);
window.addEventListener('pageshow', event => {
  if (event.persisted) {
    navigating = false;
    if (screen === 'opening') void enter({returningFromWatch: true});
    else void refreshStatus();
  }
});
window.addEventListener('focus', () => void refreshStatus());
document.addEventListener('visibilitychange', () => void refreshStatus());
setInterval(() => void refreshStatus(), 15000);
void signInOptions;
const returningFromWatch = performance.getEntriesByType('navigation')[0]?.type === 'back_forward' &&
  history.state?.arrchiveWatchHandoff === true;
void enter({returningFromWatch});
