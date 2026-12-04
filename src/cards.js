import {escapeHtml as escape, money, safeImage} from './core.js';
import {localized} from './i18n.js';

const siteRoot = new URL('../../', import.meta.url);

function plateImage(dish) {
  const source = safeImage(dish.image);
  if (!source) return '<span class="plate-image plate-placeholder" aria-hidden="true">♛</span>';

  const cutout = source.startsWith('assets/dishes/');
  return `<img class="plate-image ${cutout ? 'plate-cutout' : 'plate-upload'}"
    src="${escape(new URL(source, siteRoot).href)}" alt="" loading="lazy" decoding="async">`;
}

export function dishCard(dish) {
  return `<article class="menu-poster">
    <div class="menu-poster-picture">
      <span class="menu-poster-category">${escape(localized(dish, 'category'))}</span>
      ${plateImage(dish)}
    </div>
    <div class="menu-poster-info">
      <h3>${escape(localized(dish, 'name'))}</h3>
      <p>${escape(localized(dish, 'description'))}</p>
      <div class="menu-poster-price"><bdi>${dish.price === null ? 'Prix sur demande' : money(dish.price)}</bdi></div>
    </div>
  </article>`;
}

function offerPictures(type, lines) {
  const dishes = lines.map(({dish}) => dish).filter(dish => safeImage(dish.image));
  const selected = type === 'duo' && dishes.length ? [dishes[0], dishes[0]] : dishes.slice(0, 3);
  return `<div class="offer-stack" data-plates="${selected.length}" aria-hidden="true">
    ${selected.length ? selected.map(plateImage).join('') : '<span class="plate-placeholder">♛</span>'}
  </div>`;
}

export function offerCard(promotion, details) {
  const duo = promotion.type === 'duo';
  return `<article class="offer-poster ${duo ? 'offer-poster-duo' : 'offer-poster-pack'}">
    <div class="offer-poster-picture">
      ${offerPictures(promotion.type, details.lines)}
      <span class="offer-sticker">Économisez ${money(details.saving)}</span>
    </div>
    <div class="offer-poster-info">
      <span class="offer-kind">${duo ? 'OFFRE DUO' : 'PACK GOURMAND'}</span>
      <h3>${escape(localized(promotion, 'name'))}</h3>
      <ul class="offer-components">
        ${details.lines.map(({dish, quantity}) => `<li><bdi>${quantity} × ${escape(localized(dish, 'name'))}</bdi></li>`).join('')}
      </ul>
      <div class="offer-poster-prices">
        <strong><bdi>${money(promotion.price)}</bdi></strong>
        <s><bdi>${money(details.regular)}</bdi></s>
      </div>
    </div>
  </article>`;
}

export function noOffers(dishes) {
  const photos = dishes.filter(dish => safeImage(dish.image)).slice(0, 2);
  return `<div class="offer-poster offer-poster-idle">
    <div class="offer-poster-picture">${offerPictures('bundle', photos.map(dish => ({dish})))}</div>
    <div class="offer-poster-info">
      <h3>Les prochaines offres se préparent en cuisine.</h3>
      <a class="promotion-link" href="#nos-plats">Voir les plats du jour</a>
    </div>
  </div>`;
}
