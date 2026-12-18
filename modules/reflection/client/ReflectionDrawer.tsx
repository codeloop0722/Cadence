import * as React from 'react';

interface ReflectionDrawerProps {
  labelledBy: string;
  width: 'editor' | 'dimensions';
  closeDisabled?: boolean;
  onClose: () => void;
  children: React.ReactNode;
}

/** Shared right-side sheet used by the reflection and anchor workspaces. */
export function ReflectionDrawer({ labelledBy, width, closeDisabled = false, onClose, children }: ReflectionDrawerProps) {
  const panelRef = React.useRef<HTMLElement>(null);
  const closeRef = React.useRef(onClose);
  const closeDisabledRef = React.useRef(closeDisabled);
  closeRef.current = onClose;
  closeDisabledRef.current = closeDisabled;

  React.useEffect(() => {
    const panel = panelRef.current;
    if (!panel) return;
    const scrollRoot = (panel.closest('.cadence-app-embedded') as HTMLElement | null) ?? document.body;
    const previousOverflow = scrollRoot.style.overflow;
    scrollRoot.style.overflow = 'hidden';

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        if (closeDisabledRef.current) return;
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = Array.from(panel!.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      )).filter((element) => element.offsetParent !== null);
      if (focusable.length === 0) {
        event.preventDefault();
        panel!.focus();
        return;
      }
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const activeInside = document.activeElement instanceof HTMLElement && panel!.contains(document.activeElement);
      if (event.shiftKey) {
        if (!activeInside || document.activeElement === first) {
          event.preventDefault();
          last.focus();
        }
      } else if (!activeInside || document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      scrollRoot.style.overflow = previousOverflow;
    };
  }, []);

  return (
    <div
      className="cadence-reflection-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !closeDisabledRef.current) closeRef.current();
      }}
    >
      <aside
        ref={panelRef}
        className={`cadence-reflection-drawer cadence-reflection-drawer-${width}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={labelledBy}
        tabIndex={-1}
      >
        {children}
      </aside>
    </div>
  );
}
