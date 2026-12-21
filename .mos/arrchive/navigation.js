(function () {
  const sections = ['sources', 'quality', 'devices', 'tools'];
  const tabs = ['home', 'discover', 'requests'];

  function returnPath(value) {
    if (typeof value !== 'string' || value.length > 4096 || !value.startsWith('/') ||
      value.startsWith('//') || /[\\\r\n]/.test(value)) return null;
    const parsed = new URL(value, 'http://project.invalid');
    if (!/^\/(sources|movies|series|downloads)(?:\/|$)/.test(parsed.pathname)) return null;
    if (/%(?:2f|5c|00)/i.test(parsed.pathname)) return null;
    return parsed.pathname + parsed.search;
  }

  function intent(params) {
    const section = params.get('section');
    const tab = params.get('tab');
    return {
      returnTo: returnPath(params.get('returnTo')),
      settings: params.get('view') === 'settings',
      section: sections.includes(section) ? section : null,
      tab: tabs.includes(tab) ? tab : null
    };
  }

  function localPath(target, signIn) {
    if (target.returnTo && !signIn) return target.returnTo;
    const params = new URLSearchParams();
    if (target.returnTo) params.set('returnTo', target.returnTo);
    if (target.settings) {
      params.set('view', 'settings');
      if (target.section) params.set('section', target.section);
      if (target.tab) params.set('tab', target.tab);
    }
    if (signIn) params.set('signIn', signIn);
    return params.size ? '/?' + params : '/';
  }

  function destination({target, status, failure, paused, httpStatus}) {
    if (failure || paused || httpStatus === 401) return 'sign-in';
    if (httpStatus === 503 || !status) return 'recovery';
    if (status.canManage && target.returnTo) return 'manager';
    if (!status.canManage) return 'viewer';
    if (target.settings) return 'settings';
    if (!status.configured || !status.storage || !status.services?.jellyfin || status.onboardingError || !status.onboarding) return 'recovery';
    return status.onboarding === 'complete' ? 'watch' : 'onboarding';
  }

  const navigation = {returnPath, intent, localPath, destination};
  if (typeof module !== 'undefined') module.exports = navigation;
  else window.arrchiveNavigation = navigation;
})();
