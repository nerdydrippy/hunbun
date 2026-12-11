'use strict';

let allRecipes = [];
let showFavoritesOnly = false;

const ui = {
  form: document.getElementById('filter-form'),
  search: document.getElementById('search'),
  category: document.getElementById('category'),
  diet: document.getElementById('diet'),
  maxPrep: document.getElementById('max-prep'),
  maxPrepOut: document.getElementById('max-prep-out'),
  maxCal: document.getElementById('max-cal'),
  maxCalOut: document.getElementById('max-cal-out'),
  sort: document.getElementById('sort'),
  grid: document.getElementById('recipe-grid'),
  count: document.getElementById('results-title'),
  empty: document.getElementById('empty-state'),
  activeFilters: document.getElementById('active-filters'),
  apiStatus: document.getElementById('api-status')
};

document.addEventListener('DOMContentLoaded', async () => {
  populateSelects();
  readUrlParams();

  const { recipes, live } = await getRecipes();
  allRecipes = recipes;

  ui.apiStatus.innerHTML = `<span class="api-dot" aria-hidden="true"></span>${live ? 'Connected to DummyJSON' : 'Offline'}`;
  ui.apiStatus.classList.add(live ? 'is-live' : 'is-offline');

  configureSliders();
  bindEvents();
  applyFilters();
});

function populateSelects() {
  CATEGORIES.forEach((c) => ui.category.add(new Option(`${c.emoji} ${c.name}`, c.id)));
  Object.entries(DIETS).forEach(([value, label]) => ui.diet.add(new Option(label, value)));
}

function readUrlParams() {
  const params = new URLSearchParams(window.location.search);
  if (params.get('q')) ui.search.value = params.get('q');
  if (params.get('category')) ui.category.value = params.get('category');
  if (params.get('diet')) ui.diet.value = params.get('diet');
  if (params.get('favorites') === '1') showFavoritesOnly = true;
}

function configureSliders() {
  const maxCalories = Math.max(...allRecipes.map((r) => r.nutrition.calories));
  const maxPrep = Math.max(...allRecipes.map((r) => r.prepTime));
  ui.maxCal.max = Math.ceil(maxCalories / 25) * 25;
  ui.maxCal.value = ui.maxCal.max;
  ui.maxPrep.max = Math.max(Math.ceil(maxPrep / 5) * 5, 10);
  ui.maxPrep.value = ui.maxPrep.max;
  updateSliderLabels();
}

function updateSliderLabels() {
  ui.maxPrepOut.textContent = `${ui.maxPrep.value} min`;
  ui.maxCalOut.textContent = `${ui.maxCal.value} kcal`;
}

function bindEvents() {
  let debounceTimer;
  ui.form.addEventListener('input', (event) => {
    updateSliderLabels();
    if (event.target === ui.search) {
      clearTimeout(debounceTimer);
      debounceTimer = setTimeout(applyFilters, 200);
    } else {
      applyFilters();
    }
  });

  ui.sort.addEventListener('change', applyFilters);

  ui.form.addEventListener('submit', (event) => event.preventDefault());

  ui.form.addEventListener('reset', () => setTimeout(() => {
    ui.maxCal.value = ui.maxCal.max;
    ui.maxPrep.value = ui.maxPrep.max;
    showFavoritesOnly = false;
    updateSliderLabels();
    history.replaceState(null, '', 'recipes.html');
    applyFilters();
  }, 0));

  document.getElementById('clear-filters').addEventListener('click', () => ui.form.reset());

  ui.activeFilters.addEventListener('click', (event) => {
    const chip = event.target.closest('[data-clear]');
    if (!chip) return;
    const field = chip.dataset.clear;
    if (field === 'search') ui.search.value = '';
    if (field === 'category') ui.category.value = 'all';
    if (field === 'diet') ui.diet.value = 'all';
    if (field === 'maxPrep') ui.maxPrep.value = ui.maxPrep.max;
    if (field === 'maxCal') ui.maxCal.value = ui.maxCal.max;
    if (field === 'favorites') showFavoritesOnly = false;
    updateSliderLabels();
    applyFilters();
  });

  document.addEventListener('favorites:changed', () => {
    if (showFavoritesOnly) applyFilters();
  });
}

function applyFilters() {
  const query = ui.search.value.trim().toLowerCase();
  const category = ui.category.value;
  const diet = ui.diet.value;
  const maxPrep = Number(ui.maxPrep.value);
  const maxCal = Number(ui.maxCal.value);
  const favoritesOnly = showFavoritesOnly;
  const favorites = getFavorites();

  const results = allRecipes.filter((recipe) => {
    if (query) {
      const haystack = [
        recipe.title,
        recipe.description,
        getCategory(recipe.category).name,
        ...recipe.ingredients.map((i) => i.item),
        ...recipe.diets.map((d) => DIETS[d])
      ].join(' ').toLowerCase();
      if (!haystack.includes(query)) return false;
    }
    if (category !== 'all' && recipe.category !== category) return false;
    if (diet !== 'all' && !recipe.diets.includes(diet)) return false;
    if (recipe.prepTime > maxPrep) return false;
    if (recipe.nutrition.calories > maxCal) return false;
    if (favoritesOnly && !favorites.includes(recipe.id)) return false;
    return true;
  });

  sortRecipes(results, ui.sort.value);
  renderGrid(results);
  renderActiveFilters({ query, category, diet, maxPrep, maxCal, favoritesOnly });
}

function sortRecipes(list, mode) {
  const compare = {
    'name-asc': (a, b) => a.title.localeCompare(b.title),
    'name-desc': (a, b) => b.title.localeCompare(a.title),
    'cal-asc': (a, b) => a.nutrition.calories - b.nutrition.calories,
    'cal-desc': (a, b) => b.nutrition.calories - a.nutrition.calories,
    'prep-asc': (a, b) => a.prepTime - b.prepTime,
    'prep-desc': (a, b) => b.prepTime - a.prepTime,
    'rating-desc': (a, b) => b.rating - a.rating
  };
  return list.sort(compare[mode] || compare['name-asc']);
}

function renderGrid(results) {
  ui.grid.innerHTML = results.map(createRecipeCard).join('');
  ui.empty.hidden = results.length > 0;
  ui.count.textContent = `${results.length} ${results.length === 1 ? 'recipe' : 'recipes'} found`;
  updateFavoriteUI();
}

function renderActiveFilters(f) {
  const chips = [];
  if (f.query) chips.push(['search', `“${f.query}”`]);
  if (f.category !== 'all') chips.push(['category', getCategory(f.category).name]);
  if (f.diet !== 'all') chips.push(['diet', DIETS[f.diet]]);
  if (f.maxPrep < Number(ui.maxPrep.max)) chips.push(['maxPrep', `≤ ${f.maxPrep} min prep`]);
  if (f.maxCal < Number(ui.maxCal.max)) chips.push(['maxCal', `≤ ${f.maxCal} kcal`]);
  if (f.favoritesOnly) chips.push(['favorites', '♥ Favorites']);

  ui.activeFilters.innerHTML = chips.map(([field, label]) => `
    <button type="button" class="chip chip--removable" data-clear="${field}"
            aria-label="Remove filter: ${escapeHTML(label)}">
      ${escapeHTML(label)} <span aria-hidden="true">×</span>
    </button>`).join('');
}
