import gsap from 'gsap';
import type { CigaretteScene } from '../scene/CigaretteScene';
import { toPersianDigits } from '../lib/markdown';

const HOLD_DURATION_MS = 2000;
const RING_RADIUS = 54;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export class ExtinguishRitual {
  private readonly scene: CigaretteScene;
  private readonly btn: HTMLButtonElement;
  private readonly btnLabel: HTMLElement;
  private readonly hintEl: HTMLElement;
  private readonly ringEl: SVGCircleElement;
  private readonly activeView: HTMLElement;
  private readonly doneView: HTMLElement;
  private readonly reigniteBtn: HTMLButtonElement;

  private isHolding = false;
  private isCompleted = false;
  private progress = 0;
  private lastTimestamp = 0;
  private rafId: number | null = null;
  private readonly defaultHintText: string;

  constructor(scene: CigaretteScene) {
    this.scene = scene;

    this.btn = document.getElementById('extinguish-btn') as HTMLButtonElement;
    this.btnLabel = document.getElementById('extinguish-btn-label') as HTMLElement;
    this.hintEl = document.getElementById('extinguish-hint') as HTMLElement;
    this.ringEl = document.getElementById('extinguish-ring-progress') as unknown as SVGCircleElement;
    this.activeView = document.getElementById('finale-active') as HTMLElement;
    this.doneView = document.getElementById('finale-done') as HTMLElement;
    this.reigniteBtn = document.getElementById('reignite-btn') as HTMLButtonElement;

    // Touch screens have no Space key
    if (window.matchMedia('(pointer: coarse)').matches) {
      this.hintEl.textContent = '۲ ثانیه انگشتت رو روی دکمه نگه دار';
    }

    this.defaultHintText = this.hintEl.textContent?.trim() ?? '۲ ثانیه نگه دار';
    this.ringEl.style.strokeDasharray = String(RING_CIRCUMFERENCE);
    this.ringEl.style.strokeDashoffset = String(RING_CIRCUMFERENCE);

    this.bindEvents();
  }

  private bindEvents(): void {
    this.btn.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 && event.pointerType === 'mouse') return;
      event.preventDefault();
      this.startHold();
    });

    const stopPointer = () => this.endHold();
    this.btn.addEventListener('pointerup', stopPointer);
    this.btn.addEventListener('pointerleave', stopPointer);
    this.btn.addEventListener('pointercancel', stopPointer);
    window.addEventListener('pointerup', stopPointer);

    // Keyboard press-and-hold (Space or Enter)
    this.btn.addEventListener('keydown', (event) => {
      if ((event.code === 'Space' || event.code === 'Enter') && !event.repeat) {
        event.preventDefault();
        this.startHold();
      }
    });

    this.btn.addEventListener('keyup', (event) => {
      if (event.code === 'Space' || event.code === 'Enter') {
        event.preventDefault();
        this.endHold();
      }
    });

    this.btn.addEventListener('blur', () => this.endHold());
    this.btn.addEventListener('contextmenu', (event) => event.preventDefault());

    this.reigniteBtn.addEventListener('click', () => this.reignite());
  }

  private startHold(): void {
    if (this.isCompleted || this.isHolding) return;
    this.isHolding = true;
    this.btn.classList.add('is-holding');
    this.lastTimestamp = performance.now();
    this.ensureLoop();
  }

  private endHold(): void {
    if (!this.isHolding) return;
    this.isHolding = false;
    this.btn.classList.remove('is-holding');
    if (!this.isCompleted) {
      this.lastTimestamp = performance.now();
      this.ensureLoop();
    }
  }

  private ensureLoop(): void {
    if (this.rafId !== null) return;
    const step = (now: number) => {
      const dt = Math.min(now - this.lastTimestamp, 80);
      this.lastTimestamp = now;

      if (this.isHolding && !this.isCompleted) {
        this.progress = Math.min(1, this.progress + dt / HOLD_DURATION_MS);
      } else if (!this.isCompleted) {
        this.progress = Math.max(0, this.progress - dt / 460);
      }

      this.renderProgress();

      if (this.progress >= 1 && !this.isCompleted) {
        this.rafId = null;
        this.complete();
        return;
      }

      if (!this.isHolding && this.progress <= 0) {
        this.rafId = null;
        this.btnLabel.textContent = 'نگه دار';
        this.hintEl.textContent = this.defaultHintText;
        return;
      }

      this.rafId = window.requestAnimationFrame(step);
    };
    this.rafId = window.requestAnimationFrame(step);
  }

  private renderProgress(): void {
    const offset = RING_CIRCUMFERENCE * (1 - this.progress);
    this.ringEl.style.strokeDashoffset = String(offset);
    this.scene.setHoldProgress(this.progress);

    if (this.progress > 0.02) {
      const remainingSec = Math.max(0.1, ((1 - this.progress) * HOLD_DURATION_MS) / 1000);
      this.btnLabel.textContent = `${toPersianDigits(remainingSec.toFixed(1).replace('.', '/'))} ثانیه`;
      this.hintEl.textContent = 'همین‌طور نگه دار…';
    }
  }

  private complete(): void {
    this.isCompleted = true;
    this.isHolding = false;
    this.btn.classList.remove('is-holding');
    this.btn.disabled = true;

    this.scene.extinguish();
    document.documentElement.dataset.state = 'extinguished';

    gsap.to(this.activeView, {
      autoAlpha: 0,
      y: -14,
      duration: 0.55,
      ease: 'power2.inOut',
      onComplete: () => {
        this.activeView.hidden = true;
        this.doneView.hidden = false;
        gsap.fromTo(
          this.doneView,
          { autoAlpha: 0, y: 20 },
          { autoAlpha: 1, y: 0, duration: 1.0, ease: 'power3.out' }
        );
      },
    });
  }

  private reignite(): void {
    this.isCompleted = false;
    this.isHolding = false;
    this.progress = 0;
    this.btn.disabled = false;
    this.btnLabel.textContent = 'نگه دار';
    this.hintEl.textContent = this.defaultHintText;
    this.ringEl.style.strokeDashoffset = String(RING_CIRCUMFERENCE);

    delete document.documentElement.dataset.state;
    this.scene.reignite();

    gsap.to(this.doneView, {
      autoAlpha: 0,
      y: 12,
      duration: 0.4,
      ease: 'power2.in',
      onComplete: () => {
        this.doneView.hidden = true;
        this.activeView.hidden = false;
        gsap.fromTo(
          this.activeView,
          { autoAlpha: 0, y: -10 },
          { autoAlpha: 1, y: 0, duration: 0.65, ease: 'power2.out' }
        );
      },
    });
  }
}
