import { useEffect, useId, useRef, type RefObject } from 'react';

interface BackHandlerEntry {
  id: string;
  onClose: () => void;
}

const backHandlerStack: BackHandlerEntry[] = [];

export function dismissTopOverlay(): boolean {
  const top = backHandlerStack[backHandlerStack.length - 1];
  if (!top) return false;
  top.onClose();
  return true;
}

export function getOpenOverlayCount(): number {
  return backHandlerStack.length;
}

export function useBackButtonDismiss(open: boolean, onClose: () => void): void {
  const id = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;

    const entry: BackHandlerEntry = {
      id,
      onClose: () => onCloseRef.current(),
    };
    backHandlerStack.push(entry);

    return () => {
      const idx = backHandlerStack.findIndex((item) => item.id === id);
      if (idx !== -1) {
        backHandlerStack.splice(idx, 1);
      }
    };
  }, [id, open]);
}

export function useOutsideDismiss(
  ref: RefObject<HTMLElement | null>,
  open: boolean,
  onClose: () => void,
  ignoreRefs?: Array<RefObject<HTMLElement | null>>
): void {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const ignoreRefsRef = useRef(ignoreRefs);
  ignoreRefsRef.current = ignoreRefs;

  useEffect(() => {
    if (!open) return;

    let handledAt = 0;

    const handleOutsideEvent = (event: Event) => {
      const now = Date.now();
      if (now - handledAt < 50) return;

      const target = event.target as Node | null;
      if (!target) return;

      if (ref.current && ref.current.contains(target)) {
        return;
      }

      if (ignoreRefsRef.current?.some((r) => r.current && r.current.contains(target))) {
        return;
      }

      handledAt = now;
      onCloseRef.current();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current();
      }
    };

    document.addEventListener('pointerdown', handleOutsideEvent, true);
    document.addEventListener('touchstart', handleOutsideEvent, true);
    document.addEventListener('mousedown', handleOutsideEvent, true);
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handleOutsideEvent, true);
      document.removeEventListener('touchstart', handleOutsideEvent, true);
      document.removeEventListener('mousedown', handleOutsideEvent, true);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, ref]);
}
