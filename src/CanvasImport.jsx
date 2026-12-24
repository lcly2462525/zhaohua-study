import React, { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Download, FolderInput } from 'lucide-react';
import { Button } from './components/ui/button';
import ReadingSelect from './components/ui/reading-select';
import { copyFiles } from './lib/index-course';

const expired = '本次传送已失效。请回到 Canvas 文件页重新勾选并发送，或在下方选择已下载的文件。';

// Only the new tab opened by the extension has a short-lived transfer ticket.
// Receiving bytes does not write anything to IndexedDB. The preview has its own save step.
function useDelivery(ticket, accept) {
  const [progress, setProgress] = useState(ticket !== null ? '正在连接 Canvas 文件页…' : '');
  const [failure, setFailure] = useState('');
  useEffect(() => {
    if (ticket === null) return;
    let retry, timeout;
    function stop() {
      clearInterval(retry);
      clearTimeout(timeout);
      window.removeEventListener('message', receive);
    }
    function fail() {
      stop();
      setProgress('');
      setFailure(expired);
    }
    function receive(e) {
      const m = e.data;
      if (
        e.source !== window ||
        e.origin !== location.origin ||
        m?.channel !== 'night-files' ||
        m.ticket !== ticket
      )
        return;
      clearInterval(retry);
      if (m.kind === 'progress') {
        if (!Number.isInteger(m.count) || !Number.isInteger(m.total)) return fail();
        clearTimeout(timeout);
        timeout = setTimeout(fail, 90000);
        setProgress('正在接收第 ' + m.count + ' / ' + m.total + ' 份资料，请保留 Canvas 标签页。');
        return;
      }
      if (
        m.kind !== 'files' ||
        !/^\d{1,15}$/.test(m.course) ||
        typeof m.title !== 'string' ||
        !Array.isArray(m.files) ||
        !m.files.length ||
        m.files.length > 100 ||
        !m.files.every((f) => f instanceof File && /\.(pdf|md|txt|docx|pptx)$/i.test(f.name))
      )
        return fail();
      stop();
      setProgress('');
      accept.current(m.files, m.course, m.title);
    }
    if (!/^[0-9a-f-]{36}$/.test(ticket)) return fail();
    const ready = () => window.postMessage({ channel: 'night-ready', ticket }, location.origin);
    window.addEventListener('message', receive);
    retry = setInterval(ready, 400);
    timeout = setTimeout(fail, 12000);
    ready();
    return stop;
  }, [ticket, accept]);
  return { progress, failure };
}

