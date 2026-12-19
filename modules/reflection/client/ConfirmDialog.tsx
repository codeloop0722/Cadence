import * as React from 'react';

interface ConfirmDialogProps {
  titleId: string;
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  busyLabel?: string;
  busy?: boolean;
  danger?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  alternative?: { label: string; onClick: () => void } | null;
}

/** A small, focused confirmation dialog for destructive actions. */
export function ConfirmDialog({
  titleId,
  title,
  children,
  confirmLabel,
  busyLabel,
  busy = false,
  danger = false,
  onConfirm,
  onCancel,
  alternative = null,
}: ConfirmDialogProps) {
  const dialogRef = React.useRef<HTMLDivElement>(null);
  const cancelRef = React.useRef<HTMLButtonElement>(null);
  const previousFocusRef = React.useRef<HTMLElement | null>(null);
  const cancelRefCallback = React.useRef(onCancel);
  const busyRef = React.useRef(busy);
  cancelRefCallback.current = onCancel;
  busyRef.current = busy;

  React.useEffect(() => {
    previousFocusRef.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    cancelRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && !busyRef.current) {
        event.preventDefault();
        cancelRefCallback.current();
        return;
      }
      if (event.key !== 'Tab') return;
      const focusable = dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled), [href], input, select, textarea');
      if (!focusable || focusable.length === 0) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      if (previousFocusRef.current?.isConnected) previousFocusRef.current.focus();
    };
  }, []);

  return (
    <div
      className="cadence-confirm-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div ref={dialogRef} className="cadence-confirm-dialog" role="alertdialog" aria-modal="true" aria-labelledby={titleId}>
        <h2 id={titleId}>{title}</h2>
        <div className="cadence-confirm-body">{children}</div>
        <div className="cadence-confirm-actions">
          <button
            ref={cancelRef}
            type="button"
            className="cadence-button cadence-button-secondary"
            onClick={onCancel}
            disabled={busy}
          >
            取消
          </button>
          {alternative ? (
            <button
              type="button"
              className="cadence-button cadence-button-primary"
              onClick={alternative.onClick}
              disabled={busy}
            >
              {alternative.label}
            </button>
          ) : (
            <button
              type="button"
              className={`cadence-button ${danger ? 'cadence-button-danger' : 'cadence-button-primary'}`}
              onClick={onConfirm}
              disabled={busy}
            >
              {busy ? (busyLabel ?? '正在处理…') : confirmLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
