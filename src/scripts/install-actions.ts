/**
 * Copy-to-clipboard for install and connect snippets. Delegated, no inline handlers, so it works
 * under the page Content-Security-Policy. The text to copy is read from the visible <pre>, so
 * what the visitor sees is exactly what lands on the clipboard.
 */

const RESET_MS = 2200;

function snippetText(button: HTMLElement): string {
  const item = button.closest<HTMLElement>('[data-install-item]');
  return item?.querySelector<HTMLElement>('[data-install-code]')?.textContent?.trim() ?? '';
}

function selectSnippet(button: HTMLElement) {
  const code = button.closest('[data-install-item]')?.querySelector('[data-install-code]');
  const selection = window.getSelection();
  if (!code || !selection) return;
  const range = document.createRange();
  range.selectNodeContents(code);
  selection.removeAllRanges();
  selection.addRange(range);
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function initInstallActions() {
  document.addEventListener('click', (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const button = target?.closest<HTMLButtonElement>('[data-install-copy]');
    if (!button) return;
    const text = snippetText(button);
    if (!text) return;
    const panel = button.closest<HTMLElement>('[data-install-actions]');
    const status = panel?.querySelector<HTMLElement>('[data-install-status]');
    const label = button.querySelector<HTMLElement>('[data-install-copy-label]');
    const original = label?.dataset.idle ?? label?.textContent ?? 'Copy';
    void copy(text).then((ok) => {
      if (!ok) selectSnippet(button);
      if (status) {
        status.textContent = ok
          ? 'Copied to clipboard.'
          : 'Could not copy automatically. The snippet is selected, press Ctrl+C or Cmd+C.';
      }
      if (!ok || !label) return;
      button.dataset.copied = 'true';
      label.textContent = 'Copied';
      window.setTimeout(() => {
        delete button.dataset.copied;
        label.textContent = original;
      }, RESET_MS);
    });
  });
}
