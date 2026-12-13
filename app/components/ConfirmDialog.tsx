"use client";

import { X } from "lucide-react";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { AppTranslate } from "@/lib/app-i18n";
import { useAppBackHandler } from "../AppBackProvider";
import { useDialogA11y } from "./useDialogA11y";

export type ConfirmDialogOptions = {
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: "danger" | "default";
};

type PendingConfirm = ConfirmDialogOptions & {
  resolve: (confirmed: boolean) => void;
};

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel,
  tone = "default",
  t,
  onConfirm,
  onCancel,
}: ConfirmDialogOptions & {
  open: boolean;
  t: AppTranslate;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const messageId = useId();
  const dialogRef = useRef<HTMLElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);

  useDialogA11y({
    open,
    dialogRef,
    onClose: onCancel,
    initialFocusRef: tone === "danger" ? cancelButtonRef : undefined,
  });

  if (!open) return null;

  return (
    <div
      className="photo-location-help-backdrop"
      role="presentation"
      onClick={onCancel}
    >
      <section
        ref={dialogRef}
        className="photo-location-help-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={messageId}
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <header className="photo-location-help-header">
          <h2 id={titleId}>{title ?? t("confirm")}</h2>
          <button
            type="button"
            className="button button-quiet"
            onClick={onCancel}
            aria-label={cancelLabel ?? t("cancel")}
            title={cancelLabel ?? t("cancel")}
          >
            <X size={16} />
          </button>
        </header>
        <p id={messageId}>{message}</p>
        <div className="details-editor-actions">
          <button
            ref={cancelButtonRef}
            type="button"
            className="button button-quiet"
            onClick={onCancel}
          >
            {cancelLabel ?? t("cancel")}
          </button>
          <button
            type="button"
            className={`button ${tone === "danger" ? "button-danger" : "button-primary"}`}
            onClick={onConfirm}
          >
            {confirmLabel ?? t("confirm")}
          </button>
        </div>
      </section>
    </div>
  );
}

/**
 * Provides an async `confirm(...)` helper backed by `<ConfirmDialog>` and the
 * app's hardware Back handler so callers can replace `window.confirm(...)`.
 */
export function useConfirmDialog(t: AppTranslate) {
  const [pending, setPending] = useState<PendingConfirm | null>(null);
  const pendingRef = useRef<PendingConfirm | null>(null);

  const settle = useCallback((confirmed: boolean) => {
    const current = pendingRef.current;
    pendingRef.current = null;
    setPending(null);
    current?.resolve(confirmed);
  }, []);

  useEffect(() => {
    return () => {
      pendingRef.current?.resolve(false);
      pendingRef.current = null;
    };
  }, []);

  useAppBackHandler(() => {
    if (!pendingRef.current) return false;
    settle(false);
    return true;
  }, pending !== null);

  const confirm = useCallback(
    (input: string | ConfirmDialogOptions): Promise<boolean> => {
      const options = typeof input === "string" ? { message: input } : input;
      if (pendingRef.current) {
        pendingRef.current.resolve(false);
      }
      return new Promise<boolean>((resolve) => {
        const next: PendingConfirm = { ...options, resolve };
        pendingRef.current = next;
        setPending(next);
      });
    },
    [],
  );

  const confirmDialog = pending ? (
    <ConfirmDialog
      open
      title={pending.title}
      message={pending.message}
      confirmLabel={pending.confirmLabel}
      cancelLabel={pending.cancelLabel}
      tone={pending.tone}
      t={t}
      onConfirm={() => settle(true)}
      onCancel={() => settle(false)}
    />
  ) : null;

  return {
    confirm,
    confirmDialog,
    confirmOpen: pending !== null,
  };
}
