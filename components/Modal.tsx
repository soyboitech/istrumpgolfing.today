// components/Modal.tsx
import * as Dialog from '@radix-ui/react-dialog';
import { ReactNode } from 'react';
import styles from '../styles/modal.module.css';

interface ModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  closeLabel?: string;
  children: ReactNode;
}

const Modal = ({ open, onOpenChange, title, closeLabel = 'Close dialog', children }: ModalProps) => (
  <Dialog.Root open={open} onOpenChange={onOpenChange}>
    <Dialog.Portal>
      <Dialog.Overlay className={styles.modalOverlay} />
      <Dialog.Content className={styles.modal}>
        <Dialog.Close asChild>
          <button type="button" className={styles.closeButton} aria-label={closeLabel}>
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <path d="M18 6L6 18M6 6l12 12" />
            </svg>
          </button>
        </Dialog.Close>
        <Dialog.Title className={styles.modalTitle}>{title}</Dialog.Title>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  </Dialog.Root>
);

export default Modal;
