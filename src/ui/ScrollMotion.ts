import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import type { CigaretteScene, CigaretteTargetState } from '../scene/CigaretteScene';

gsap.registerPlugin(ScrollTrigger);

export interface ScrollMotionOptions {
  scene: CigaretteScene;
  onActiveChapterChange: (index: number) => void;
}

interface LayoutBounds {
  heroEnd: number;
  articleStart: number;
  articleEnd: number;
  finaleCenter: number;
  maxScroll: number;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpPose(
  a: CigaretteTargetState,
  b: CigaretteTargetState,
  t: number
): CigaretteTargetState {
  return {
    x: lerp(a.x, b.x, t),
    y: lerp(a.y, b.y, t),
    z: lerp(a.z, b.z, t),
    rotX: lerp(a.rotX, b.rotX, t),
    rotY: lerp(a.rotY, b.rotY, t),
    rotZ: lerp(a.rotZ, b.rotZ, t),
    scale: lerp(a.scale, b.scale, t),
    burnProgress: lerp(a.burnProgress, b.burnProgress, t),
    emberIntensity: lerp(a.emberIntensity, b.emberIntensity, t),
    smokeAlpha: lerp(a.smokeAlpha, b.smokeAlpha, t),
  };
}

export function initScrollMotion(options: ScrollMotionOptions): gsap.MatchMedia {
  const { scene, onActiveChapterChange } = options;

  const progressBar = document.getElementById('reading-progress') as HTMLElement;
  const progressTip = document.getElementById('reading-progress-tip') as HTMLElement;
  const headerEl = document.getElementById('site-header') as HTMLElement | null;
  const heroEl = document.getElementById('hero') as HTMLElement;
  const articleEl = document.getElementById('article-root') as HTMLElement;
  const finaleEl = document.getElementById('finale') as HTMLElement;
  const docRoot = document.documentElement;

  const computeDesktopPoses = (): Record<'hero' | 'readStart' | 'readEnd' | 'finale', CigaretteTargetState> => {
    const aspect = window.innerWidth / Math.max(window.innerHeight, 1);
    const halfWorldWidth = Math.tan((38 * Math.PI) / 360) * 9.6 * aspect;
    const edgeLeftX = -Math.max(3.65, halfWorldWidth * 0.8);

    return {
      hero: {
        x: -2.08,
        y: -0.46,
        z: 0,
        rotX: 0.12,
        rotY: -0.22,
        rotZ: -0.34,
        scale: 0.94,
        burnProgress: 0.05,
        emberIntensity: 1.0,
        smokeAlpha: 0.86,
      },
      readStart: {
        x: edgeLeftX,
        y: -0.36,
        z: -1.1,
        rotX: 0.14,
        rotY: 0.15,
        rotZ: -0.1,
        scale: 0.7,
        burnProgress: 0.08,
        emberIntensity: 0.65,
        smokeAlpha: 0.44,
      },
      readEnd: {
        x: edgeLeftX,
        y: -0.04,
        z: -1.1,
        rotX: 0.12,
        rotY: 1.92,
        rotZ: -0.12,
        scale: 0.7,
        burnProgress: 0.78,
        emberIntensity: 0.62,
        smokeAlpha: 0.42,
      },
      finale: {
        x: 0.62,
        y: 1.72,
        z: 0.25,
        rotX: 0.08,
        rotY: 2.15,
        rotZ: -1.04,
        scale: 0.86,
        burnProgress: 0.82,
        emberIntensity: 0.92,
        smokeAlpha: 0.78,
      },
    };
  };

  const mobilePoses: Record<'hero' | 'readStart' | 'readEnd' | 'finale', CigaretteTargetState> = {
    hero: {
      x: 0,
      y: 1.75,
      z: -0.4,
      rotX: 0.1,
      rotY: -0.18,
      rotZ: -1.12,
      scale: 0.68,
      burnProgress: 0.05,
      emberIntensity: 0.95,
      smokeAlpha: 0.68,
    },
    readStart: {
      x: 0,
      y: 3.4,
      z: -0.8,
      rotX: 0.12,
      rotY: 0.2,
      rotZ: -1.12,
      scale: 0.62,
      burnProgress: 0.08,
      emberIntensity: 0.0,
      smokeAlpha: 0.0,
    },
    readEnd: {
      x: 0,
      y: 3.4,
      z: -0.8,
      rotX: 0.1,
      rotY: 1.7,
      rotZ: -1.05,
      scale: 0.66,
      burnProgress: 0.78,
      emberIntensity: 0.0,
      smokeAlpha: 0.0,
    },
    finale: {
      x: 0.54,
      y: 1.66,
      z: 0.1,
      rotX: 0.08,
      rotY: 2.08,
      rotZ: -1.05,
      scale: 0.72,
      burnProgress: 0.82,
      emberIntensity: 0.92,
      smokeAlpha: 0.74,
    },
  };

  const measureBounds = (): LayoutBounds => {
    const vh = window.innerHeight;
    const heroRect = heroEl.getBoundingClientRect();
    const articleRect = articleEl.getBoundingClientRect();
    const finaleRect = finaleEl.getBoundingClientRect();
    const sy = window.scrollY;

    const heroEnd = Math.max(200, heroRect.bottom + sy - vh * 0.65);
    const articleStart = Math.max(heroEnd + 100, articleRect.top + sy - vh * 0.25);
    const articleEnd = Math.max(articleStart + 300, articleRect.bottom + sy - vh * 0.95);
    const finaleCenter = Math.max(articleEnd + 120, finaleRect.top + sy - vh * 0.06);
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);

    return { heroEnd, articleStart, articleEnd, finaleCenter, maxScroll };
  };

  const mm = gsap.matchMedia();

