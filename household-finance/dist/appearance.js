(() => {
  const key = 'household-finance.appearance';
  const modes = ['original','paper','charcoal'];
  const root = document.documentElement;
  function apply(mode) {
    root.dataset.appearance = modes.includes(mode) ? mode : 'original';
  }
  let saved;
  try { saved = localStorage.getItem(key); } catch {}
  apply(new URLSearchParams(location.search).get('appearance') ?? saved);
  const sizeKey = 'household-finance.textSize';
  let size = new URLSearchParams(location.search).get('textSize');
  try { size ??= localStorage.getItem(sizeKey); } catch {}
  root.dataset.textSize = ['large','extra'].includes(size) ? size : 'standard';

  document.addEventListener('DOMContentLoaded', () => {
    function syncLinks() {
      // Local HTML pages can have separate browser storage. Carry the palette to the guides.
      for (const link of document.querySelectorAll('.toolbar a[href]')) {
        const url = new URL(link.href);
        url.searchParams.set('appearance',root.dataset.appearance);
        url.searchParams.set('textSize',root.dataset.textSize);
        link.href = url.href;
      }
    }
    syncLinks();
    const toggle = document.getElementById('settingsToggle');
    if (!toggle) return;
    const panel = document.getElementById('appearanceSettings');
    const sizeSelect = document.getElementById('textSize');
    sizeSelect.value = root.dataset.textSize;
    sizeSelect.addEventListener('change', () => {
      root.dataset.textSize = sizeSelect.value;
      try { localStorage.setItem(sizeKey,sizeSelect.value); } catch {}
      if (location.search) {
        const url = new URL(location.href);
        url.searchParams.set('textSize',sizeSelect.value);
        try { history.replaceState(null,'',url); } catch {}
      }
      syncLinks();
    });
    toggle.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      toggle.setAttribute('aria-expanded',String(!panel.hidden));
    });
    for (const option of panel.querySelectorAll('input[name=appearance]')) {
      option.checked = option.value===root.dataset.appearance;
      option.addEventListener('change', () => {
        apply(option.value);
        syncLinks();
        try { localStorage.setItem(key,option.value); } catch {}
        if (location.search) {
          const url = new URL(location.href);
          url.searchParams.delete('appearance');
          try { history.replaceState(null,'',url); } catch {}
        }
      });
    }
  });
})();
