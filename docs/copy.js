for (const button of document.querySelectorAll('[data-copy]')) {
  button.hidden = false;
  button.addEventListener('click', async () => {
    const key = button.dataset.copy;
    const field = document.getElementById(key);
    const status = document.querySelector(`[data-copy-status="${key}"]`);
    try {
      await navigator.clipboard.writeText(field.value);
      status.textContent = 'コピーしました。';
    } catch {
      field.hidden = false;
      field.focus();
      field.select();
      status.textContent = 'テキストを選択しました。端末のコピー操作を使ってください。';
    }
  });
}
