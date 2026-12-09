(() => {
  const choices = {
    appearance:['original','paper','charcoal'],
    textSize:['standard','large','extra'],
    fontChoice:['original','segoe','arial','verdana','georgia']
  };
  const root = document.documentElement;
  const params = new URLSearchParams(location.search);
  for (const [name,values] of Object.entries(choices)) {
    let value = params.get(name);
    try { value ??= localStorage.getItem('household-finance.'+name); } catch {}
    root.dataset[name] = values.includes(value) ? value : values[0];
  }

  document.addEventListener('DOMContentLoaded', () => {
    function syncLinks() {
      // Local HTML pages can have separate browser storage. Carry appearance choices to the guides.
      for (const link of document.querySelectorAll('.toolbar a[href]')) {
        const url = new URL(link.href);
        for (const name of Object.keys(choices)) url.searchParams.set(name,root.dataset[name]);
        link.href = url.href;
      }
    }
    function saveChoice(name, value) {
      root.dataset[name] = value;
      try {
        localStorage.setItem('household-finance.'+name,value);
        const url = new URL(location.href);
        if (url.searchParams.has(name)) {
          url.searchParams.delete(name);
          history.replaceState(null,'',url);
        }
      } catch {}
      syncLinks();
    }
    syncLinks();
    const toggle = document.getElementById('settingsToggle');
    if (!toggle) return;
    const panel = document.getElementById('appearanceSettings');
    for (const name of ['textSize','fontChoice']) {
      const select = document.getElementById(name);
      select.value = root.dataset[name];
      select.addEventListener('change',()=>saveChoice(name,select.value));
    }
    toggle.addEventListener('click', () => {
      panel.hidden = !panel.hidden;
      toggle.setAttribute('aria-expanded',String(!panel.hidden));
    });
    for (const option of panel.querySelectorAll('input[name=appearance]')) {
      option.checked = option.value===root.dataset.appearance;
      option.addEventListener('change',()=>saveChoice('appearance',option.value));
    }
  });
})();
