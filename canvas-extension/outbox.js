// Shared by the Canvas file picker and the classroom caption picker.
// The DOM cannot call this function: it lives in the extension's isolated world.
const sendToNight = (() => {
  let transfer;
  function finish(ok) {
    const current = transfer;
    transfer = null;
    current?.onEnd(ok);
  }
  chrome.runtime.onMessage.addListener((msg, sender, reply) => {
    if (!transfer || sender.id !== chrome.runtime.id || msg.key !== transfer.key) return;
    if (msg.kind === 'meta') {
      reply({
        course: transfer.course,
        title: transfer.title,
        entries: transfer.files.map(({ name, file }) => ({ name, size: file.size, type: file.type })),
      });
    } else if (msg.kind === 'read') {
      const file = transfer.files[msg.index]?.file,
        offset = msg.offset;
      if (!file || !Number.isSafeInteger(offset) || offset < 0 || offset >= file.size) return;
      file
        .slice(offset, offset + 384 * 1024)
        .arrayBuffer()
        .then((buffer) => {
          const bytes = new Uint8Array(buffer);
          let data = '';
          for (let i = 0; i < bytes.length; i += 16384)
            data += String.fromCharCode(...bytes.subarray(i, i + 16384));
          reply({ data: btoa(data) });
        })
        .catch(() => reply({ error: true }));
      return true;
    } else if (msg.kind === 'finish') {
      finish(true);
      reply({ ok: true });
    }
  });
  return async ({ course, title, files }, onEnd) => {
    if (transfer || !files.length || files.length > 100) throw Error();
    const key = crypto.randomUUID();
    transfer = { key, course, title, files, onEnd };
    try {
      if (!(await chrome.runtime.sendMessage({ kind: 'open', key }))?.ok) throw Error();
      setTimeout(() => {
        if (transfer?.key === key) finish(false);
      }, 90000);
    } catch (error) {
      transfer = null;
      throw error;
    }
  };
})();
