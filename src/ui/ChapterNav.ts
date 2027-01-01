import type { ChapterData } from '../lib/markdown';
import { toPersianDigits } from '../lib/markdown';

export interface ChapterNavOptions {
  chapters: ChapterData[];
  readingTimeLabel: string;
}

export class ChapterNav {
  private readonly chapters: ChapterData[];
  private readonly toggleBtn: HTMLButtonElement;
  private readonly activeLabel: HTMLElement;
  private readonly drawer: HTMLElement;
  private readonly backdrop: HTMLElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly listEl: HTMLOListElement;
  private readonly metaEl: HTMLElement;
  private readonly readingBadge: HTMLElement;
  private readonly linkEls: HTMLAnchorElement[] = [];

  private isOpen = false;
  private activeIndex = -1;

  constructor(options: ChapterNavOptions) {
    this.chapters = options.chapters;

    this.toggleBtn = document.getElementById('toc-toggle') as HTMLButtonElement;
    this.activeLabel = document.getElementById('toc-active-label') as HTMLElement;
    this.drawer = document.getElementById('toc-drawer') as HTMLElement;
    this.backdrop = document.getElementById('toc-backdrop') as HTMLElement;
    this.closeBtn = document.getElementById('toc-close') as HTMLButtonElement;
    this.listEl = document.getElementById('toc-list') as HTMLOListElement;
    this.metaEl = document.getElementById('toc-meta') as HTMLElement;
    this.readingBadge = document.getElementById('reading-time-badge') as HTMLElement;

    const totalFa = toPersianDigits(this.chapters.length);
    this.metaEl.textContent = `${totalFa} فصل · ${options.readingTimeLabel}`;
    this.readingBadge.textContent = options.readingTimeLabel;

    this.renderItems();
    this.bindEvents();
  }

  private renderItems(): void {
    const fragment = document.createDocumentFragment();
    for (const chapter of this.chapters) {
      const li = document.createElement('li');
      const link = document.createElement('a');
      link.href = `#${chapter.id}`;
      link.className = 'toc-link';
      link.dataset.index = String(chapter.index);

      const num = document.createElement('span');
      num.className = 'toc-num';
      num.textContent = chapter.numberFa;

      const label = document.createElement('span');
      label.textContent = chapter.title;

      link.append(num, label);
      link.addEventListener('click', (event) => {
        event.preventDefault();
        const target = document.getElementById(chapter.id);
        this.close();
        if (target) {
          target.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      });

      li.appendChild(link);
      fragment.appendChild(li);
      this.linkEls.push(link);
    }
    this.listEl.appendChild(fragment);
  }

  private bindEvents(): void {
    this.toggleBtn.addEventListener('click', () => {
      if (this.isOpen) {
        this.close();
      } else {
        this.open();
      }
    });

    this.closeBtn.addEventListener('click', () => this.close());
    this.backdrop.addEventListener('click', () => this.close());

    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && this.isOpen) {
        this.close();
        this.toggleBtn.focus();
      }
    });
  }

  public setActiveChapter(index: number): void {
    if (index === this.activeIndex) return;
    this.activeIndex = index;

    if (index < 0 || index >= this.chapters.length) {
      this.activeLabel.textContent = 'فهرست فصل‌ها';
    } else {
      const currentFa = toPersianDigits(index + 1);
      const totalFa = toPersianDigits(this.chapters.length);
      this.activeLabel.textContent = `فصل ${currentFa} از ${totalFa}`;
    }

    this.linkEls.forEach((el, i) => {
      el.classList.toggle('is-active', i === index);
      if (i === index) {
        el.setAttribute('aria-current', 'location');
      } else {
        el.removeAttribute('aria-current');
      }
    });
  }

  private open(): void {
    this.isOpen = true;
    this.backdrop.hidden = false;
    // Trigger CSS transition on next frame
    window.requestAnimationFrame(() => {
      this.backdrop.classList.add('is-open');
      this.drawer.classList.add('is-open');
    });
    this.toggleBtn.setAttribute('aria-expanded', 'true');
    this.drawer.setAttribute('aria-hidden', 'false');
    this.closeBtn.focus();
  }

  private close(): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.backdrop.classList.remove('is-open');
    this.drawer.classList.remove('is-open');
    this.toggleBtn.setAttribute('aria-expanded', 'false');
    this.drawer.setAttribute('aria-hidden', 'true');
    window.setTimeout(() => {
      if (!this.isOpen) {
        this.backdrop.hidden = true;
      }
    }, 300);
  }
}