  mm.add(
    {
      isDesktop: '(min-width: 1024px)',
      isMobile: '(max-width: 1023px)',
      reduceMotion: '(prefers-reduced-motion: reduce)',
    },
    (context) => {
      const { isDesktop, reduceMotion } = context.conditions ?? {
        isDesktop: true,
        isMobile: false,
        reduceMotion: false,
      };
      let poses = isDesktop ? computeDesktopPoses() : mobilePoses;
      let desktopReadOpacity = window.innerWidth >= 1340 ? 0.42 : 0.2;
      let bounds = measureBounds();

      const updateSceneFromScroll = (scrollY: number) => {
        // 0. Solid frosted header once scrolled past top
        headerEl?.classList.toggle('is-scrolled', scrollY > 24);

        // 1. Update top ember progress rail strictly via compositor transform
        const totalProgress = clamp01(scrollY / bounds.maxScroll);
        gsap.set(progressBar, { scaleX: totalProgress });
        const tipX = -totalProgress * window.innerWidth;
        gsap.set(progressTip, {
          x: tipX,
          opacity: totalProgress > 0.015 && totalProgress < 0.995 ? 1 : 0,
        });

        // 2. Deterministic 3-phase 3D choreography based on current scrollY
        let targetPose: CigaretteTargetState;
        let canvasOpacity = 1;

        if (scrollY <= bounds.articleStart) {
          const t = smoothstep(scrollY / Math.max(1, bounds.articleStart));
          targetPose = lerpPose(poses.hero, poses.readStart, t);
          canvasOpacity = isDesktop ? lerp(1, desktopReadOpacity, t) : lerp(0.95, 0, t);
        } else if (scrollY <= bounds.articleEnd) {
          const t = clamp01(
            (scrollY - bounds.articleStart) / Math.max(1, bounds.articleEnd - bounds.articleStart)
          );
          targetPose = lerpPose(poses.readStart, poses.readEnd, t);
          canvasOpacity = isDesktop ? desktopReadOpacity : 0;
        } else {
          const t = smoothstep(
            (scrollY - bounds.articleEnd) / Math.max(1, bounds.finaleCenter - bounds.articleEnd)
          );
          targetPose = lerpPose(poses.readEnd, poses.finale, t);
          canvasOpacity = isDesktop ? lerp(desktopReadOpacity, 1, t) : lerp(0, 1, t);

          // Past the finale, move the cigarette up with the page so it never covers the text.
          // 6.61 = visible world height at camera distance 9.6 with a 38° field of view.
          const overscroll = Math.max(0, scrollY - bounds.finaleCenter) / Math.max(1, window.innerHeight);
          targetPose = { ...targetPose, y: targetPose.y + overscroll * 6.61 };
        }

        scene.setTargetState(targetPose);
        docRoot.style.setProperty('--canvas-opacity', canvasOpacity.toFixed(3));
      };

      // Initial pose before any scroll occurs
      updateSceneFromScroll(window.scrollY);

      // Master ScrollTrigger syncing the top ember rail & 3D cigarette rig
      ScrollTrigger.create({
        id: 'master-cigarette-scroll',
        trigger: document.body,
        start: 'top top',
        end: 'bottom bottom',
        onRefresh: () => {
          bounds = measureBounds();
          if (isDesktop) {
            poses = computeDesktopPoses();
            desktopReadOpacity = window.innerWidth >= 1340 ? 0.42 : 0.2;
          }
          updateSceneFromScroll(window.scrollY);
        },
        onUpdate: () => {
          updateSceneFromScroll(window.scrollY);
        },
      });

      // Hero gentle entrance (skipped when prefers-reduced-motion)
      if (!reduceMotion) {
        gsap.from('.hero-content > *', {
          y: 22,
          autoAlpha: 0,
          duration: 0.95,
          stagger: 0.1,
          ease: 'power3.out',
          clearProps: 'transform',
        });
      }

      // Active chapter tracking for floating header & TOC drawer
      const chapterEls = gsap.utils.toArray<HTMLElement>('.chapter');
      chapterEls.forEach((chapterEl, index) => {
        ScrollTrigger.create({
          trigger: chapterEl,
          start: 'top 52%',
          end: 'bottom 48%',
          onEnter: () => onActiveChapterChange(index),
          onEnterBack: () => onActiveChapterChange(index),
          onLeaveBack: () => {
            if (index === 0) onActiveChapterChange(-1);
          },
        });
      });

      // Subtle scroll-triggered editorial reveals
      const revealEls = gsap.utils.toArray<HTMLElement>('.reveal-item');
      if (reduceMotion) {
        gsap.set(revealEls, { autoAlpha: 1, y: 0 });
      } else if (revealEls.length > 0) {
        gsap.set(revealEls, { autoAlpha: 0, y: 18 });
        ScrollTrigger.batch(revealEls, {
          start: 'top 90%',
          once: true,
          onEnter: (batch) => {
            // After a jump (chapter menu, anchor) show skipped blocks at once;
            // staggering hundreds of them leaves the visible ones blank for seconds.
            const skipped = batch.filter((el) => el.getBoundingClientRect().bottom < 0);
            const visible = batch.filter((el) => !skipped.includes(el));
            gsap.set(skipped, { autoAlpha: 1, y: 0, clearProps: 'transform' });
            gsap.to(visible, {
              autoAlpha: 1,
              y: 0,
              duration: 0.72,
              stagger: 0.06,
              ease: 'power2.out',
              overwrite: true,
              clearProps: 'transform',
            });
          },
        });
      }
    }
  );

  // Refresh ScrollTrigger metrics once local Persian fonts finish loading
  if (document.fonts?.ready) {
    void document.fonts.ready.then(() => {
      ScrollTrigger.refresh();
    });
  }

  return mm;
}