export default function CanvasImport({ ticket, list, onPreview }) {
  const [batch, setBatch] = useState(null);
  const [target, setTarget] = useState('new');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hover, setHover] = useState(false);
  const accept = useRef();
  const { progress, failure } = useDelivery(ticket, accept);
  const eligible = list.filter((c) => !c.root && !c.source && !c.demo);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  accept.current = async function acceptFiles(input, course, name) {
    if (!input.length || busy) return;
    setBusy(true);
    setError('');
    try {
      const { files, skipped } = await (await import('./lib/zip-import')).unpackFiles(input);
      const zipName = input.length === 1 && /\.zip$/i.test(input[0].name) ? input[0].name.slice(0, -4) : '';
      // Canvas gives unrelated courses the same export name. Ask for a real title instead.
      const title = name || (/^course_files_export(?:\s*\(\d+\))?$/i.test(zipName) ? '' : zipName);
      const match = course && eligible.find((c) => c.canvasWebId === course);
      setTarget(match?.id || 'new');
      setBatch({ files, skipped, course, title: title.trim().slice(0, 120) });
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  async function review() {
    setBusy(true);
    setError('');
    try {
      const prior = eligible.find((c) => c.id === target);
      const { books, duplicates } = await copyFiles(prior?.books || [], batch.files);
      if (!mounted.current) return;
      if (duplicates === batch.files.length) {
        setError('所选文件与这门课中的原件完全相同，无需重复导入。');
        return;
      }
      onPreview(
        {
          ...(prior || { id: crypto.randomUUID(), title: batch.title, fromCanvasFiles: true }),
          canvasWebId: prior?.canvasWebId || batch.course,
          books,
        },
        duplicates ? '已跳过 ' + duplicates + ' 份内容相同的文件。' : '',
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  const targets = eligible.filter((c) => !batch?.course || !c.canvasWebId || c.canvasWebId === batch.course);
  return (
    <section className="canvas-in">
      <div className="page-title">
        <div>
          <p>我的课程 · 仅此浏览器</p>
          <h1>从 Canvas 导入</h1>
        </div>
      </div>
      {progress && <p role="status">{progress}</p>}
      {busy && <p role="status">正在核对文件，请稍候…</p>}
      {error && <p role="alert">{error}</p>}
      {!batch && failure && <p role="alert">{failure}</p>}
      {batch ? (
        <div className="canvas-batch">
          <h2>
            {batch.title || '待导入资料'} · {batch.files.length} 份
          </h2>
          <ul>
            {batch.files.map((f, i) => (
              <li key={i}>{f.sourcePath || f.name}</li>
            ))}
          </ul>
          {batch.skipped > 0 && <p>已跳过 {batch.skipped} 份隐藏、空白、超限或格式不支持的文件。</p>}
          {targets.length > 0 && (
            <div className="mount-actions">
              <span>添加到</span>
              <ReadingSelect
                label="目标课程"
                value={target}
                onValueChange={setTarget}
                disabled={busy}
                options={[['new', '新建课程'], ...targets.map((c) => [c.id, c.title])]}
              />
            </div>
          )}
          <p>下一步可填写课程名、调整分类和移除文件。确认后才在此浏览器保存副本。</p>
          <div className="mount-actions">
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() => {
                if (ticket !== null) location.replace('#mount?canvas=1');
                else {
                  setBatch(null);
                  setError('');
                }
              }}
            >
              重新选择
            </Button>
            <Button disabled={busy} onClick={review}>
              下一步，核对目录
            </Button>
          </div>
        </div>
      ) : (
        !progress && (
          <>
            <p>
              在{' '}
              <a className="more" href="https://oc.sjtu.edu.cn/courses" target="_blank" rel="noreferrer">
                交大 Canvas <ArrowUpRight size={14} />
              </a>{' '}
              打开课程「文件」，选中资料后点「下载」。多选时按住 ⌘（Windows 用
              Ctrl）再点下一份。无需向夜读提供校园账号。
            </p>
            <label
              className="canvas-drop"
              data-hover={hover}
              onDragOver={(e) => {
                e.preventDefault();
                setHover(true);
              }}
              onDragLeave={() => setHover(false)}
              onDrop={(e) => {
                e.preventDefault();
                setHover(false);
                accept.current([...e.dataTransfer.files]);
              }}
            >
              <FolderInput size={27} strokeWidth={1.45} />
              <strong>选择文件或拖入 ZIP</strong>
              <span>使用 Canvas 下载的压缩包，无需解压</span>
              <input
                type="file"
                multiple
                disabled={busy}
                accept=".zip,.pdf,.md,.txt,.docx,.pptx"
                onChange={(e) => {
                  accept.current([...e.target.files]);
                  e.target.value = '';
                }}
              />
            </label>
            <small>
              PDF、Markdown、TXT 可站内阅读，DOCX 和 PPTX 保留原件。单份最多 25 MB，每批最多 100
              MB。文件仅保存在此浏览器，清除网站数据会移除副本。
            </small>
            <div className="mount-options">
              <h2>直接从文件页发送</h2>
              <p>
                经常更新课件时，可在桌面 Chrome 安装一次夜读扩展。之后在 Canvas
                勾选文件，点「导入夜读」，确认发送即可。
              </p>
              <a className="more" href="./assets/night-canvas.zip" download>
                <Download size={16} />
                下载夜读扩展 · ZIP
              </a>
              <ol>
                <li>
                  解压扩展包，在 Chrome 地址栏输入 <code>chrome://extensions</code>。
                </li>
                <li>打开「开发者模式」，点击「加载已解压的扩展程序」，选中含 manifest.json 的文件夹。</li>
                <li>刷新 Canvas 课程文件页。保持原页开启，在夜读新标签页核对文件并保存。</li>
              </ol>
              <small>
                扩展只在交大 Canvas 课程文件页和夜读公开站运行。发送时需要你已在 Canvas 登录。它不会读取登录
                Cookie，也不会把课件上传到 GitHub。
              </small>
            </div>
          </>
        )
      )}
    </section>
  );
}
