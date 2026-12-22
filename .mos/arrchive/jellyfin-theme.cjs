const start = '/* Arrchive theme start */';
const end = '/* Arrchive theme end */';
const brandingPath = '/System/Configuration/branding';
const legacyDiscoveryNavCss = `/* Arrchive discovery navigation */
@media (min-width: 62rem) {
  #je-native-tab-link-recommendations { width: auto; padding-inline: .75em; gap: .35em; }
  #je-native-tab-link-recommendations::after { content: "Discover"; }
}`;
const discoveryNavCss = `/* Arrchive discovery navigation v2 */
@media (min-width: 62rem) {
  #je-native-tab-link-recommendations {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: max-content;
    min-width: max-content;
    max-width: none;
    padding-inline: .75em;
    gap: .35em;
  }
  #je-native-tab-link-recommendations::after {
    content: "Discover";
    flex: none;
    white-space: nowrap;
  }
}`;

function append(css, content) {
  return css ? css + '\n\n' + content : content;
}

function mergeTheme(css, theme, enabled) {
  const first = css.indexOf(start);
  const last = css.indexOf(end);
  const block = start + '\n' + theme.trim() + '\n' + end;
  if (first === -1 && last === -1) return {css: enabled ? css + block : css};
  if (first === -1 || last < first || css.indexOf(start, first + start.length) !== -1 ||
    css.indexOf(end, last + end.length) !== -1) {
    return {css, warning: 'Jellyfin Custom CSS contains incomplete or duplicate Arrchive theme markers.'};
  }
  return {css: css.slice(0, first) + (enabled ? block : '') + css.slice(last + end.length)};
}

async function syncBranding({request, theme, enabled, discoveryCss}) {
  const branding = await request('jellyfin', brandingPath);
  const before = branding.CustomCss || '';
  const result = mergeTheme(before, theme, enabled);
  if (result.warning) return result;
  let css = result.css;
  if (discoveryCss) {
    if (css.includes(legacyDiscoveryNavCss) && !css.includes(discoveryCss)) {
      css = css.replace(legacyDiscoveryNavCss, discoveryCss);
    }
    css = css.replaceAll(legacyDiscoveryNavCss, '');
    if (!css.includes(discoveryCss)) css = append(css, discoveryCss);
  }
  if (css !== before) {
    await request('jellyfin', brandingPath, {method: 'POST', data: {...branding, CustomCss: css}});
  }
  return {css};
}

module.exports = {mergeTheme, syncBranding, discoveryNavCss};
