'use strict';

const FEATURED_IDS = ['mansaf', 'maqluba', 'fattoush'];

document.addEventListener('DOMContentLoaded', async () => {
  loadRecipeOfDay();

  const { recipes } = await getRecipes();
  renderFeatured(recipes);
  updateCategoryCards(recipes);
  updateHeroCollage(recipes);
});

function renderFeatured(recipes) {
  const grid = document.getElementById('featured-grid');
  const featured = FEATURED_IDS
    .map((id) => recipes.find((r) => r.id === id))
    .filter(Boolean);

  grid.innerHTML = featured.map(createRecipeCard).join('');
  updateFavoriteUI();
}

function updateCategoryCards(recipes) {
  CATEGORIES.forEach((category) => {
    const inCategory = recipes.filter((r) => r.category === category.id);

    const countEl = document.querySelector(`[data-category-count="${category.id}"]`);
    if (countEl) countEl.textContent = `${inCategory.length} recipes`;

    const withPhoto = inCategory.find((r) => r.image && r.image !== r.fallbackImage);
    const img = document.querySelector(`[data-category-img="${category.id}"]`);
    if (img && withPhoto) {
      img.dataset.fallback = img.getAttribute('src');
      img.src = withPhoto.image;
    }
  });
}

function updateHeroCollage(recipes) {
  const picks = ['mansaf', 'tabbouleh', 'basbousa']
    .map((id) => recipes.find((r) => r.id === id && r.image !== r.fallbackImage))
    .filter(Boolean);

  picks.forEach((recipe, index) => {
    const img = document.querySelector(`[data-hero-img="${index}"]`);
    if (!img) return;
    img.dataset.fallback = img.getAttribute('src');
    img.src = recipe.image;
  });
}

const ARAB_CUISINES = ['Egyptian', 'Moroccan', 'Tunisian', 'Algerian', 'Libyan', 'Syrian',
  'Lebanese', 'Jordanian', 'Palestinian', 'Iraqi', 'Saudi Arabian', 'Yemeni', 'Emirati'];

function dayNumber() {
  return Math.floor(Date.now() / 86400000);
}

async function fetchArabMealOfDay() {
  const results = await Promise.allSettled(
    ARAB_CUISINES.map((area) => fetchJSON(API.mealDbByArea + encodeURIComponent(area)))
  );
  const meals = results
    .filter((r) => r.status === 'fulfilled' && r.value && Array.isArray(r.value.meals))
    .flatMap((r) => r.value.meals);

  if (meals.length === 0) {
    if (results.every((r) => r.status === 'rejected')) throw new Error('TheMealDB unreachable');
    return null;
  }

  meals.sort((a, b) => a.idMeal - b.idMeal);
  const pick = meals[dayNumber() % meals.length];
  const details = await fetchJSON(API.mealDbLookup + encodeURIComponent(pick.idMeal));
  return details.meals ? details.meals[0] : null;
}

async function loadRecipeOfDay() {
  const container = document.getElementById('rotd-content');
  const today = new Date().toISOString().slice(0, 10);
  let meal = null;

  try {
    const cached = JSON.parse(localStorage.getItem(STORAGE_KEYS.recipeOfDay));
    if (cached && cached.date === today) meal = cached.meal;
  } catch (err) {  }

  if (!meal) {
    try {
      meal = await fetchArabMealOfDay();
      if (meal) localStorage.setItem(STORAGE_KEYS.recipeOfDay, JSON.stringify({ date: today, meal }));
    } catch (err) {
      console.warn('TheMealDB unavailable:', err.message);
    }
  }

  container.setAttribute('aria-busy', 'false');
  if (meal) {
    renderMeal(container, meal);
  } else {
    renderOfflineRecipeOfDay(container);
  }
}

function getYouTubeId(url) {
  try {
    const parsed = new URL(url);
    if (parsed.hostname.includes('youtu.be')) return parsed.pathname.slice(1);
    return parsed.searchParams.get('v');
  } catch (err) {
    return null;
  }
}

