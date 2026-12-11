'use strict';

const MIN_SERVINGS = 1;
const MAX_SERVINGS = 5;

const state = {
  recipe: null,
  servings: 4,
  nutritionCalculated: false
};

document.addEventListener('DOMContentLoaded', async () => {
  const params = new URLSearchParams(window.location.search);

  const id = params.get('id') || RECIPES[0].id;

  const { recipes } = await getRecipes();
  const recipe = recipes.find((r) => r.id === id);

  if (!recipe) {
    document.getElementById('recipe').hidden = true;
    document.getElementById('not-found').hidden = false;
    return;
  }

  state.recipe = recipe;

  state.servings = Math.min(Math.max(recipe.servings, MIN_SERVINGS), MAX_SERVINGS);

  renderSummary(recipe);
  renderGallery(recipe);
  renderIngredients(recipe);
  renderSteps(recipe);
  renderNutritionGrid(recipe);
  renderRelated(recipes, recipe);
  bindEvents();
  updateServingsUI();
  updateFavoriteUI();

  document.getElementById('recipe').setAttribute('aria-busy', 'false');
});

function renderSummary(recipe) {
  const category = getCategory(recipe.category);
  document.title = `${recipe.title} | Hun Bun`;
  document.getElementById('crumb-current').textContent = recipe.title;
  document.getElementById('recipe-title').textContent = recipe.title;
  document.getElementById('recipe-description').textContent = recipe.description;

  if (recipe.source) {
    const credit = document.getElementById('recipe-source');
    credit.innerHTML = `Adapted from <a href="${escapeHTML(recipe.source.url)}" target="_blank" rel="noopener noreferrer">${escapeHTML(recipe.source.name)}<span class="sr-only"> (opens in a new tab)</span></a>`;
    credit.hidden = false;
  }

  const credits = (recipe.photoCredits || []).slice(0, 2);
  if (credits.length) {
    const photoCredit = document.getElementById('photo-credit');
    photoCredit.innerHTML = 'Photo sources: ' + credits.map((c, i) => {
      const label = `${i + 1}. ${escapeHTML(c.author)}`;
      const licence = c.license ? ` (${escapeHTML(c.license)})` : '';
      return c.page
        ? `<a href="${escapeHTML(c.page)}" target="_blank" rel="noopener noreferrer">${label}<span class="sr-only"> (opens in a new tab)</span></a>${licence}`
        : `${label}${licence}`;
    }).join(' · ');
    photoCredit.hidden = false;
  }

  const categoryLink = document.getElementById('recipe-category');
  categoryLink.textContent = `${category.emoji} ${category.name}`;
  categoryLink.href = `recipes.html?category=${category.id}`;
  document.getElementById('recipe-difficulty').textContent = recipe.difficulty;

  document.getElementById('fact-prep').textContent = formatMinutes(recipe.prepTime);
  document.getElementById('fact-cook').textContent = recipe.cookTime ? formatMinutes(recipe.cookTime) : 'No cooking';
  document.getElementById('fact-total').textContent = formatMinutes(recipe.prepTime + recipe.cookTime);
  document.getElementById('fact-rating').textContent = `★ ${Number(recipe.rating).toFixed(1)}`;

  document.getElementById('recipe-diets').innerHTML = recipe.diets
    .map((d) => `<li class="tag">${escapeHTML(DIETS[d])}</li>`).join('');

  const favButton = document.getElementById('fav-button');
  favButton.dataset.favId = recipe.id;
  favButton.dataset.favName = recipe.title;
}

const MAX_PHOTOS = 2;

function renderGallery(recipe) {
  const photos = [
    { src: recipe.image, alt: `${recipe.title}, photo 1`, label: 'Photo 1' },
    ...(recipe.morePhotos || []).map((src, i) => ({ src, alt: `${recipe.title}, photo ${i + 2}`, label: `Photo ${i + 2}`, optional: true }))
  ].slice(0, MAX_PHOTOS);

  const thumbs = document.getElementById('gallery-thumbs');

  thumbs.hidden = photos.length < 2;
  thumbs.innerHTML = photos.map((photo, index) => `
    <button type="button" class="gallery__thumb" data-gallery-item
            data-index="${index}" aria-pressed="${index === 0}" aria-label="Show photo: ${escapeHTML(photo.label)}">
      <img src="${photo.src}" alt="" ${photo.optional ? 'data-remove-on-error' : `data-fallback="${recipe.fallbackImage}"`}>
    </button>`).join('');

  const main = document.getElementById('gallery-main');
  main.dataset.fallback = recipe.fallbackImage;

  const show = (index) => {
    const photo = photos[index];
    main.src = photo.src;
    main.alt = photo.alt;
    thumbs.querySelectorAll('.gallery__thumb').forEach((btn) => {
      btn.setAttribute('aria-pressed', String(Number(btn.dataset.index) === index));
    });
  };

  thumbs.addEventListener('click', (event) => {
    const btn = event.target.closest('.gallery__thumb');
    if (btn) show(Number(btn.dataset.index));
  });

  show(0);
}

