// Public, read-only feed. Never substitute historical examples for live updates.
window.SOFA_LAW_UPDATES = {
  schemaVersion: 1, feedStatus: 'loading', lastChecked: null,
  monitor: {}, method: [], records: []
};
window.loadSoFaLawUpdates = async function () {
  window.SOFA_LAW_UPDATES = { schemaVersion: 1, feedStatus: 'loading', lastChecked: null, monitor: {}, method: [], records: [] };
  if (typeof fetch !== 'function') {
    window.SOFA_LAW_UPDATES.feedStatus = 'unavailable';
    return window.SOFA_LAW_UPDATES;
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const response = await fetch('https://sofa-engine-api.onrender.com/api/law-updates', {
      method: 'GET', credentials: 'omit', signal: controller.signal,
      headers: { Accept: 'application/json' }
    });
    if (!response.ok) throw new Error('feed unavailable');
    const data = await response.json();
    if (data.schemaVersion !== 1 || !Array.isArray(data.records) ||
        !['ok', 'partial', 'unavailable'].includes(data.feedStatus)) {
      throw new Error('invalid public feed');
    }
    window.SOFA_LAW_UPDATES = data;
  } catch (_) {
    // A failed request is unknown, never a new successful check or zero changes.
    window.SOFA_LAW_UPDATES.feedStatus = 'unavailable';
  } finally {
    clearTimeout(timer);
  }
  return window.SOFA_LAW_UPDATES;
};
window.SOFA_LAW_UPDATES_READY = window.loadSoFaLawUpdates();
