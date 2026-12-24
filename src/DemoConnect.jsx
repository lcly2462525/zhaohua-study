import React, { useState } from 'react';
import { ArrowRight, BookOpen, UserRound } from 'lucide-react';
import { Button } from './components/ui/button';
import { demoChoices, demoCourse } from './lib/demo-courses';
import './demo-connect.css';

export default function DemoConnect({ onImport, onCancel }) {
  const [step, setStep] = useState('consent');
  const [selected, setSelected] = useState(demoChoices[0].id);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await onImport(demoCourse(selected));
    } catch {
      setError('示例课程暂时无法导入，请检查浏览器是否允许本地存储。');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="night-demo" aria-label="模拟校园授权">
      <header>
        <UserRound size={15} aria-hidden="true" />
        模拟校园授权 · 林舟（虚构学生）
      </header>
      {step === 'consent' && (
        <>
          <h2>允许夜读读取示例课程吗？</h2>
          <p>允许后可浏览示例课表，选择一门课导入大纲、课件、笔记和作业。之后可在课程中体验资料更新。</p>
          <p>全程在本机模拟，不会连接学校系统，也无需输入账号或密码。</p>
          <footer>
            <Button type="button" variant="ghost" onClick={() => setStep('denied')}>
              拒绝
            </Button>
            <Button type="button" onClick={() => setStep('choose')}>
              允许并选课 <ArrowRight />
            </Button>
          </footer>
        </>
      )}
      {step === 'denied' && (
        <>
          <h2 role="status">已拒绝模拟授权</h2>
          <p>没有导入任何示例资料。你仍可直接添加自己的课程。</p>
          <footer>
            <Button type="button" variant="ghost" onClick={onCancel}>
              返回添加课程
            </Button>
            <Button type="button" variant="outline" onClick={() => setStep('consent')}>
              重新授权
            </Button>
          </footer>
        </>
      )}
      {step === 'choose' && (
        <>
          <h2>选择一门示例课</h2>
          <fieldset disabled={busy}>
            <legend className="sr-only">示例课程</legend>
            {demoChoices.map((course) => (
              <label key={course.id}>
                <BookOpen size={18} aria-hidden="true" />
                <span>
                  {course.title} · {course.count} 份资料<small>{course.description}</small>
                </span>
                <input
                  type="radio"
                  name="demo-course"
                  checked={selected === course.id}
                  onChange={() => setSelected(course.id)}
                />
              </label>
            ))}
          </fieldset>
          {error && <p role="alert">{error}</p>}
          <footer>
            <Button type="button" variant="ghost" disabled={busy} onClick={onCancel}>
              取消
            </Button>
            <Button type="button" disabled={busy} onClick={confirm}>
              {busy ? '正在导入…' : '导入示例课程'} <ArrowRight />
            </Button>
          </footer>
        </>
      )}
    </section>
  );
}