function renderIngredients(recipe) {
  const list = document.getElementById('ingredient-list');

  list.innerHTML = recipe.ingredients.map((ing, index) => `
    <li class="checklist__item">
      <input type="checkbox" id="ing-${index}">
      <label for="ing-${index}">
        <span class="qty" data-base-qty="${ing.qty ?? ''}" data-unit="${escapeHTML(ing.unit)}"></span>
        <span class="ingredient-name">${escapeHTML(ing.item)}</span>
      </label>
    </li>`).join('');

  list.addEventListener('change', (event) => {
    if (event.target.type !== 'checkbox') return;
    const item = event.target.closest('.checklist__item');
    item.classList.toggle('is-checked', event.target.checked);
    updateChecklistProgress();
  });

  updateChecklistProgress();
}

function updateChecklistProgress() {
  const boxes = document.querySelectorAll('#ingredient-list input[type="checkbox"]');
  const done = [...boxes].filter((box) => box.checked).length;
  document.getElementById('ingredient-progress').textContent =
    done === boxes.length && done > 0 ? '✓ All ingredients ready!' : `${done} of ${boxes.length} ready`;
}

function formatQuantity(value, unit) {
  if (value === null || Number.isNaN(value)) return '';

  if (unit === 'g' || unit === 'ml') return String(Math.round(value));

  const fractions = [[0, ''], [0.25, '¼'], [1 / 3, '⅓'], [0.5, '½'], [2 / 3, '⅔'], [0.75, '¾'], [1, '']];
  const whole = Math.floor(value);
  const remainder = value - whole;

  let best = fractions[0];
  fractions.forEach((f) => {
    if (Math.abs(remainder - f[0]) < Math.abs(remainder - best[0])) best = f;
  });

  if (Math.abs(remainder - best[0]) > 0.08) {
    return String(Math.round(value * 10) / 10);
  }
  const wholePart = best[0] === 1 ? whole + 1 : whole;
  const text = `${wholePart || ''}${best[1]}`;
  return text || '0';
}

function updateQuantities() {
  const factor = state.servings / state.recipe.servings;

  document.querySelectorAll('#ingredient-list .qty').forEach((span) => {
    const base = span.dataset.baseQty;
    if (base === '') { span.textContent = ''; return; }
    const unit = span.dataset.unit;
    const scaled = Number(base) * factor;
    const amount = formatQuantity(scaled, unit);

    let unitText = unit;
    if (unit === 'clove' || unit === 'cloves') unitText = scaled > 1 ? 'cloves' : 'clove';
    span.textContent = unitText ? `${amount} ${unitText}` : amount;
  });
}

function updateServingsUI() {
  document.getElementById('servings-value').textContent = state.servings;
  document.getElementById('servings-minus').disabled = state.servings <= MIN_SERVINGS;
  document.getElementById('servings-plus').disabled = state.servings >= MAX_SERVINGS;
  updateQuantities();

  if (state.nutritionCalculated) calculateNutrition();
}

function changeServings(delta) {
  const next = state.servings + delta;
  if (next < MIN_SERVINGS || next > MAX_SERVINGS) return;
  state.servings = next;
  updateServingsUI();
}

function renderSteps(recipe) {
  const list = document.getElementById('step-list');
  list.innerHTML = recipe.steps.map((step, index) => `
    <li>
      <button type="button" class="step" aria-pressed="false">
        <span class="step__num" aria-hidden="true">${index + 1}</span>
        <span class="step__text"><span class="sr-only">Step ${index + 1}: </span>${escapeHTML(step)}</span>
      </button>
    </li>`).join('');

  list.addEventListener('click', (event) => {
    const step = event.target.closest('.step');
    if (!step) return;
    const done = step.getAttribute('aria-pressed') !== 'true';
    step.setAttribute('aria-pressed', String(done));
  });
}

