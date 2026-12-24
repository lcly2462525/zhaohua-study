// Each transfer belongs to one source document and one newly opened Night tab.
// No cookies, persistent storage, wildcard hosts or externally callable messages.
const home = 'https://lcly2462525.github.io/zhaohua-study/';
const pending = new Map();
chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (!sender.tab || sender.frameId !== 0 || sender.id !== chrome.runtime.id) return;
  if (!sender.url) return;
  const source = new URL(sender.url);
  const files =
    source.origin === 'https://oc.sjtu.edu.cn' && /^\/courses\/\d+\/files(?:\/|$)/.test(source.pathname);
  const captions =
    source.origin === 'https://v.sjtu.edu.cn' && source.pathname === '/jy-application-resourcemanage-ui/';
  if (msg.kind === 'open' && (files || captions)) {
    const ticket = crypto.randomUUID();
    chrome.tabs
      .create({ url: home + '#mount?receive=' + ticket })
      .then((tab) => {
        pending.set(tab.id, {
          ticket,
          key: msg.key,
          source: sender.tab.id,
          doc: sender.documentId,
          expires: Date.now() + 90000,
        });
        reply({ ok: true });
      })
      .catch(() => reply({ ok: false }));
    return true;
  }
  const job = pending.get(sender.tab.id);
  if (
    !job ||
    job.expires < Date.now() ||
    job.ticket !== msg.ticket ||
    source.origin + source.pathname !== home ||
    !['meta', 'read', 'finish'].includes(msg.kind)
  )
    return;
  if (msg.kind === 'finish') pending.delete(sender.tab.id);
  chrome.tabs
    .sendMessage(
      job.source,
      { key: job.key, kind: msg.kind, index: msg.index, offset: msg.offset },
      { documentId: job.doc },
    )
    .then(reply, () => reply({ error: true }));
  return true;
});
chrome.tabs.onRemoved.addListener((id) => {
  pending.delete(id);
  for (const [tab, job] of pending) if (job.source === id) pending.delete(tab);
});
