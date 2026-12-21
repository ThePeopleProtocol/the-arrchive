const start = '/* Arrchive theme start */';
const end = '/* Arrchive theme end */';
const brandingPath = '/System/Configuration/branding';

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
  const css = discoveryCss && !result.css.includes(discoveryCss) ? append(result.css, discoveryCss) : result.css;
  if (css !== before) {
    await request('jellyfin', brandingPath, {method: 'POST', data: {...branding, CustomCss: css}});
  }
  return {css};
}

module.exports = {mergeTheme, syncBranding};
