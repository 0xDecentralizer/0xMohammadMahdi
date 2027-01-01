// Local self-hosted Persian literary typography (zero external CDN requests)
import '@fontsource/gulzar/400.css';
import '@fontsource/amiri/400.css';
import '@fontsource/amiri/700.css';
import '@fontsource-variable/vazirmatn';
import './styles/main.css';

import { parseGuide } from './lib/markdown';
import { CigaretteScene } from './scene/CigaretteScene';
import { ChapterNav } from './ui/ChapterNav';
import { ExtinguishRitual } from './ui/ExtinguishRitual';
import { ShareFooter } from './ui/ShareFooter';
import { initScrollMotion } from './ui/ScrollMotion';
import { initThemeToggle } from './lib/theme';

function hydrateArticle(): ReturnType<typeof parseGuide> {
  const guide = parseGuide();

  const heroTitleEl = document.getElementById('hero-title');
  const heroIntroEl = document.getElementById('hero-intro');
  const articleRoot = document.getElementById('article-root');

  if (heroTitleEl) {
    heroTitleEl.textContent = guide.heroTitle;
  }

  if (heroIntroEl) {
    heroIntroEl.innerHTML = guide.heroIntroHtml;
  }

  if (articleRoot) {
    const fragment = document.createDocumentFragment();

    for (const chapter of guide.chapters) {
      const section = document.createElement('section');
      section.className = 'chapter';
      section.id = chapter.id;

      const header = document.createElement('header');
      header.className = 'chapter-header reveal-item';

      const label = document.createElement('div');
      label.className = 'chapter-label';
      label.innerHTML = `
        <span class="chapter-label-num">${chapter.numberFa}</span>
        <span class="chapter-label-line" aria-hidden="true"></span>
      `;

      const title = document.createElement('h2');
      title.className = 'chapter-title';
      title.textContent = chapter.title;

      header.append(label, title);

      const body = document.createElement('div');
      body.className = 'chapter-body';
      body.innerHTML = chapter.html;

      // Mark top-level editorial blocks for restrained scroll reveal
      Array.from(body.children).forEach((child) => {
        child.classList.add('reveal-item');
      });

      section.append(header, body);
      fragment.appendChild(section);
    }

    articleRoot.appendChild(fragment);

    // The signature lives in index.html; move it after the last chapter
    const author = document.getElementById('author');
    if (author) articleRoot.appendChild(author);
  }

  return guide;
}

function bootstrap(): void {
  const guide = hydrateArticle();

  const canvas = document.getElementById('scene-canvas') as HTMLCanvasElement;
  const scene = new CigaretteScene(canvas);
  initThemeToggle('theme-toggle', (mode) => scene.setTheme(mode === 'light'));

  const chapterNav = new ChapterNav({
    chapters: guide.chapters,
    readingTimeLabel: guide.readingTimeLabel,
  });

  new ExtinguishRitual(scene);
  new ShareFooter();

  initScrollMotion({
    scene,
    onActiveChapterChange: (index) => chapterNav.setActiveChapter(index),
  });

  // Smooth scroll from hero cue
  const scrollCue = document.getElementById('scroll-cue');
  scrollCue?.addEventListener('click', (event) => {
    event.preventDefault();
    const firstSection = document.getElementById('article-root');
    firstSection?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // Smooth scroll back to top from footer
  const backToTopBtn = document.getElementById('back-to-top-btn');
  backToTopBtn?.addEventListener('click', () => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  });
}

bootstrap();
