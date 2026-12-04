import {loadCatalog, demo, configured, initialCatalog} from './store.js';
import {today, offerDetails, escapeHtml as escape} from './core.js';
import {initLanguage, onLanguageChange, getLanguage} from './i18n.js';
import {dishCard, offerCard, noOffers} from './cards.js';

initLanguage('site');

const initialCardHash = ['#promotions', '#nos-plats'].includes(location.hash) ? location.hash : '';
let handledInitialCardHash = false;

function restoreCardAnchor() {
  if (!initialCardHash || handledInitialCardHash) return;
  if (location.hash !== initialCardHash || window.scrollY > 0) {
    handledInitialCardHash = true;
    return;
  }
  // The exported template is painted after the browser first resolves the hash.
  // Wait until both sections have their final height, then honor the deep link.
  const sections = [...document.querySelectorAll('[data-card-mount]')];
  if (sections.length < 2 || sections.some(section => !section.firstElementChild?.childElementCount)) return;
  handledInitialCardHash = true;
  requestAnimationFrame(() => document.querySelector(initialCardHash)?.scrollIntoView());
}

class SoltanaMenu extends HTMLElement {
  connectedCallback() {
    this.category = 'Tous';
    this.lastDay = today();
    this.offLanguage = onLanguageChange(() => { if (this.record) this.render(); });
    this.timer = setInterval(() => this.refresh(), 30000);
    this.onFocus = () => this.refresh();
    this.onStorage = () => { if (demo) this.refresh(); };
    this.onClick = (event) => {
      const button = event.target.closest('[data-category]');
      if (button) {
        this.category = button.dataset.category;
        this.render();
        [...this.querySelectorAll('[data-category]')]
          .find(next => next.dataset.category === this.category)?.focus();
      }
      if (event.target.closest('[data-retry]')) this.refresh();
    };
    window.addEventListener('focus', this.onFocus);
    window.addEventListener('storage', this.onStorage);
    this.addEventListener('click', this.onClick);
    this.refresh();
  }

  disconnectedCallback() {
    this.offLanguage?.();
    clearInterval(this.timer);
    window.removeEventListener('focus', this.onFocus);
    window.removeEventListener('storage', this.onStorage);
    this.removeEventListener('click', this.onClick);
  }

  async refresh() {
    if (this.loading) return;
    this.loading = true;
    try {
      this.preview = !configured && !demo;
      const record = this.preview
        ? {document: initialCatalog(), version: -1}
        : await loadCatalog();
      const date = today();
      if (this.record?.version !== record.version || this.lastDay !== date || this.failed) {
        this.record = record;
        this.lastDay = date;
        this.failed = false;
        this.render();
      }
    } catch {
      this.failed = true;
      this.innerHTML = `<div class="empty">
        <h2>La carte est momentanément indisponible.</h2>
        <p>Réessayez ou appelez-nous au <a href="tel:+21623736684">23 736 684</a>.</p>
        <button class="button" data-retry>Réessayer</button>
      </div>`;
    } finally {
      this.loading = false;
      restoreCardAnchor();
    }
  }

  render() {
    const available = this.record.document.dishes.filter(dish =>
      this.preview || dish.available_on === this.lastDay
    );
    const categories = ['Tous', ...new Set(available.map(dish => dish.category))];
    if (!categories.includes(this.category)) this.category = 'Tous';
    const dishes = available.filter(dish => this.category === 'Tous' || dish.category === this.category);
    const date = new Intl.DateTimeFormat(getLanguage() === 'ar' ? 'ar-TN' : 'fr-TN', {
      dateStyle: 'long', timeZone: 'Africa/Tunis'
    }).format(new Date());

    this.innerHTML = `<div class="menu-wrap">
      ${demo || this.preview ? '<div class="demo-banner">Aperçu de démonstration · disponibilité et tarifs à confirmer auprès du restaurant.</div>' : ''}
      <div class="menu-heading">
        <div><h2>À la carte <em>aujourd’hui.</em></h2>
          <p>Les saveurs Soltana, fraîchement préparées pour vous.</p></div>
        <span class="date-pill">${escape(date)}</span>
      </div>
      <div class="category-tabs" aria-label="Catégories">
        ${categories.map(category => `<button data-category="${escape(category)}" aria-pressed="${this.category === category}">${escape(category)}</button>`).join('')}
      </div>
      ${dishes.length ? `<div class="menu-posters">${dishes.map(dishCard).join('')}</div>` : `
        <div class="empty"><h3>La carte du jour arrive bientôt.</h3>
          <p>Appelez-nous pour connaître les plats disponibles.</p>
          <a class="button primary" href="tel:+21623736684">Appeler le restaurant</a></div>`}
      <p class="menu-note">Disponibilité mise à jour chaque jour · Prix en dinars tunisiens · Offres non cumulables</p>
    </div>`;
  }
}

class SoltanaPromotions extends SoltanaMenu {
  render() {
    const {dishes, promotions} = this.record.document;
    const cards = promotions.map(promotion => ({
      promotion, details: offerDetails(promotion, dishes, this.lastDay)
    })).filter(({details}) => details.available);

    this.innerHTML = `<div class="promotion-wrap">
      <div class="promotion-intro">
        <span class="eyebrow">LES OFFRES SOLTANA</span>
        <div class="promotion-title">
          <h2>La bonne table.<br><em>Le bon prix.</em></h2>
          <div><p>Des duos généreux et des packs à partager. Le plaisir en plus, le prix en moins.</p>
            ${cards.length ? '<a class="promotion-link" href="#nos-plats">Voir les plats du jour</a>' : ''}</div>
        </div>
      </div>
      ${cards.length ? `<div class="offer-posters">
        ${cards.map(({promotion, details}) => offerCard(promotion, details)).join('')}
      </div>` : noOffers(dishes)}
    </div>`;
  }
}

customElements.define('soltana-menu', SoltanaMenu);
customElements.define('soltana-promotions', SoltanaPromotions);

// The exported page renderer owns the section nodes. Keep the live catalogue's
// markup out of its template so it never tries to reconcile the card contents.
function mountCardSections() {
  for (const section of document.querySelectorAll('[data-card-mount]')) {
    if (section.closest('x-dc') || section.firstElementChild) continue;
    section.append(document.createElement(section.dataset.cardMount));
  }
}

new MutationObserver(mountCardSections).observe(document.body, {childList: true, subtree: true});
mountCardSections();
