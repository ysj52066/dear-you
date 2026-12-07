/* The only network code in the app. Everything is optional: when the page is
   opened from disk, or the Worker is not deployed, the editor still runs and
   `available` stays false so the UI can explain why sending is off. */
var WinterCloud = (() => {
  'use strict';
  const call = async (path, options = {}) => {
    const response = await fetch(path, {
      credentials: 'same-origin',
      headers: { accept: 'application/json', ...(options.body ? { 'content-type': 'application/json' } : {}) },
      ...options,
    });
    const body = await response.text();
    let data = null;
    try { data = body ? JSON.parse(body) : null; } catch { data = null; }
    if (!response.ok) {
      const error = new Error((data && data.error) || 'Request failed (' + response.status + ')');
      error.status = response.status;
      throw error;
    }
    return data;
  };

  class Cloud {
    constructor() {
      this.user = null;
      this.demo = false;
      this.available = /^https?:$/.test(location.protocol);
    }

    async me() {
      if (!this.available) return null;
      try {
        const data = await call('/api/me');
        this.user = (data && data.user) || null;
        this.demo = Boolean(data && data.demo);
      } catch {
        this.user = null;
        this.demo = false;
      }
      return this.user;
    }

    async createCard(state) {
      const result = await call('/api/cards', { method: 'POST', body: JSON.stringify({ state }) });
      if (!result || !result.url) throw new Error('The server did not return a link.');
      return result;
    }

    async listCards() {
      try { return await call('/api/cards'); } catch { return { cards: [] }; }
    }

    async requestEmailLink(email) {
      return call('/auth/email', { method: 'POST', body: JSON.stringify({ email }) });
    }

    signIn(provider) { location.href = '/auth/' + provider; }
    signOut() { location.href = '/auth/logout'; }
  }

  return { Cloud, call };
})();
