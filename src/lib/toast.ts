// Shows a dismissible toast in the Toaster region and announces it to screen readers.
const announce = (message: string) => {
  const region = document.querySelector<HTMLElement>('[data-site-status]');
  if (!region) return;
  region.textContent = '';
  requestAnimationFrame(() => {
    region.textContent = message;
  });
};

export interface ToastOptions {
  undoLabel?: string;
  onUndo?: () => void;
}

// astrocraft Toaster observes appended [data-slot="toast"] nodes and arms the
// dismiss timer itself; showing a toast is just appending + unhiding.
export const showToast = (message: string, options?: ToastOptions) => {
  announce(message);
  const region = document.querySelector<HTMLElement>('[data-toast-region]');
  if (!region) return;

  const toast = document.createElement('div');
  toast.dataset.slot = 'toast';
  toast.dataset.variant = 'info';
  toast.dataset.duration = '5000';

  const text = document.createElement('span');
  text.textContent = message;
  toast.append(text);

  if (options?.onUndo) {
    const undo = document.createElement('button');
    undo.type = 'button';
    undo.dataset.slot = 'toast-action';
    undo.dataset.variant = 'outline';
    undo.dataset.size = 'sm';
    undo.textContent = options.undoLabel || 'Undo';
    undo.addEventListener('click', () => {
      options.onUndo?.();
    });
    toast.append(undo);
  }

  const close = document.createElement('button');
  close.type = 'button';
  close.dataset.slot = 'toast-close';
  close.setAttribute('aria-label', 'Dismiss notification');
  const closeSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  closeSvg.setAttribute('class', 'icon');
  closeSvg.setAttribute('aria-hidden', 'true');
  const closeUse = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  closeUse.setAttribute('href', '#i-close');
  closeSvg.append(closeUse);
  close.append(closeSvg);
  toast.append(close);

  region.append(toast);
};
