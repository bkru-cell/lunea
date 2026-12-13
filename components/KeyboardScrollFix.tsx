'use client';

import { useEffect } from 'react';

export function KeyboardScrollFix() {
  useEffect(() => {
    let blurTimer: ReturnType<typeof setTimeout> | null = null;
    let activeScroller: HTMLElement | null = null;

    const isField = (el: EventTarget | null): el is HTMLElement => {
      if (!(el instanceof HTMLElement)) return false;
      if (el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') return true;
      if (el.tagName === 'INPUT') {
        const type = (el as HTMLInputElement).type?.toLowerCase() || 'text';
        return !['date', 'time', 'datetime-local', 'month', 'week', 'checkbox', 'radio'].includes(type);
      }
      return false;
    };

    const findScrollParent = (el: HTMLElement): HTMLElement | null => {
      let parent = el.parentElement;
      while (parent && parent !== document.body) {
        const style = window.getComputedStyle(parent);
        if (/(auto|scroll)/.test(style.overflowY)) {
          return parent;
        }
        parent = parent.parentElement;
      }
      return null;
    };

    const clearKbClass = () => {
      document.body.classList.remove('lunea-kb-open');
      if (activeScroller) {
        activeScroller.classList.remove('lunea-kb-open');
        activeScroller = null;
      }
    };

    const onFocusIn = (e: FocusEvent) => {
      if (!isField(e.target)) return;
      if (blurTimer) clearTimeout(blurTimer);

      const target = e.target;
      document.body.classList.add('lunea-kb-open');

      const scroller = findScrollParent(target);
      if (scroller && scroller !== activeScroller) {
        if (activeScroller) activeScroller.classList.remove('lunea-kb-open');
        scroller.classList.add('lunea-kb-open');
        activeScroller = scroller;
      }

      const scrollUp = () => {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      };

      setTimeout(scrollUp, 150);
      setTimeout(scrollUp, 380);
    };

    const onFocusOut = () => {
      blurTimer = setTimeout(() => {
        if (!isField(document.activeElement)) {
          clearKbClass();
        }
      }, 180);
    };

    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', onFocusOut);

    return () => {
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', onFocusOut);
      clearKbClass();
    };
  }, []);

  return null;
}