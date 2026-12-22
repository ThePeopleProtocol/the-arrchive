const test = require('node:test');
const assert = require('node:assert/strict');
const {mergeTheme, syncBranding, discoveryNavCss} = require('../.mos/arrchive/jellyfin-theme.cjs');
const start = '/* Arrchive theme start */';
const end = '/* Arrchive theme end */';
const theme = '/* Version 1 */\n.homePage { color: white; }';
const block = start + '\n' + theme + '\n' + end;
const discoveryCss = '#je-native-tab-link-recommendations::after { content: "Discover"; }';

test('theme merge installs, upgrades and removes one block while retaining all surrounding CSS', () => {
  assert.deepEqual(mergeTheme('', theme, true), {css: block});
  assert.deepEqual(mergeTheme('', theme, false), {css: ''});
  assert.deepEqual(mergeTheme(block, theme, true), {css: block});
  const prefix = '/* owner */\r\n', suffix = '\n\n' + discoveryCss;
  const old = prefix + start + '\n/* Version 0 */\n' + end + suffix;
  assert.deepEqual(mergeTheme(old, theme, true), {css: prefix + block + suffix});
  assert.deepEqual(mergeTheme(old, theme, false), {css: prefix + suffix});
});

test('incomplete or ambiguous theme markers leave user CSS intact', () => {
  for (const css of [start, end, end + start, block + end, block + block]) {
    for (const enabled of [true, false]) {
      const merged = mergeTheme(css, theme, enabled);
      assert.equal(merged.css, css);
      assert.match(merged.warning, /markers/);
    }
  }
});

test('branding preserves other fields, avoids redundant POSTs and can retry a temporary failure', async () => {
  let branding = {CustomCss: '/* owner */', LoginDisclaimer: 'Welcome'};
  let posts = 0;
  let failing = true;
  async function request(service, route, options) {
    assert.equal(service, 'jellyfin');
    assert.equal(route, '/System/Configuration/branding');
    if (options?.method !== 'POST') return branding;
    posts++;
    if (failing) throw Error('temporarily unavailable');
    branding = options.data;
  }
  const options = {request, theme, enabled: true, discoveryCss};
  await assert.rejects(syncBranding(options), /temporarily unavailable/);
  assert.equal(branding.CustomCss, '/* owner */');
  failing = false;
  await syncBranding(options);
  await syncBranding(options);
  assert.equal(posts, 2);
  assert.equal(branding.LoginDisclaimer, 'Welcome');
  assert.equal(branding.CustomCss, '/* owner */' + block + '\n\n' + discoveryCss);
  await syncBranding({...options, enabled: false});
  await syncBranding({...options, enabled: false});
  assert.equal(posts, 3);
  assert.equal(branding.CustomCss, '/* owner */\n\n' + discoveryCss);
});

test('shipping the wider Discover button replaces the legacy rules once', async () => {
  const legacy = `/* Arrchive discovery navigation */
@media (min-width: 62rem) {
  #je-native-tab-link-recommendations { width: auto; padding-inline: .75em; gap: .35em; }
  #je-native-tab-link-recommendations::after { content: "Discover"; }
}`;
  let branding = {CustomCss: '/* owner */\n' + legacy + '\n/* other rules */'};
  let posts = 0;
  const request = async (service, route, options) => {
    if (options?.method === 'POST') { posts++; branding = options.data; }
    return branding;
  };
  const options = {request, theme, enabled: false, discoveryCss: discoveryNavCss};
  await syncBranding(options);
  await syncBranding(options);
  assert.equal(branding.CustomCss, '/* owner */\n' + discoveryNavCss + '\n/* other rules */');
  assert.equal(posts, 1);
});
