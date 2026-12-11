'use strict';

const LIVE_COUNT = 6;
const TOTAL_API_RECIPES = 50;

const els = {
  refresh: document.getElementById('refresh-btn'),
  updated: document.getElementById('last-updated'),
  stats: document.getElementById('nutrition-stats'),
  liveStatus: document.getElementById('live-status'),
  liveGrid: document.getElementById('live-grid'),
  lookupForm: document.getElementById('lookup-form'),
  lookupInput: document.getElementById('lookup-input'),
  lookupStatus: document.getElementById('lookup-status'),
  lookupGrid: document.getElementById('lookup-grid')
};

document.addEventListener('DOMContentLoaded', () => {
  els.refresh.addEventListener('click', loadLiveRecipes);

  els.lookupForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const query = els.lookupInput.value.trim();
    if (query.length < 2) {
      showStatus(els.lookupStatus, 'Please type at least 2 characters.', 'error');
      els.lookupInput.focus();
      return;
    }
    lookupIngredient(query);
  });

  document.querySelectorAll('[data-quick]').forEach((btn) => {
    btn.addEventListener('click', () => {
      els.lookupInput.value = btn.dataset.quick;
      lookupIngredient(btn.dataset.quick);
    });
  });

  loadLiveRecipes();
});

function showStatus(el, message, type = 'info') {
  el.hidden = !message;
  el.className = `status-message status-message--${type}`;
  el.innerHTML = message;
}

function calorieLevel(kcal) {
  if (kcal < 300) return { cls: 'low', label: 'Light' };
  if (kcal < 500) return { cls: 'mid', label: 'Moderate' };
  return { cls: 'high', label: 'Hearty' };
}

function skeletons(count) {
  return Array.from({ length: count }, () => '<div class="skeleton-card skeleton-card--short"></div>').join('');
}

async function loadLiveRecipes() {
  els.refresh.disabled = true;
  els.refresh.classList.add('is-loading');
  els.liveGrid.setAttribute('aria-busy', 'true');
  els.liveGrid.innerHTML = skeletons(LIVE_COUNT);
  showStatus(els.liveStatus, '');

  const skip = Math.floor(Math.random() * (TOTAL_API_RECIPES - LIVE_COUNT));
  const fields = 'name,image,caloriesPerServing,cuisine,mealType,prepTimeMinutes,cookTimeMinutes,servings,difficulty,rating';
  const url = `https://dummyjson.com/recipes?limit=${LIVE_COUNT}&skip=${skip}&select=${fields}`;

  try {
    const data = await fetchJSON(url);
    if (!data.recipes || data.recipes.length === 0) throw new Error('No recipes returned');
    renderLiveRecipes(data.recipes, true);
    els.updated.textContent = `Last updated ${new Date().toLocaleTimeString()}`;
  } catch (err) {
    console.error('Live recipe request failed:', err);
    showStatus(els.liveStatus,
      `⚠️ Could not reach the recipe API (${escapeHTML(err.name === 'AbortError' ? 'request timed out' : err.message)}). Showing offline sample data. <button type="button" class="btn-text" id="retry-live">Try again</button>`,
      'error');
    document.getElementById('retry-live').addEventListener('click', loadLiveRecipes);

    const offline = [...RECIPES].sort(() => Math.random() - 0.5).slice(0, LIVE_COUNT).map((r) => ({
      name: r.title,
      image: placeholderImage(r.emoji, getCategory(r.category).color),
      caloriesPerServing: r.nutrition.calories,
      cuisine: getCategory(r.category).name,
      mealType: [],
      prepTimeMinutes: r.prepTime,
      cookTimeMinutes: r.cookTime,
      servings: r.servings,
      difficulty: r.difficulty,
      rating: r.rating
    }));
    renderLiveRecipes(offline, false);
  } finally {
    els.refresh.disabled = false;
    els.refresh.classList.remove('is-loading');
    els.liveGrid.setAttribute('aria-busy', 'false');
  }
}

function renderLiveRecipes(recipes, live) {
  const MAX_KCAL = 800;

  els.liveGrid.innerHTML = recipes.map((r) => {
    const level = calorieLevel(r.caloriesPerServing);
    const width = Math.min((r.caloriesPerServing / MAX_KCAL) * 100, 100);
    return `
      <article class="nutri-card">
        <img src="${escapeHTML(r.image)}" alt="${escapeHTML(r.name)}" loading="lazy" width="400" height="300"
             data-fallback="${placeholderImage('🍽️')}">
        <div class="nutri-card__body">
          <p class="nutri-card__cuisine">${escapeHTML(r.cuisine)}${r.mealType && r.mealType.length ? ` · ${escapeHTML(r.mealType.join(', '))}` : ''}</p>
          <h3>${escapeHTML(r.name)}</h3>
          <div class="kcal">
            <span class="kcal__value">${r.caloriesPerServing}</span>
            <span class="kcal__unit">kcal / serving</span>
            <span class="level level--${level.cls}">${level.label}</span>
          </div>
          <div class="meter" role="meter" aria-valuemin="0" aria-valuemax="${MAX_KCAL}"
               aria-valuenow="${r.caloriesPerServing}" aria-label="Calories per serving">
            <span class="meter__fill meter__fill--${level.cls}" style="width:${width}%"></span>
          </div>
          <ul class="nutri-card__facts">
            <li><strong>${r.prepTimeMinutes + r.cookTimeMinutes}</strong> min total</li>
            <li><strong>${r.servings}</strong> servings</li>
            <li><strong>★ ${Number(r.rating).toFixed(1)}</strong></li>
            <li><strong>${escapeHTML(r.difficulty)}</strong></li>
          </ul>
        </div>
      </article>`;
  }).join('');

  renderStats(recipes, live);
}

