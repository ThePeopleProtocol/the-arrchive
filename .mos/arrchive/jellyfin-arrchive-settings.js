// Arrchive extension to Jellyfin Enhanced 12.19.0.0's user-menu entry points.
(() => {
  const enhanced = window.JellyfinEnhanced;
  const nativeMenu = enhanced.addUserMenuLink;
  const selector = '[data-arrchive-settings-link]';
  const menus = [
    {template: '#app-user-menu a[href="#/mypreferencesmenu"]', label: '.MuiListItemText-primary', icon: 'svg', dropdown: true},
    {template: '#myPreferencesMenuPage:not(.hide) #jellyfinEnhancedUserPrefsLink', label: '.listItemBodyText', icon: '.listItemIcon'}
  ];
  const checked = new WeakMap();
  let generation = 0;
  let registered = false;

  function addLink(template, {label, icon, dropdown}) {
    if (template.parentElement.querySelector(selector)) return;
    const link = template.cloneNode(true);
    const text = link.querySelector(label);
    const nativeIcon = link.querySelector(icon);
    if (!text || !nativeIcon) return;
    link.removeAttribute('id');
    link.removeAttribute('aria-label');
    link.removeAttribute('title');
    link.dataset.arrchiveSettingsLink = '';
    link.href = '/arrchive-settings';
    link.target = '_blank';
    link.rel = 'noopener';
    link.setAttribute('aria-description', 'Opens in a new tab');
    text.textContent = 'Arrchive settings';
    const mark = document.createElement('img');
    mark.src = '/arrchive-icon.svg';
    mark.alt = '';
    mark.className = dropdown ? nativeIcon.getAttribute('class') || '' : 'listItemIcon listItemIcon-transparent';
    mark.style.objectFit = 'contain';
    nativeIcon.replaceWith(mark);
    if (dropdown) {
      const arrow = document.createElement('span');
      arrow.textContent = '↗';
      arrow.setAttribute('aria-hidden', 'true');
      arrow.style.marginInlineStart = '0.5rem';
      link.append(arrow);
      link.addEventListener('click', () => {
        const backdrop = document.querySelector('#app-user-menu > .MuiBackdrop-root');
        if (backdrop) setTimeout(() => backdrop.click(), 0);
      });
    }
    template.insertAdjacentElement('afterend', link);
  }

  function refresh() {
    const api = window.ApiClient;
    const userId = api?.getCurrentUserId?.();
    if (!userId) return;
    for (const menu of menus) {
      const {template} = menu;
      const item = document.querySelector(template);
      if (!item) continue;
      const pending = {userId, generation};
      const previous = checked.get(item);
      if (previous?.userId === userId && previous.generation === generation) continue;
      checked.set(item, pending);
      item.parentElement.querySelector(selector)?.remove();
      Promise.resolve().then(() => api.getCurrentUser()).then(user => {
        if (generation !== pending.generation || window.ApiClient !== api || api.getCurrentUserId() !== userId ||
          document.querySelector(template) !== item || user?.Id !== userId) return;
        if (user.Policy?.IsAdministrator === true && !user.Policy?.IsDisabled) addLink(item, menu);
      }).catch(() => {
        if (checked.get(item) === pending) checked.delete(item);
      });
    }
  }

  enhanced.addUserMenuLink = (...args) => {
    nativeMenu(...args);
    if (!registered) {
      registered = true;
      enhanced.session.onUserChange('arrchive-settings', () => {
        generation++;
        document.querySelectorAll(selector).forEach(item => item.remove());
      });
      enhanced.helpers.onBodyMutation('arrchive-settings', refresh);
      enhanced.core.navigation.onViewPage(refresh);
    }
    refresh();
  };
})();
