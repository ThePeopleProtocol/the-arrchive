// Local UI preview. Real front end with in-memory fixtures, served only on loopback.
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const {sources} = require('../.mos/arrchive/source-setup.cjs');
const {intent, localPath} = require('../.mos/arrchive/navigation.js');
const root = path.resolve(__dirname, '../.mos/arrchive');
const port = Number(process.env.PREVIEW_PORT || 4173);
const modes = ['first', 'quality', 'returning', 'viewer', 'partial', 'no-sources', 'manager-failure', 'expired', 'unavailable', 'disabled'];
const serviceNames = ['jellyfin', 'seerr', 'radarr', 'sonarr', 'prowlarr', 'qbittorrent', 'unpackerr'];
const urls = Object.fromEntries(['watch', 'requests', 'movies', 'series', 'sources', 'downloads'].map(name => [name, '/preview/' + name]));
let scenario, signedIn, quality, step, themeEnabled, configured, jobs, job, generation = 0;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
function send(response, status, value) {
  response.writeHead(status, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'});
  response.end(JSON.stringify(value));
}
function reset(mode) {
  scenario = modes.includes(mode) ? mode : 'first';
  signedIn = !['first', 'expired', 'disabled'].includes(scenario);
  quality = 'balanced';
  step = ['returning', 'viewer', 'expired', 'unavailable'].includes(scenario) ? 'complete' :
    ['quality', 'manager-failure'].includes(scenario) ? 'quality' : 'sources';
  themeEnabled = true;
  configured = new Set();
  jobs = {};
  job = null;
  generation++;
  if (scenario === 'partial') {
    const reviewed = sources.filter(item => item.preset === 'selected');
    for (const row of reviewed.slice(0, 3)) configured.add(row.id);
    jobs.selected = job = {preset: 'selected', running: false, results: reviewed.map(({id, name}) => ({
      id, name, status: configured.has(id) ? 'added' : 'unavailable; manage manually for details'
    })), sync: 'requested; check movie and series readiness below'};
  }
}
function start(preset) {
  const current = {preset, running: true, results: sources.filter(row => row.preset === preset)
    .map(({id, name}) => ({id, name, status: 'waiting'})), sync: 'waiting'};
  jobs[preset] = job = current;
  const run = generation;
  void (async () => {
    for (const [index, row] of current.results.entries()) {
      if (run !== generation) return;
      row.status = 'testing';
      await sleep(600);
      if (run !== generation) return;
      row.status = configured.has(row.id) ? 'already configured' :
        scenario === 'no-sources' || scenario === 'partial' && index >= 3 ? 'unavailable; manage manually for details' : 'added';
      if (row.status === 'added') configured.add(row.id);
    }
    current.sync = 'requested; check movie and series readiness below';
    current.running = false;
  })();
}

reset('first');
const server = http.createServer(async (request, response) => {
  try {
    const url = new URL(request.url, 'http://127.0.0.1:' + port);
    const route = url.pathname;
    if (route === '/auth/mos' && request.method === 'GET') {
      signedIn = scenario !== 'disabled';
      const target = intent(url.searchParams);
      response.writeHead(302, {Location: localPath(target, signedIn ? undefined : 'failed')});
      return response.end();
    }
    if (route.startsWith('/api/')) {
      if (route === '/api/sign-in') return send(response, 200, {mos: scenario !== 'disabled'});
      if (request.method === 'POST' || request.method === 'PUT') {
        if (![undefined, 'http://127.0.0.1:' + port, 'http://localhost:' + port].includes(request.headers.origin)) {
          return send(response, 403, {error: 'Use the local preview origin.'});
        }
        let raw = '';
        for await (const chunk of request) {
          raw += chunk;
          if (raw.length > 4096) return send(response, 413, {});
        }
        const body = raw ? JSON.parse(raw) : {};
        if (route === '/api/login' || route === '/api/logout') {
          signedIn = route === '/api/login';
          return send(response, 200, {signedIn});
        }
        if (!signedIn) return send(response, 401, {error: 'Sign in again.'});
        if (route === '/api/quick-connect') return send(response, 400, {error: 'This is a local preview. No device was paired.'});
        if (scenario === 'viewer') return send(response, 403, {error: 'Administrator required.'});
        if (route === '/api/source-setup') {
          if (!['selected', 'additional'].includes(body.preset)) return send(response, 400, {error: 'Unknown preset'});
          if (job?.running && job.preset !== body.preset) return send(response, 409, {error: 'Another source check is running.'});
          if (!job?.running) start(body.preset);
          return send(response, 202, {job});
        }
        if (route === '/api/onboarding') {
          const transitions = {sources: ['quality'], quality: ['sources', 'complete'], complete: []};
          if (body.step !== step && (body.from !== step || !transitions[step].includes(body.step))) {
            return send(response, 409, {error: 'Setup changed. Reload and retry.'});
          }
          step = body.step;
          return send(response, 200, {step});
        }
        if (route === '/api/quality') {
          if (scenario === 'manager-failure') return send(response, 409, {error: 'The request managers could not save this quality. Try again.'});
          quality = body.quality;
          return send(response, 200, {quality});
        }
        if (route === '/api/jellyfin-theme') {
          themeEnabled = body.enabled;
          return send(response, 200, {enabled: themeEnabled});
        }
      }
      if (!signedIn) return send(response, 401, {error: 'Sign in again.'});
      if (route === '/api/source-setup' && scenario !== 'viewer') return send(response, 200, {sources, jobs, job, configured: [...configured]});
      if (route === '/api/status') return send(response, 200, {
        canManage: scenario !== 'viewer', authMode: scenario === 'disabled' || scenario === 'viewer' ? 'password' : 'mos',
        username: 'owner@example.test', quality, ready: scenario !== 'unavailable' && scenario !== 'manager-failure', storage: true,
        configured: true, services: Object.fromEntries(serviceNames.map(name => [name, !(scenario === 'unavailable' && name === 'jellyfin')])),
        ...(scenario === 'viewer' ? {} : {onboarding: step, themeEnabled}),
        sources: configured.size, searchable: {movies: 0, series: configured.size ? 1 : 0},
        urls, watchSignIn: scenario === 'disabled' || scenario === 'viewer' ? null : urls.watch
      });
      return send(response, 404, {});
    }
    if (request.method !== 'GET') return send(response, 405, {});
    if (route.startsWith('/preview/')) {
      response.writeHead(200, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'});
      return response.end('<!doctype html><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/web.css"><main class="sheet"><h1>Local UI preview</h1><p>This destination opens the real service in an installed package.</p><a href="/?view=settings">Arrchive settings</a></main>');
    }
    if (route === '/') {
      if (url.searchParams.has('scenario')) reset(url.searchParams.get('scenario'));
      const html = fs.readFileSync(path.join(root, 'web.html'), 'utf8')
        .replace('<a id="watch" ', '<a id="watch" href="' + urls.watch + '" ')
        .replace('<a id="requests" ', '<a id="requests" href="' + urls.requests + '" ');
      response.writeHead(200, {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'});
      return response.end(html);
    }
    const assets = {'/web.js': 'text/javascript', '/navigation.js': 'text/javascript', '/web.css': 'text/css', '/icon.svg': 'image/svg+xml', '/brand/dusk.webp': 'image/webp'};
    const type = assets[route] || (/^\/brand\/(jellyfin|seerr|radarr|sonarr|prowlarr|qbittorrent)\.svg$/.test(route) ? 'image/svg+xml' : null);
    if (!type) return send(response, 404, {});
    response.writeHead(200, {'Content-Type': type, 'Cache-Control': 'no-store'});
    response.end(fs.readFileSync(path.join(root, route.slice(1))));
  } catch {
    send(response, 500, {error: 'The local preview could not complete this action.'});
  }
});
server.listen(port, '127.0.0.1', () => console.log('Local UI preview: http://127.0.0.1:' + port + '/?scenario=first\nScenarios: ' + modes.join(', ')));
server.on('error', error => { console.error(error.message); process.exitCode = 1; });
