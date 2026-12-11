'use strict';

const STORAGE_KEYS = {
  favorites: 'rx_favorites',
  recipeCache: 'rx_dummyjson_cache_v1',
  recipeOfDay: 'rx_recipe_of_day_v2',
  messages: 'rx_contact_messages'
};

const API = {
  dummyRecipes: 'https://dummyjson.com/recipes?limit=0&select=name,image,caloriesPerServing,prepTimeMinutes,cookTimeMinutes,rating,cuisine',

  mealDbByArea: 'https://www.themealdb.com/api/json/v1/1/filter.php?a=',
  mealDbLookup: 'https://www.themealdb.com/api/json/v1/1/lookup.php?i='
};

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function normalize(text) {
  return String(text).toLowerCase().replace(/[^a-z0-9]/g, '');
}

function getCategory(id) {
  return CATEGORIES.find((c) => c.id === id) || { name: 'Other', emoji: '🍽️', color: '#E72200' };
}

function formatMinutes(minutes) {
  if (!minutes) return '0 min';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h ? `${h} h${m ? ` ${m} min` : ''}` : `${m} min`;
}

async function fetchJSON(url, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP error ${response.status}`);
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function placeholderImage(emoji, color = '#E72200') {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${color}"/><stop offset="1" stop-color="#F6A93F"/>
    </linearGradient></defs>
    <rect width="400" height="300" fill="url(#g)"/>
    <circle cx="200" cy="150" r="88" fill="#ffffff" fill-opacity="0.18"/>
    <text x="200" y="165" font-size="96" text-anchor="middle" dominant-baseline="middle">${emoji}</text>
  </svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

async function getRecipes() {
  const recipes = RECIPES.map((r) => ({
    ...r,
    nutrition: { ...r.nutrition },
    image: r.image || null,
    liveFromApi: false
  }));

  let apiRecipes = null;

  try {
    const cached = sessionStorage.getItem(STORAGE_KEYS.recipeCache);
    if (cached) apiRecipes = JSON.parse(cached);
  } catch (err) {  }

  if (!apiRecipes) {
    try {
      const data = await fetchJSON(API.dummyRecipes);
      apiRecipes = data.recipes;
      sessionStorage.setItem(STORAGE_KEYS.recipeCache, JSON.stringify(apiRecipes));
    } catch (err) {
      console.warn('DummyJSON API unavailable, using local data only:', err.message);
    }
  }

  if (Array.isArray(apiRecipes)) {
    recipes.forEach((recipe) => {
      if (!recipe.apiMatch) return;
      const match = apiRecipes.find((api) => normalize(api.name).includes(recipe.apiMatch));
      if (!match) return;
      recipe.image = match.image;
      recipe.nutrition.calories = match.caloriesPerServing;
      recipe.prepTime = match.prepTimeMinutes;
      recipe.cookTime = match.cookTimeMinutes;
      recipe.rating = match.rating;
      recipe.cuisine = match.cuisine;
      recipe.liveFromApi = true;
    });
  }

  recipes.forEach((recipe) => {
    recipe.fallbackImage = placeholderImage(recipe.emoji, getCategory(recipe.category).color);
    if (!recipe.image) recipe.image = recipe.fallbackImage;
  });

  return { recipes, live: Array.isArray(apiRecipes) };
}

function getFavorites() {
  try {
    const stored = JSON.parse(localStorage.getItem(STORAGE_KEYS.favorites));
    return Array.isArray(stored) ? stored : [];
  } catch (err) {
    return [];
  }
}

function saveFavorites(list) {
  try {
    localStorage.setItem(STORAGE_KEYS.favorites, JSON.stringify(list));
  } catch (err) {
    showToast('Could not save favorites (storage is disabled).');
  }
}

function isFavorite(id) {
  return getFavorites().includes(id);
}

function toggleFavorite(id) {
  const favorites = getFavorites();
  const index = favorites.indexOf(id);
  const recipe = RECIPES.find((r) => r.id === id);
  const name = recipe ? recipe.title : 'Recipe';

  if (index === -1) {
    favorites.push(id);
    showToast(`❤️ ${name} added to favorites`);
  } else {
    favorites.splice(index, 1);
    showToast(`${name} removed from favorites`);
  }
  saveFavorites(favorites);
  updateFavoriteUI();

  document.dispatchEvent(new CustomEvent('favorites:changed', { detail: { id } }));
}

function updateFavoriteUI() {
  const favorites = getFavorites();

  document.querySelectorAll('[data-fav-id]').forEach((btn) => {
    const active = favorites.includes(btn.dataset.favId);
    const name = btn.dataset.favName || 'recipe';
    btn.setAttribute('aria-pressed', String(active));
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-label', active ? `Remove ${name} from favorites` : `Add ${name} to favorites`);
    const label = btn.querySelector('.fav-btn__text');
    if (label) label.textContent = active ? 'Saved to Favorites' : 'Add to Favorites';
  });

  document.querySelectorAll('[data-fav-count]').forEach((badge) => {
    badge.textContent = favorites.length;
    badge.hidden = favorites.length === 0;
  });
}

function showToast(message) {
  let toast = document.getElementById('toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'toast';
    toast.className = 'toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    document.body.appendChild(toast);
  }

  toast.innerHTML = `<img src="images/monster.png" alt="" aria-hidden="true" width="44" height="23"><span>${escapeHTML(message)}</span>`;
  toast.classList.add('is-visible');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('is-visible'), 2600);
}

function createRecipeCard(recipe) {
  const category = getCategory(recipe.category);
  const url = `recipe-details.html?id=${encodeURIComponent(recipe.id)}`;
  const totalTime = recipe.prepTime + recipe.cookTime;
  const dietTags = recipe.diets
    .map((d) => `<li class="tag">${escapeHTML(DIETS[d] || d)}</li>`)
    .join('');

  return `
    <article class="recipe-card">
      <div class="recipe-card__media">
        <img src="${recipe.image}" data-fallback="${recipe.fallbackImage}"
             alt="${escapeHTML(recipe.title)}" loading="lazy" width="400" height="300">
        <span class="chip chip--overlay">${category.emoji} ${escapeHTML(category.name)}</span>
      </div>
      <button class="fav-btn" type="button"
              data-fav-id="${recipe.id}" data-fav-name="${escapeHTML(recipe.title)}"
              aria-pressed="false" aria-label="Add ${escapeHTML(recipe.title)} to favorites"
              title="Add to Favorites">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M12 21s-7.5-4.6-9.6-9.2C.9 8.4 3 4.5 6.8 4.5c2.1 0 3.6 1.2 5.2 3 1.6-1.8 3.1-3 5.2-3 3.8 0 5.9 3.9 4.4 7.3C19.5 16.4 12 21 12 21z"/>
        </svg>
      </button>
      <div class="recipe-card__body">
        <h3 class="recipe-card__title"><a href="${url}">${escapeHTML(recipe.title)}</a></h3>
        <p class="recipe-card__desc">${escapeHTML(recipe.description)}</p>
        <ul class="recipe-card__meta" aria-label="Recipe facts">
          <li><span aria-hidden="true">⏱</span> ${formatMinutes(totalTime)}</li>
          <li><span aria-hidden="true">🔥</span> ${recipe.nutrition.calories} kcal</li>
          <li><span aria-hidden="true">★</span> ${Number(recipe.rating).toFixed(1)}</li>
        </ul>
        ${dietTags ? `<ul class="tag-list" aria-label="Dietary information">${dietTags}</ul>` : ''}
      </div>
    </article>`;
}

document.addEventListener('click', (event) => {
  const favButton = event.target.closest('[data-fav-id]');
  if (favButton) toggleFavorite(favButton.dataset.favId);
});

document.addEventListener('error', (event) => {
  const img = event.target;
  if (img.tagName !== 'IMG') return;
  if (img.hasAttribute('data-remove-on-error')) {
    (img.closest('[data-gallery-item]') || img).remove();
  } else if (img.dataset.fallback && img.src !== img.dataset.fallback) {
    img.src = img.dataset.fallback;
  }
}, true);

function initNavigation() {
  const toggle = document.querySelector('.nav-toggle');
  const menu = document.getElementById('primary-menu');
  if (!toggle || !menu) return;

  const setOpen = (open) => {
    toggle.setAttribute('aria-expanded', String(open));
    toggle.querySelector('.sr-only').textContent = open ? 'Close menu' : 'Open menu';
    menu.classList.toggle('is-open', open);
  };

  toggle.addEventListener('click', () => {
    setOpen(toggle.getAttribute('aria-expanded') !== 'true');
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.classList.contains('is-open')) {
      setOpen(false);
      toggle.focus();
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initNavigation();
  updateFavoriteUI();
  document.querySelectorAll('[data-year]').forEach((el) => {
    el.textContent = new Date().getFullYear();
  });
});
