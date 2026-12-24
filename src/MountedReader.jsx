import TranscriptReader from './TranscriptReader';
import React, { useEffect, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { PDFView } from './private-assets';
import { Button } from './components/ui/button';
import { useAccount } from './account';
import { limit, readable } from './lib/mounts';
import { readSource, webLink } from './lib/index-course';

function Markdown({ content }) {
  const [html, setHtml] = useState('');
  useEffect(() => {
    let current = true;
    import('markdown-it')
      .then(({ default: MarkdownIt }) => {
        // Render local text only. No external images, embedded HTML or active links.
        if (current)
          setHtml(
            new MarkdownIt({ html: false, breaks: true, maxNesting: 16 })
              .disable(['image', 'link', 'autolink'])
              .render(content),
          );
      })
      .catch(() => {});
    return () => {
      current = false;
    };
  }, [content]);
  return html ? (
    <div className="fv-rich linked-note" dangerouslySetInnerHTML={{ __html: html }} />
  ) : (
    <div className="mount-text">{content}</div>
  );
}

export default function Reader({ course, book, back, cache, page, quote, backLabel }) {
  const { session } = useAccount();
  const [result, setResult] = useState(null),
    [attempt, setAttempt] = useState(0);
  const blocked = !book || book.locked || book.size > limit || !readable.includes(book.format);
  useEffect(() => {
    if (blocked) return;
    const controller = new AbortController();
    let url;
    async function load() {
      setResult(null);
      if (course.root && (await course.root.queryPermission({ mode: 'read' })) !== 'granted') {
        setResult({ permission: true });
        return;
      }
      const hit = cache.current;
      const value =
        course.source && hit?.id === book.id && hit.expires > Date.now()
          ? hit.value
          : await readSource(course, book, session?.token, controller.signal);
      if (course.source && !controller.signal.aborted && value !== hit?.value)
        cache.current = { id: book.id, value, expires: Date.now() + 60000 };
      if (controller.signal.aborted) return;
      if (value instanceof Blob) {
        if ((await value.slice(0, 5).text()) !== '%PDF-') throw Error('PDF 格式无效');
        if (controller.signal.aborted) return;
        url = URL.createObjectURL(value);
        setResult({ url });
      } else if (value.needsPdf && book.file) {
        url = URL.createObjectURL(book.file.slice(0, book.file.size, 'application/octet-stream'));
        setResult({ ...value, original: url });
      } else setResult(value);
    }
    load().catch((e) => {
      if (!controller.signal.aborted) setResult({ error: e.message });
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [attempt, book, course, session?.token]);
  async function renew() {
    try {
      if ((await course.root.requestPermission({ mode: 'read' })) === 'granted') setAttempt((x) => x + 1);
      else setResult({ error: '未获得文件夹访问权限。' });
    } catch {
      setResult({ error: '目录权限不可用，请重新选择文件夹。' });
    }
  }
  const content = result?.content;
  return (
    <article className="reader">
      <a className="more" href={back}>
        <ArrowLeft size={15} />
        {backLabel}
      </a>
      <h1>{book?.label || '文件已不在目录中'}</h1>
      {quote && <blockquote className="source-quote">{quote}</blockquote>}
      {page > 0 && book?.format === 'pdf' && <p>原件第 {page} 页</p>}
      {book && course.source && (
        <a
          className="school-source"
          target="_blank"
          rel="noreferrer"
          href={'https://oc.sjtu.edu.cn/courses/' + course.source + '/files/' + book.id}
        >
          核对 Canvas 原件 ↗
        </a>
      )}
      {book?.href ? (
        <a className="school-source" href={webLink(book.href)} target="_blank" rel="noopener noreferrer">
          打开外部资料 · {new URL(book.href).hostname} ↗
        </a>
      ) : !book ? null : blocked ? (
        <p>
          {book?.locked
            ? '课程暂未开放此文件。'
            : book?.size > limit
              ? '文件超过 25 MB，请打开原件。'
              : '此文件暂不支持站内预览。'}
        </p>
      ) : !result ? (
        <p role="status">正在打开这一份资料…</p>
      ) : result.permission ? (
        <Button onClick={renew}>重新允许访问文件夹</Button>
      ) : result.error ? (
        <p role="alert">
          {result.error} <Button onClick={() => setAttempt((x) => x + 1)}>重试</Button>
        </p>
      ) : result.url ? (
        <PDFView url={result.url} page={page} name={book.label} />
      ) : result.needsPdf ? (
        <section className="mount-options">
          <h2>这份文件尚无原排版预览</h2>
          {result.original ? (
            <a className="school-source" href={result.original} download={book.file.name}>
              下载 {book.format.toUpperCase()} 原件
            </a>
          ) : (
            <p>可在 Canvas 打开原件。</p>
          )}
          <p>也可以将原件导出为 PDF 后在这里预览。文件不会上传。</p>
          <CompanionPDF />
        </section>
      ) : book.format === 'txt' && content ? (
        <TranscriptReader content={content} quote={quote} />
      ) : book.format === 'md' && content && content.length < 600000 ? (
        <Markdown content={content} />
      ) : (
        <div className="mount-text">{content || '暂无文字。'}</div>
      )}
    </article>
  );
}

function CompanionPDF() {
  const [file, setFile] = useState(null);
  const [url, setUrl] = useState('');
  useEffect(() => {
    if (!file) return;
    const src = URL.createObjectURL(file);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [file]);
  return (
    <>
      <label className="more">
        选择 PDF 预览
        <input
          type="file"
          accept="application/pdf"
          onChange={async (e) => {
            const next = e.target.files[0];
            if (next && (await next.slice(0, 5).text()) === '%PDF-') setFile(next);
          }}
        />
      </label>
      {url && <PDFView name={file.name} url={url} />}
    </>
  );
}
