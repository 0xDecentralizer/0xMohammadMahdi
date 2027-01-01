export class ShareFooter {
  private readonly button: HTMLButtonElement;
  private readonly label: HTMLElement;
  private readonly defaultLabel: string;
  private resetTimer: number | null = null;

  constructor() {
    this.button = document.getElementById('share-btn') as HTMLButtonElement;
    this.label = document.getElementById('share-btn-label') as HTMLElement;
    this.defaultLabel = this.label.textContent?.trim() ?? 'ارسال برای یک دوست';

    this.button.addEventListener('click', () => {
      void this.handleCopy();
    });
  }

  private async handleCopy(): Promise<void> {
    const url = window.location.href.split('#')[0];

    // On phones, open the native share sheet so the link can go straight to a friend
    if (navigator.share && window.matchMedia('(pointer: coarse)').matches) {
      try {
        await navigator.share({ title: document.title, url });
        return;
      } catch (error) {
        if ((error as DOMException).name === 'AbortError') return;
      }
    }
    let copied = false;

    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(url);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (!copied) {
      copied = this.fallbackCopy(url);
    }

    if (copied) {
      this.button.classList.add('is-copied');
      this.label.textContent = 'لینک کپی شد ✓';
      if (this.resetTimer !== null) {
        window.clearTimeout(this.resetTimer);
      }
      this.resetTimer = window.setTimeout(() => {
        this.button.classList.remove('is-copied');
        this.label.textContent = this.defaultLabel;
        this.resetTimer = null;
      }, 2500);
    }
  }

  private fallbackCopy(text: string): boolean {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    let ok = false;
    try {
      ok = document.execCommand('copy');
    } catch {
      ok = false;
    }
    textarea.remove();
    return ok;
  }
}
