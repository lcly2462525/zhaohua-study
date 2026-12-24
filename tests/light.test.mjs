import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';

test('轻量模式仅跳过可替代的原件，损坏的预览不能替代原件', () => {
  const result = spawnSync('python3', ['-c', `
import runpy, tempfile
from pathlib import Path
needs = runpy.run_path('cloudflare/prepare-library.py')['needs_original']
with tempfile.TemporaryDirectory() as tmp:
    root = Path(tmp)
    item = dict(archive='missing.pptx', detail='body.json', preview='view.pdf')
    assert needs(item, False, root)
    assert needs(dict(item, preview=None), True, root)
    assert needs(dict(item, archive='only.docx'), True, root)
    (root / 'view.pdf').write_bytes(b'%PDF-truncated')
    try:
        needs(item, True, root)
    except ValueError:
        pass
    else:
        raise AssertionError('truncated PDF')
    (root / 'view.pdf').write_bytes(b'%PDF-1.7 %%EOF')
    assert not needs(item, True, root)
`], {encoding:'utf8'});
  assert.equal(result.status, 0, result.stderr);
});
