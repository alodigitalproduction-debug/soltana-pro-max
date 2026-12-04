import {escapeHtml as escape, money, safeImage} from './core.js';
import {getLanguage, localized} from './i18n.js';

const siteRoot = new URL('../../', import.meta.url);
const clamp = (number, min, max) => Math.min(max, Math.max(min, number));
const ease = number => number * number * (3 - 2 * number);

function dishSlide(dish) {
  const image = safeImage(dish.image);
  const upload = image && !image.startsWith('assets/dishes/');
  const photo = image
    ? `<img class="${upload ? 'dish-story-upload' : ''}" src="${escape(new URL(image, siteRoot).href)}"
        alt="" loading="lazy" decoding="async">`
    : '<span aria-hidden="true" class="dish-story-no-photo">♛</span>';
  const description = localized(dish, 'description');

  return `<article class="dish-story-slide">
    <div class="dish-story-visual" aria-hidden="true"><div class="dish-story-plate">${photo}</div></div>
    <div class="dish-story-copy">
      <p class="dish-story-category">${escape(localized(dish, 'category'))}</p>
      <h3>${escape(localized(dish, 'name'))}</h3>
      ${description ? `<p class="dish-story-description">${escape(description)}</p>` : ''}
      <p class="dish-story-price"><bdi>${dish.price === null ? 'Prix sur demande' : money(dish.price)}</bdi></p>
    </div>
  </article>`;
}

export function dishStory(dishes) {
  const arabic = getLanguage() === 'ar';
  return `<div class="dish-story${dishes.length === 1 ? ' dish-story-single' : ''}" style="--dish-stops:${dishes.length - 1}">
    <div class="dish-story-stage">
      <div class="dish-story-atmosphere" aria-hidden="true"></div>
      <h2 class="dish-story-heading">À la carte <em>aujourd’hui.</em></h2>
      <div class="dish-story-slides">${dishes.map(dishSlide).join('')}</div>
      ${dishes.length > 1 ? `<div class="dish-story-controls" role="group" aria-label="${arabic ? 'تصفّح الأكلات' : 'Parcourir les plats'}">
        <button type="button" data-dish-step="-1">${arabic ? 'السابق' : 'Précédent'}</button>
        <span class="dish-story-position" dir="ltr">1 / ${dishes.length}</span>
        <button type="button" data-dish-step="1">${arabic ? 'التالي' : 'Suivant'}</button>
      </div>` : ''}
    </div>
  </div>`;
}

export function connectDishStory(story) {
  const stage = story.querySelector('.dish-story-stage');
  const slides = [...story.querySelectorAll('.dish-story-slide')];
  const position = story.querySelector('.dish-story-position');
  const previous = story.querySelector('[data-dish-step="-1"]');
  const next = story.querySelector('[data-dish-step="1"]');
  const media = matchMedia('(prefers-reduced-motion: reduce), (max-height: 460px)');
  const rtl = document.documentElement.dir === 'rtl' ? -1 : 1;
  const lastIndex = slides.length - 1;
  let frame = 0;
  let current = -1;
  let shown = new Set();

  function drawSlide(index, opacity, x, y, rotation) {
    const {style} = slides[index];
    style.setProperty('--dish-alpha', opacity);
    style.setProperty('--dish-x', `${x * rtl}%`);
    style.setProperty('--dish-y', `${y}%`);
    style.setProperty('--dish-rotation', `${rotation * rtl}deg`);
  }

  function update() {
    frame = 0;
    if (media.matches || !lastIndex) {
      slides.forEach(slide => slide.removeAttribute('aria-hidden'));
      current = -1;
      return;
    }

    const travelled = -story.getBoundingClientRect().top;
    const range = story.offsetHeight - stage.offsetHeight;
    const progress = clamp(travelled / Math.max(1, range) * lastIndex, 0, lastIndex);
    const start = Math.floor(progress);
    const end = Math.min(start + 1, lastIndex);
    const phase = start === end ? 0 : ease(clamp((progress - start - .60) / .40, 0, 1));

    for (const index of shown) {
      if (index !== start && index !== end) drawSlide(index, 0, 0, 0, 0);
    }
    drawSlide(start, 1 - phase, phase * 27, phase * -5, phase * 14);
    if (end !== start) {
      drawSlide(end, phase, (1 - phase) * -33, (1 - phase) * 41, (1 - phase) * -19);
    }
    shown = new Set([start, end]);

    const active = phase >= .5 ? end : start;
    if (active !== current) {
      slides.forEach((slide, index) => slide.setAttribute('aria-hidden', String(index !== active)));
      position.textContent = `${active + 1} / ${slides.length}`;
      previous.setAttribute('aria-disabled', String(active === 0));
      next.setAttribute('aria-disabled', String(active === lastIndex));
      story.dataset.activeDish = String(active);
      current = active;
    }
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(update);
  }

  function navigate(event) {
    const button = event.target.closest('[data-dish-step]');
    if (!button || button.getAttribute('aria-disabled') === 'true') return;
    const target = clamp(current + Number(button.dataset.dishStep), 0, lastIndex);
    const range = story.offsetHeight - stage.offsetHeight;
    window.scrollTo({
      top: Math.round(window.scrollY + story.getBoundingClientRect().top + range * target / lastIndex),
      behavior: 'smooth'
    });
  }

  window.addEventListener('scroll', schedule, {passive:true});
  window.addEventListener('resize', schedule);
  media.addEventListener('change', schedule);
  story.addEventListener('click', navigate);
  update();

  return () => {
    cancelAnimationFrame(frame);
    window.removeEventListener('scroll', schedule);
    window.removeEventListener('resize', schedule);
    media.removeEventListener('change', schedule);
    story.removeEventListener('click', navigate);
  };
}
