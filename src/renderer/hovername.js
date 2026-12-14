// The full name of whatever is under the mouse on a library shelf (an album, a game, a board), in a label that follows the
// pointer - spines are too thin to read a long name on. The entries' own hover text gives the name (first line in bold); it is
// moved aside while the label shows, so the slow built-in tooltip doesn't pop up on top of it.
(() => {
  const S = window.S, el = S.el;
  const PICK = '.item, .arc-item, .con-item, .cd-spine, [data-hovername]';
  let tip = null, cur = null;
  const hide = () => { if (cur && cur.dataset.ddTitle != null) { cur.setAttribute('title', cur.dataset.ddTitle); delete cur.dataset.ddTitle; } cur = null; if (tip) tip.hidden = true; };
  const place = e => { const r = tip.getBoundingClientRect(); let x = e.clientX + 16, y = e.clientY + 22; if (x + r.width > innerWidth - 6) x = e.clientX - r.width - 12; if (y + r.height > innerHeight - 6) y = e.clientY - r.height - 14; tip.style.left = Math.max(4, x) + 'px'; tip.style.top = Math.max(4, y) + 'px'; };
  document.addEventListener('pointermove', e => {
    const t = e.target && e.target.closest ? e.target.closest(PICK) : null;
    const inShelf = t && t.closest('#shelf, .shelf-body, .arc-shelves');
    if (!t || !inShelf) { if (cur) hide(); return; }
    if (t !== cur) {
      hide();
      const text = t.dataset.hovername || t.getAttribute('title'); if (!text) return;
      cur = t; if (t.hasAttribute('title')) { t.dataset.ddTitle = t.getAttribute('title'); t.removeAttribute('title'); }
      if (!tip) { tip = el('div', { class: 'hovername' }); document.body.append(tip); }
      const [first, ...rest] = String(text).split('\n').filter(Boolean);
      tip.replaceChildren(el('b', {}, first), ...rest.map(l => el('small', {}, l)));
      tip.hidden = false;
    }
    if (tip && !tip.hidden) place(e);
  }, { passive: true });
  document.addEventListener('pointerdown', hide, true);
  window.addEventListener('blur', hide);
})();