function renderStats(recipes, live) {
  const calories = recipes.map((r) => r.caloriesPerServing);
  const average = Math.round(calories.reduce((sum, c) => sum + c, 0) / calories.length);
  const lightest = recipes[calories.indexOf(Math.min(...calories))];
  const heaviest = recipes[calories.indexOf(Math.max(...calories))];

  els.stats.innerHTML = `
    <div class="stat"><span class="stat__value">${average}</span><span class="stat__label">Average kcal / serving</span></div>
    <div class="stat"><span class="stat__value">${lightest.caloriesPerServing}</span><span class="stat__label">Lightest: ${escapeHTML(lightest.name)}</span></div>
    <div class="stat"><span class="stat__value">${heaviest.caloriesPerServing}</span><span class="stat__label">Heartiest: ${escapeHTML(heaviest.name)}</span></div>
    <div class="stat"><span class="stat__value">${live ? 'Live' : 'Offline'}</span><span class="stat__label">${live ? 'DummyJSON API' : 'Sample data'}</span></div>`;
}

async function lookupIngredient(query) {
  els.lookupGrid.innerHTML = skeletons(3);
  showStatus(els.lookupStatus, `Searching Open Food Facts for “${escapeHTML(query)}”…`, 'info');

  const fields = 'code,product_name,brands,image_front_small_url,nutriments,nutrition_grades';
  const url = `https://world.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(query)}`
            + `&search_simple=1&action=process&json=1&page_size=12&fields=${fields}`;

  try {
    const data = await fetchJSON(url, 12000);

    const products = (data.products || [])
      .filter((p) => p.product_name && p.nutriments && p.nutriments['energy-kcal_100g'] !== undefined)
      .slice(0, 6);

    if (products.length === 0) {
      els.lookupGrid.innerHTML = '';
      showStatus(els.lookupStatus, `No nutrition data found for “${escapeHTML(query)}”. Try a simpler word.`, 'info');
      return;
    }
    showStatus(els.lookupStatus, `Showing ${products.length} products for “${escapeHTML(query)}” (values per 100 g).`, 'success');
    renderProducts(products);
  } catch (err) {
    els.lookupGrid.innerHTML = '';
    showStatus(els.lookupStatus,
      `⚠️ The Open Food Facts API did not respond (${escapeHTML(err.name === 'AbortError' ? 'timed out' : err.message)}). Please try again in a moment.`,
      'error');
  }
}

function renderProducts(products) {
  const value = (n, key) => {
    const v = n[key];
    return v === undefined || v === '' ? '–' : Math.round(Number(v) * 10) / 10;
  };

  els.lookupGrid.innerHTML = products.map((p) => {
    const n = p.nutriments;
    const grade = (p.nutrition_grades || '').toLowerCase();
    const gradeBadge = /^[a-e]$/.test(grade)
      ? `<span class="nutriscore nutriscore--${grade}" title="Nutri-Score ${grade.toUpperCase()}">Nutri-Score ${grade.toUpperCase()}</span>`
      : '';
    return `
      <article class="product-card">
        <img src="${escapeHTML(p.image_front_small_url || placeholderImage('🥫', '#FE6B01'))}"
             data-fallback="${placeholderImage('🥫', '#FE6B01')}" alt="${escapeHTML(p.product_name)} packaging" loading="lazy">
        <div>
          <h3>${escapeHTML(p.product_name)}</h3>
          <p class="muted">${escapeHTML(p.brands || 'Unbranded')}</p>
          ${gradeBadge}
          <dl class="macro-list">
            <div><dt>Energy</dt><dd>${value(n, 'energy-kcal_100g')} kcal</dd></div>
            <div><dt>Protein</dt><dd>${value(n, 'proteins_100g')} g</dd></div>
            <div><dt>Carbs</dt><dd>${value(n, 'carbohydrates_100g')} g</dd></div>
            <div><dt>Fat</dt><dd>${value(n, 'fat_100g')} g</dd></div>
            <div><dt>Fiber</dt><dd>${value(n, 'fiber_100g')} g</dd></div>
            <div><dt>Sugar</dt><dd>${value(n, 'sugars_100g')} g</dd></div>
          </dl>
        </div>
      </article>`;
  }).join('');
}
