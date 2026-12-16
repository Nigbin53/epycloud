/* Optional photo preview, shared by the workout card and machine page. */
(() => {
  'use strict';
  const library = window.GymMachineLibrary;
  const esc = value => String(value).replace(/[&<>"]/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));
  window.gymPhotoOffer = (machine, theme) => {
    const match = library.photoSuggestion(machine, theme);
    if (!match) return '';
    const scope = machine.photosShared !== false ? 'в Silver и Black' : theme === 'white' ? 'только в Silver' : 'только в Black';
    return `<details class="eq-photo-offer" data-mid="${machine.id}" data-photo-id="${esc(match.id)}" data-theme-name="${theme}">
      <summary><span aria-hidden="true">${UI.icon('camera', 17)}</span>Есть фото из каталога${UI.icon('next', 15)}</summary>
      <div class="eq-offer-content">
        <img src="${esc(window.GymEquipment.coverFor(match.src, theme))}" alt="${esc(match.name)}" loading="lazy" decoding="async">
        <b>${esc(match.name)}</b>
        <p>Использовать это фото для заставки и страницы тренажёра ${scope}? Вернуть прежние фото можно в редакторе.</p>
        <div><button type="button" data-photo-decision="accept">Использовать фото</button>
        <button type="button" data-photo-decision="dismiss">Нет, спасибо</button></div>
      </div></details>`;
  };
  // The summary often sits just above the tab bar. Reveal both actions on expand.
  document.addEventListener('toggle', event => {
    const offer = event.target;
    if (!offer.open || !offer.matches('.eq-photo-offer')) return;
    const rect = offer.getBoundingClientRect();
    if (rect.bottom > window.innerHeight - 100 || rect.top < 0) {
      offer.scrollIntoView({block:'center', behavior:matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
    }
  }, true);
  document.addEventListener('click', event => {
    const button = event.target.closest('[data-photo-decision]');
    const offer = button?.closest('.eq-photo-offer');
    if (!offer) return;
    const {mid, themeName, photoId} = offer.dataset;
    window.gymChooseMachinePhoto(Number(mid), themeName, photoId, button.dataset.photoDecision === 'accept');
  });
})();
