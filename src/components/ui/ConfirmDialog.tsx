"use client";

import { Dialog } from "./Dialog";
import { MangaButton } from "./MangaButton";

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <MangaButton variant="ghost" onClick={onClose}>
            Cancel
          </MangaButton>
          <MangaButton
            variant="primary"
            autoFocus
            onClick={() => {
              onConfirm();
              onClose();
            }}
          >
            {confirmLabel}
          </MangaButton>
        </>
      }
    >
      <p className="text-[15px] leading-relaxed">{message}</p>
    </Dialog>
  );
}
