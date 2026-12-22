// Arrchive extension to Jellyfin Enhanced 12.19.0.0's user-menu entry points.
(() => {
  const enhanced = window.JellyfinEnhanced;
  const nativeMenu = enhanced.addUserMenuLink;
  const selector = '[data-arrchive-engine-room]';
  const menus = [
    {template: '#app-user-menu a[href="#/mypreferencesmenu"]', label: '.MuiListItemText-primary'},
    {template: '#myPreferencesMenuPage:not(.hide) #jellyfinEnhancedUserPrefsLink', label: '.listItemBodyText'}
  ];
  const checked = new WeakMap();
  let generation = 0;
  let registered = false;

  function addLink(template, label) {
    const text = template.querySelector(label);
    if (!text || template.parentElement.querySelector(selector)) return;
    const link = template.cloneNode(true);
    link.removeAttribute('id');
    link.removeAttribute('aria-label');
    link.removeAttribute('title');
    link.dataset.arrchiveEngineRoom = '';
    link.href = '/arrchive-settings';
    link.target = '_blank';
    link.rel = 'noopener';
    link.querySelector(label).textContent = 'Arrchive engine room';
    link.addEventListener('click', () => {
      const backdrop = document.querySelector('#app-user-menu > .MuiBackdrop-root');
      if (backdrop) setTimeout(() => backdrop.click(), 0);
    });
    template.insertAdjacentElement('afterend', link);
  }

  function refresh() {
    const api = window.ApiClient;
    const userId = api?.getCurrentUserId?.();
    if (!userId) return;
    for (const {template, label} of menus) {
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
        if (user.Policy?.IsAdministrator === true && !user.Policy?.IsDisabled) addLink(item, label);
      }).catch(() => {
        if (checked.get(item) === pending) checked.delete(item);
      });
    }
  }

  enhanced.addUserMenuLink = (...args) => {
    nativeMenu(...args);
    if (!registered) {
      registered = true;
      enhanced.session.onUserChange('arrchive-engine-room', () => {
        generation++;
        document.querySelectorAll(selector).forEach(item => item.remove());
      });
      enhanced.helpers.onBodyMutation('arrchive-engine-room', refresh);
      enhanced.core.navigation.onViewPage(refresh);
    }
    refresh();
  };
})();
