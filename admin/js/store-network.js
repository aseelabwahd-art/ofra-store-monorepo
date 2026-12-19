(() => {
  const hosts = new Map();
  let timer;
  async function broadcast(origin) {
    if (typeof SB_URL === 'undefined' || typeof SB_KEY === 'undefined' ||
        new URL(SB_URL).origin !== origin || !SB_KEY.startsWith('sb_publishable_')) return;
    const result = await window.ofraRequest(origin + '/realtime/v1/api/broadcast', {
      method: 'POST',
      headers: {apikey: SB_KEY, 'Content-Type':'application/json'},
      body: JSON.stringify({messages: [{topic:'ofra-store-updates', event:'changed', payload:{}}]})
    });
    if (!result.ok) throw new Error(result.status + ' ' + await result.text());
  }
  function notify(origin) {
    clearTimeout(timer);
    timer = setTimeout(() => {
      broadcast(origin).catch(error => console.error('OFRA live updates', error));
      if (!('BroadcastChannel' in window)) return;
      const channel = new BroadcastChannel('ofra-store-updates');
      channel.postMessage('changed');
      channel.close();
      if (location.port !== '8080' || !['127.0.0.1','localhost','[::1]'].includes(location.hostname)) return;
      // The Flutter debug server runs on a separate origin.
      const frame = document.createElement('iframe');
      frame.hidden = true;
      frame.src = location.protocol + '//' + location.hostname + ':8081/store-update.html?v=' + Date.now();
      frame.onload = () => frame.remove();
      frame.onerror = () => { console.error('Flutter update bridge unavailable'); frame.remove(); };
      document.body.append(frame);
    }, 350);
  }
  window.ofraRequest = async function (url, options = {}) {
    const origin = new URL(url, location.href).origin;
    const state = hosts.get(origin) || { failures: 0, until: 0 };
    hosts.set(origin, state);
    if (state.until > Date.now() || state.probing) {
      throw new Error('الاتصال متوقف مؤقتاً بعد تعذر الوصول إلى ' + origin + ' — ' + state.reason);
    }
    state.probing = state.failures > 0;
    try {
      const timeout = window.AbortSignal?.timeout;
      const signal = options.signal || (timeout ? AbortSignal.timeout(45000) : undefined);
      const response = await fetch(url, {cache:'no-store', ...options, signal});
      if (response.status >= 500 || response.status === 429) {
        throw new Error(response.status + ' ' + await response.text());
      }
      state.failures = state.until = 0;
      if (response.ok && /^(PATCH|POST|DELETE|PUT)$/i.test(options.method) &&
          /\/rest\/v1\/(store_settings|categories|brands|products|home_sections|banners|policies)\b/.test(url)) notify(origin);
      return response;
    } catch (error) {
      if (options.signal?.aborted) throw error;
      state.reason = error.message;
      state.until = Date.now() + Math.min(120000, 3000 * 2 ** Math.min(6,state.failures++));
      console.error('OFRA network', origin, error);
      throw error;
    } finally { state.probing = false; }
  };
})();
