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

  document.addEventListener('DOMContentLoaded', () => {
    function syncLinks() {
      // Local HTML pages can have separate browser storage. Carry the palette to the guides.
      for (const link of document.querySelectorAll('.toolbar a[href]')) {
        const url = new URL(link.href);
        url.searchParams.set('appearance',root.dataset.appearance);
        link.href = url.href;
      }
    }
    syncLinks();
    const toggle = document.getElementById('settingsToggle');
    if (!toggle) return;
    const panel = document.getElementById('appearanceSettings');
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