function getMealIngredients(meal) {
  const list = [];
  for (let i = 1; i <= 20; i++) {
    const name = meal[`strIngredient${i}`];
    const measure = meal[`strMeasure${i}`];
    if (name && name.trim()) list.push(`${(measure || '').trim()} ${name.trim()}`.trim());
  }
  return list;
}

function renderMeal(container, meal) {
  const videoId = meal.strYoutube ? getYouTubeId(meal.strYoutube) : null;
  const ingredients = getMealIngredients(meal);
  const instructions = (meal.strInstructions || '').trim();
  const shortText = instructions.length > 320 ? `${instructions.slice(0, 320)}…` : instructions;

  container.innerHTML = `
    <div class="rotd__video">
      ${videoId ? `
        <iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(videoId)}"
                title="Video: how to cook ${escapeHTML(meal.strMeal)}"
                loading="lazy" allowfullscreen
                allow="accelerometer; encrypted-media; gyroscope; picture-in-picture"></iframe>`
      : `<img src="${escapeHTML(meal.strMealThumb)}" alt="${escapeHTML(meal.strMeal)}">`}
    </div>
    <div class="rotd__info">
      <div class="chip-row">
        <span class="chip">${escapeHTML(meal.strCategory || 'Recipe')}</span>
        ${meal.strArea ? `<span class="chip chip--green">${escapeHTML(meal.strArea)} cuisine</span>` : ''}
      </div>
      <h3 class="rotd__title">${escapeHTML(meal.strMeal)}</h3>
      <p>${escapeHTML(shortText)}</p>
      <details class="rotd__details">
        <summary>Show ${ingredients.length} ingredients</summary>
        <ul class="rotd__ingredients">
          ${ingredients.map((i) => `<li>${escapeHTML(i)}</li>`).join('')}
        </ul>
      </details>
      <div class="rotd__actions">
        <a class="btn btn--primary" href="${escapeHTML(meal.strYoutube || `https://www.youtube.com/results?search_query=${encodeURIComponent(meal.strMeal + ' recipe')}`)}" target="_blank" rel="noopener noreferrer">
          ▶ ${meal.strYoutube ? 'Watch on YouTube' : 'Find a video'}<span class="sr-only"> (opens in a new tab)</span>
        </a>
        ${meal.strSource ? `<a class="btn btn--ghost" href="${escapeHTML(meal.strSource)}" target="_blank" rel="noopener noreferrer">Full recipe<span class="sr-only"> (opens in a new tab)</span></a>` : ''}
      </div>
      <p class="source-note">Live from TheMealDB API · a new Arab dish every day</p>
    </div>`;
}

function renderOfflineRecipeOfDay(container) {
  const dayIndex = new Date().getDate() % RECIPES.length;
  const recipe = RECIPES[dayIndex];
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(recipe.title + ' recipe')}`;

  container.innerHTML = `
    <div class="rotd__video">
      <img src="${placeholderImage(recipe.emoji, getCategory(recipe.category).color)}" alt="${escapeHTML(recipe.title)}">
    </div>
    <div class="rotd__info">
      <div class="chip-row"><span class="chip">${escapeHTML(getCategory(recipe.category).name)}</span></div>
      <h3 class="rotd__title">${escapeHTML(recipe.title)}</h3>
      <p>${escapeHTML(recipe.description)}</p>
      <div class="rotd__actions">
        <a class="btn btn--primary" href="recipe-details.html?id=${recipe.id}">View recipe</a>
        <a class="btn btn--ghost" href="${searchUrl}" target="_blank" rel="noopener noreferrer">▶ Find a video<span class="sr-only"> (opens in a new tab)</span></a>
      </div>
      <p class="source-note">Offline mode: the live API could not be reached.</p>
    </div>`;
}
