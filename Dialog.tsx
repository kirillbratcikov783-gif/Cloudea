import { X } from "lucide-react";
import { useEffect, useRef, type ReactNode } from "react";
import { useApp } from "../state";
import { cn } from "../utils/cn";

/** Нативный <dialog>: фокус внутри окна и закрытие по Esc обеспечивает браузер. */
export function Dialog({
  open,
  onClose,
  title,
  className,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  className?: string;
  children: ReactNode;
}) {
  const { t } = useApp();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      // showModal ставит фокус на первую кнопку, а в поиске нужно сразу печатать.
      dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    }
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-label={title}
      onClose={onClose}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className={cn("bg-raised text-ink", className)}
    >
      {open && (
        <div className="flex max-h-full min-h-0 flex-1 flex-col">
          <header className="flex shrink-0 items-center justify-between gap-4 pt-4 pr-3 pl-5 sm:pl-6">
            <h2 className="text-xl font-semibold">{title}</h2>
            <button
              type="button"
              onClick={onClose}
              aria-label={t.close}
              className="grid size-11 place-items-center rounded-full text-muted transition-colors hover:bg-tint hover:text-ink"
            >
              <X size={22} aria-hidden />
            </button>
          </header>
          {children}
        </div>
      )}
    </dialog>
  );
}
