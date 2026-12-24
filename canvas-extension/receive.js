(() => {
  const hash = location.hash;
  const ticket = /^#mount\?receive=([0-9a-f-]{36})$/.exec(hash)?.[1];
  if (!ticket || location.pathname !== '/zhaohua-study/') return;
  const tell = (data) => window.postMessage({ channel: 'night-files', ticket, ...data }, location.origin);
  async function request(kind, index, offset) {
    if (location.hash !== hash) throw Error();
    const response = await chrome.runtime.sendMessage({ kind, ticket, index, offset });
    if (!response || response.error) throw Error();
    return response;
  }
  async function receive(event) {
    if (
      event.source !== window ||
      event.origin !== location.origin ||
      event.data?.ticket !== ticket ||
      event.data?.channel !== 'night-ready'
    )
      return;
    window.removeEventListener('message', receive);
    try {
      const { course, title, entries } = await request('meta');
      const files = [];
      for (const [index, entry] of entries.entries()) {
        tell({ kind: 'progress', count: index + 1, total: entries.length });
        const parts = [];
        for (let offset = 0; offset < entry.size; ) {
          const { data } = await request('read', index, offset);
          const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
          if (!bytes.length || offset + bytes.length > entry.size) throw Error();
          parts.push(bytes);
          offset += bytes.length;
        }
        files.push(new File(parts, entry.name, { type: entry.type }));
      }
      await request('finish');
      tell({ kind: 'files', files, course, title });
    } catch {
      tell({ kind: 'failed' });
    }
  }
  window.addEventListener('message', receive);
})();
