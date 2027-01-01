import { marked } from 'marked';
import rawGuide from '../content/guide.md?raw';

export interface ChapterData {
  id: string;
  index: number;
  numberFa: string;
  title: string;
  html: string;
}

export interface ParsedGuide {
  heroTitle: string;
  heroIntroHtml: string;
  chapters: ChapterData[];
  wordCount: number;
  readingMinutes: number;
  readingTimeLabel: string;
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];

export function toPersianDigits(value: number | string): string {
  return String(value).replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)] ?? digit);
}

function formatChapterNumber(index: number): string {
  return toPersianDigits(String(index + 1).padStart(2, '0'));
}

function stripHtmlComments(source: string): string {
  return source.replace(/<!--[\s\S]*?-->/g, '').trim();
}

function renderMarkdown(markdown: string): string {
  return marked.parse(markdown, {
    async: false,
    gfm: true,
    breaks: true,
  });
}

function countWords(text: string): number {
  const cleaned = text
    .replace(/[#>*_`~—•\-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return 0;
  return cleaned.split(' ').length;
}

export function parseGuide(): ParsedGuide {
  const cleanMd = stripHtmlComments(rawGuide);

  // Split opening hero block from chapters starting at the first level-2 heading
  const sections = cleanMd.split(/\n(?=##\s+)/);
  const heroBlock = sections.shift() ?? '';

  // Extract # H1 title
  const titleMatch = heroBlock.match(/^#\s+(.+)$/m);
  const heroTitle = titleMatch ? titleMatch[1].trim() : 'پُکِ آخر';

  // Everything after the # H1 becomes hero intro HTML (dot separator + opening lines)
  const heroBodyMd = titleMatch
    ? heroBlock.replace(titleMatch[0], '').trim()
    : heroBlock.trim();

  const heroIntroLines = heroBodyMd
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean);

  const heroIntroHtml = heroIntroLines
    .map((block) => {
      if (block === '•' || block === '*') {
        return `<div class="hero-dot" aria-hidden="true">•</div>`;
      }
      return `<div class="hero-opening">${renderMarkdown(block)}</div>`;
    })
    .join('\n');

  const chapters: ChapterData[] = sections
    .map((section, index) => {
      const headingMatch = section.match(/^##\s+(.+)$/m);
      const rawTitle = headingMatch ? headingMatch[1].trim() : `فصل ${toPersianDigits(index + 1)}`;
      const bodyMd = headingMatch
        ? section.replace(headingMatch[0], '').trim()
        : section.trim();

      return {
        id: `chapter-${index + 1}`,
        index,
        numberFa: formatChapterNumber(index),
        title: rawTitle,
        html: renderMarkdown(bodyMd),
      };
    })
    .filter((chapter) => chapter.title.length > 0);

  const wordCount = countWords(cleanMd);
  const readingMinutes = Math.max(1, Math.round(wordCount / 200));
  const readingTimeLabel = `حدود ${toPersianDigits(readingMinutes)} دقیقه مطالعه`;

  return {
    heroTitle,
    heroIntroHtml,
    chapters,
    wordCount,
    readingMinutes,
    readingTimeLabel,
  };
}
