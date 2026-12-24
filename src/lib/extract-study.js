// Local excerpts only. Each candidate keeps its page, without persisting the whole page.
const assessment =
  /考核|期[中末]|平时|成绩|随堂|出勤|签到|作业|实验|测验|项目|论文|答辩|汇报|课堂表现|参与度|考试|报告|小组展示|\b(?:grading|grades?|attendance|participation|exams?|midterms?|finals?|homework|assignments?|quizzes|quiz|projects?|assessment|presentations?|essays?)\b/i;
const due =
  /考试|测验|期[中末]|截止|交付|提交|上交|交卷|交作业|答辩|汇报|随堂考|考核|展示|\b(?:ddl|due|deadline|exam(?:ination)?s?|midterms?|finals?|submission|submit|presentation)\b/i;
const weight = /(?<![\d.])(?:100|\d{1,2}(?:\.\d+)?)\s*[%％]/;
const datePattern = /(?<!\d)((?:19|20)\d{2})\s*(?:年|[./-])\s*(\d{1,2})\s*(?:月|[./-])\s*(\d{1,2})(?!\d)/g;
const noise =
  /^(?:(?:第\s*)?\d+(?:\s*[/／]\s*\d+)?\s*页?|page\s*\d+(?:\s*of\s*\d+)?|目录|参考文献|谢谢(?:大家)?|contents|references|thank you[!.]?|https?:\/\/\S+)$|©|版权所有|all rights reserved|\.{4,}\s*\d+$/i;
const admin =
  /^(?:课程|教学)?(?:大纲|公告|简介|信息|考核|成绩|通知|安排|日历|考评|评分|考试|考查|作业要求)|^(?:syllabus|grading|assessment|schedule|announcements)\b/i;

function linesOf(text) {
  let fence = '';
  return text.split(/\r\n?|\n/).flatMap((raw) => {
    const code = raw.trim().match(/^(```|~~~)/);
    if (code) {
      if (!fence || fence === code[1]) fence = fence ? '' : code[1];
      return [];
    }
    if (fence) return [];
    const line = raw
      // Keep recording clocks in the source, not in the concept titles.
      .replace(/^\s*\[(?:\d{2}:)?\d{2}:[0-5]\d\]\s*/, '')
      .replace(/!?\[([^\]]*)\]\([^)]+\)/g, '$1')
      .replace(/^\s*(?:>\s*|[-*+•●▪]\s+)+/, '')
      .replace(/\*\*|`/g, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (!line || noise.test(line) || !/[\p{L}\d]/u.test(line)) return [];
    return line
      .split(/(?<=[。！？])|(?<=[a-zA-Z][.!?])\s+(?=[A-Z])/)
      .map((s) => s.trim())
      .filter(Boolean);
  });
}

function excerpt(text, at = 0) {
  const start = Math.max(0, at - 48);
  return (start ? '…' : '') + text.slice(start, start + 140) + (start + 140 < text.length ? '…' : '');
}

function calendarDate(match) {
  const [, year, month, day] = match.map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day
    ? date.toISOString().slice(0, 10)
    : null;
}

function heading(line, topic) {
  const title = line
    .replace(/^#{1,6}\s*/, '')
    .replace(/[：:]$/, '')
    .trim();
  if (title.length < 2 || title.length > 52 || admin.test(title)) return '';
  if (
    line.startsWith('#') ||
    /^(?:第.{1,9}[章节讲]|[一二三四五六七八九十]+、|\d+(?:\.\d+)*[.、 ]|chapter |lecture )/i.test(line)
  )
    return title;
  // Short slide fragments often omit punctuation. Don't treat their bodies as headings.
  if (/是指|定义为|是|指的是|\s(?:is|are|means|refers to)\s/i.test(title)) return '';
  if (topic && title.length >= 9) return '';
  return title.length <= 30 && !/[，。！？,.!?；;：:=]/.test(title) ? title : '';
}

function concept(line, topic, page) {
  if (line.length < 8 || admin.test(line) || !/[\p{L}]{2}/u.test(line)) return;
  const def = line.match(
    /^(.{2,46}?)(?:[：:]\s*|(?:是指|指的是|定义为|称为|指(?!数|标|南|针|令|导)|是)(?!否)|\s+(?:is|are|means|refers to)\s+)(.{5,})/i,
  );
  const term = def?.[1].trim();
  if (term && !/[，。；,;!?？]/.test(term) && !/^这|^它|^我们|^老师|^(?:this|there|it)$/i.test(term)) {
    return { title: term, quote: excerpt(line), page, question: '根据原文，如何解释「' + term + '」？' };
  }
  if (topic)
    return {
      title: topic,
      quote: excerpt(line),
      page,
      question: '原文在「' + topic + '」中说明了什么？请用自己的话复述。',
    };
  // With no reliable term, prompt recall by completing a literal sentence.
  if (line.length >= 18 && /^[\p{L}]/u.test(line) && /[。.!！]$/.test(line) && !due.test(line)) {
    const fragment = line.slice(0, Math.min(24, Math.floor(line.length / 2))).trim();
    return {
      title: fragment + '…',
      quote: excerpt(line),
      page,
      question: '根据原文补全这句话「' + fragment + '…」',
    };
  }
}

export function extractStudy(pages) {
  const concepts = [],
    assessments = [],
    dates = [];
  const seen = new Set(),
    weights = new Set(),
    days = new Set();
  for (const { page, text } of pages) {
    if (typeof text !== 'string' || !text.trim()) continue;
    const lines = linesOf(text);
    let topic = '';
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i],
        previous = lines[i - 1] || '';
      // PDF tables sometimes put a label and its value on adjacent lines.
      const context =
        /^\d/.test(line) &&
        previous.length <= 36 &&
        previous &&
        !/[。！？.!?]$/.test(previous) &&
        !assessment.test(line) &&
        !due.test(line)
          ? previous + ' ' + line
          : line;
      const ratio = context.match(weight);
      const grading = ratio && assessment.test(context) && weight.test(line);
      if (grading && assessments.length < 16) {
        const evidence = excerpt(context, ratio.index);
        if (!weights.has(evidence)) {
          assessments.push({ text: evidence, page });
          weights.add(evidence);
        }
      }
      const scheduled = due.test(context) && line.search(datePattern) >= 0;
      if (scheduled) {
        for (const match of line.matchAll(datePattern)) {
          const date = calendarDate(match);
          const evidence = excerpt(context, context.length - line.length + match.index);
          if (!date || days.has(date + evidence) || dates.length >= 16) continue;
          dates.push({ text: evidence, date, page });
          days.add(date + evidence);
        }
      }
      if (grading || scheduled || admin.test(line.replace(/^#+\s*/, ''))) {
        topic = '';
        continue;
      }
      if (concepts.length >= 24 || noise.test(line)) continue;
      const label = heading(line, topic);
      if (label && (!/[。！？.!?]$/.test(line) || line.startsWith('#'))) {
        topic = label;
        continue;
      }
      const item = concept(line, topic, page);
      if (!item) continue;
      const key = item.title.toLowerCase().replace(/\s/g, '');
      if (!seen.has(key)) {
        concepts.push(item);
        seen.add(key);
      }
    }
  }
  return { concepts, assessments, dates };
}