const NUTRIENTS = [
  { key: 'calories', label: 'Calories', unit: 'kcal' },
  { key: 'protein', label: 'Protein', unit: 'g' },
  { key: 'carbs', label: 'Carbs', unit: 'g' },
  { key: 'fat', label: 'Fat', unit: 'g' },
  { key: 'fiber', label: 'Fiber', unit: 'g' },
  { key: 'sugar', label: 'Sugar', unit: 'g' }
];

function renderNutritionGrid(recipe) {
  document.getElementById('nutrition-grid').innerHTML = NUTRIENTS.map((n) => `
    <div class="nutrient nutrient--${n.key}">
      <span class="nutrient__value">${recipe.nutrition[n.key]}<small>${n.unit}</small></span>
      <span class="nutrient__label">${n.label}</span>
    </div>`).join('');

  document.getElementById('nutrition-source').textContent = recipe.liveFromApi
    ? 'Per serving · calories live from the DummyJSON Recipes API, macros from our recipe database'
    : 'Per serving · offline values from our recipe database';
}

function calculateNutrition() {
  const { nutrition } = state.recipe;
  const servings = state.servings;
  state.nutritionCalculated = true;

  const rows = NUTRIENTS.map((n) => {
    const total = Math.round(nutrition[n.key] * servings);
    const dv = Math.round((nutrition[n.key] / DAILY_VALUES[n.key]) * 100);
    return `
      <tr>
        <th scope="row">${n.label}</th>
        <td>${nutrition[n.key]} ${n.unit}</td>
        <td>${total} ${n.unit}</td>
        <td>
          <div class="dv-bar" role="img" aria-label="${dv}% of daily value per serving">
            <span style="width:${Math.min(dv, 100)}%"></span>
          </div>
          <span class="dv-text">${dv}%</span>
        </td>
      </tr>`;
  }).join('');

  const proteinKcal = nutrition.protein * 4;
  const carbKcal = nutrition.carbs * 4;
  const fatKcal = nutrition.fat * 9;
  const macroTotal = proteinKcal + carbKcal + fatKcal || 1;
  const pct = (kcal) => Math.round((kcal / macroTotal) * 100);

  const result = document.getElementById('nutrition-result');
  result.hidden = false;
  result.innerHTML = `
    <h3>Nutrition for ${servings} ${servings === 1 ? 'serving' : 'servings'}</h3>
    <div class="table-wrap">
      <table class="nutrition-table">
        <caption class="sr-only">Nutrition per serving, total for ${servings} servings, and percent daily value</caption>
        <thead>
          <tr><th scope="col">Nutrient</th><th scope="col">Per serving</th>
              <th scope="col">Total (${servings})</th><th scope="col">% Daily value*</th></tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>
    <h4>Where the calories come from</h4>
    <div class="macro-bar" role="img"
         aria-label="Protein ${pct(proteinKcal)}%, carbohydrates ${pct(carbKcal)}%, fat ${pct(fatKcal)}% of calories">
      <span class="macro-bar__protein" style="width:${pct(proteinKcal)}%"></span>
      <span class="macro-bar__carbs" style="width:${pct(carbKcal)}%"></span>
      <span class="macro-bar__fat" style="width:${pct(fatKcal)}%"></span>
    </div>
    <ul class="macro-legend">
      <li><span class="dot dot--protein"></span>Protein ${pct(proteinKcal)}%</li>
      <li><span class="dot dot--carbs"></span>Carbs ${pct(carbKcal)}%</li>
      <li><span class="dot dot--fat"></span>Fat ${pct(fatKcal)}%</li>
    </ul>
    <p class="source-note">*Percent Daily Values per serving, based on a 2,000 kcal diet.</p>`;
}

function renderRelated(recipes, current) {
  const related = recipes
    .filter((r) => r.category === current.category && r.id !== current.id)
    .slice(0, 3);
  document.getElementById('related-grid').innerHTML = related.map(createRecipeCard).join('');
}

function bindEvents() {
  document.getElementById('servings-minus').addEventListener('click', () => changeServings(-1));
  document.getElementById('servings-plus').addEventListener('click', () => changeServings(1));

  document.getElementById('calc-nutrition').addEventListener('click', () => {
    calculateNutrition();
    document.getElementById('nutrition-result').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  document.getElementById('reset-checklist').addEventListener('click', () => {
    document.querySelectorAll('#ingredient-list input[type="checkbox"]').forEach((box) => {
      box.checked = false;
      box.closest('.checklist__item').classList.remove('is-checked');
    });
    updateChecklistProgress();
  });
}
