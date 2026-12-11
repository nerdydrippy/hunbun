'use strict';

const PATTERNS = {
  name: /^[A-Za-z؀-ۿ][A-Za-z؀-ۿ\s'.-]{1,49}$/,

  email: /^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/,

  phone: /^(?:\+962|0)7[789]\d{7}$/,

  weight: /^\d{2,3}(?:\.\d)?$/,

  height: /^\d{3}$/
};

const form = document.getElementById('contact-form');
const feedback = document.getElementById('form-feedback');

function calculateAge(dateString) {
  const dob = new Date(dateString);
  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const birthdayNotYet = today.getMonth() < dob.getMonth()
    || (today.getMonth() === dob.getMonth() && today.getDate() < dob.getDate());
  if (birthdayNotYet) age--;
  return age;
}

const validators = {
  fullName(value) {
    const v = value.trim();
    if (!v) return 'Please enter your full name.';
    if (!PATTERNS.name.test(v)) return 'Use 2–50 letters only (spaces, hyphens and apostrophes allowed).';
    if (v.split(/\s+/).length < 2) return 'Please enter both your first and last name.';
    return '';
  },
  email(value) {
    const v = value.trim();
    if (!v) return 'Please enter your email address.';
    if (!PATTERNS.email.test(v)) return 'Enter a valid email, e.g. name@example.com.';
    return '';
  },
  phone(value) {
    const v = value.replace(/[\s-]/g, '');
    if (!v) return '';
    if (!PATTERNS.phone.test(v)) return 'Enter a Jordanian mobile number, e.g. 0791234567.';
    return '';
  },
  subject(value) {
    return value ? '' : 'Please choose a subject.';
  },
  goal() {
    return form.querySelector('input[name="goal"]:checked') ? '' : 'Please select your goal.';
  },
  weight(value) {
    if (!value) return 'Please enter your weight.';
    if (!PATTERNS.weight.test(value)) return 'Use numbers only, e.g. 65 or 72.5.';
    const n = Number(value);
    if (n < 30 || n > 250) return 'Weight must be between 30 and 250 kg.';
    return '';
  },
  height(value) {
    if (!value) return 'Please enter your height.';
    if (!PATTERNS.height.test(value)) return 'Use whole centimetres, e.g. 170.';
    const n = Number(value);
    if (n < 100 || n > 230) return 'Height must be between 100 and 230 cm.';
    return '';
  },
  dob(value) {
    if (!value) return 'Please enter your date of birth.';
    if (new Date(value) > new Date()) return 'Date of birth cannot be in the future.';
    const age = calculateAge(value);
    if (age < 13) return 'You must be at least 13 years old.';
    if (age > 110) return 'Please check the year you entered.';
    return '';
  },
  message(value) {
    const v = value.trim();
    if (!v) return 'Please write a message.';
    if (v.length < 20) return `Your message is too short (${v.length}/20 characters).`;
    return '';
  },
  consent() {
    return document.getElementById('consent').checked ? '' : 'Please accept to continue.';
  }
};

function validateField(name) {
  const input = name === 'goal' ? null : document.getElementById(name);
  const value = input ? input.value : '';
  const message = validators[name](value);
  const errorEl = document.getElementById(`${name}-error`);

  errorEl.textContent = message;

  if (name === 'goal') {
    form.querySelectorAll('input[name="goal"]').forEach((r) => r.setAttribute('aria-invalid', String(Boolean(message))));
    errorEl.closest('fieldset').classList.toggle('is-invalid', Boolean(message));
  } else {
    input.setAttribute('aria-invalid', String(Boolean(message)));
    input.closest('.field').classList.toggle('is-invalid', Boolean(message));
    input.closest('.field').classList.toggle('is-valid', !message && value.trim() !== '');
  }
  return !message;
}

function updateBMI() {
  const weight = Number(document.getElementById('weight').value);
  const heightM = Number(document.getElementById('height').value) / 100;
  const output = document.getElementById('bmi-output');

  if (validators.weight(document.getElementById('weight').value)
      || validators.height(document.getElementById('height').value)) {
    output.hidden = true;
    return;
  }
  const bmi = weight / (heightM * heightM);
  let category = 'Healthy range';
  if (bmi < 18.5) category = 'Underweight';
  else if (bmi >= 25 && bmi < 30) category = 'Overweight';
  else if (bmi >= 30) category = 'Obese range';

  output.hidden = false;
  output.innerHTML = `Your BMI is <strong>${bmi.toFixed(1)}</strong> (${category}). We'll use this to tailor your plan.`;
}

const FIELD_NAMES = Object.keys(validators);

form.addEventListener('focusout', (event) => {
  const name = event.target.name || event.target.id;
  if (FIELD_NAMES.includes(name) && name !== 'goal') validateField(name);
});

form.addEventListener('input', (event) => {
  const name = event.target.name || event.target.id;

  if (name === 'message') {
    const length = event.target.value.length;
    document.getElementById('message-count').textContent = `${length} / 500 characters (minimum 20)`;
  }
  if (name === 'weight' || name === 'height') updateBMI();

  const field = event.target.closest('.field, fieldset');
  if (field && field.classList.contains('is-invalid') && FIELD_NAMES.includes(name)) validateField(name);
});

form.addEventListener('change', (event) => {
  if (event.target.name === 'goal') validateField('goal');
  if (event.target.id === 'consent') validateField('consent');
});

form.addEventListener('submit', (event) => {
  event.preventDefault();

  const results = FIELD_NAMES.map((name) => ({ name, valid: validateField(name) }));
  const invalid = results.filter((r) => !r.valid);

  if (invalid.length > 0) {
    feedback.hidden = false;
    feedback.className = 'form-feedback form-feedback--error';
    feedback.innerHTML = `<strong>Please fix ${invalid.length} ${invalid.length === 1 ? 'field' : 'fields'}</strong> before sending.`;

    const first = invalid[0].name === 'goal'
      ? form.querySelector('input[name="goal"]')
      : document.getElementById(invalid[0].name);
    first.focus();
    return;
  }

  const data = Object.fromEntries(new FormData(form).entries());
  data.submittedAt = new Date().toISOString();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEYS.messages)) || [];
    saved.push(data);
    localStorage.setItem(STORAGE_KEYS.messages, JSON.stringify(saved));
  } catch (err) {  }

  const firstName = data.fullName.trim().split(/\s+/)[0];
  form.reset();
  form.querySelectorAll('.is-valid').forEach((el) => el.classList.remove('is-valid'));
  document.getElementById('bmi-output').hidden = true;
  document.getElementById('message-count').textContent = '0 / 500 characters (minimum 20)';

  feedback.hidden = false;
  feedback.className = 'form-feedback form-feedback--success';
  feedback.innerHTML = `<strong>Thank you, ${escapeHTML(firstName)}! 🎉</strong> Your request was received. We'll reply to ${escapeHTML(data.email)} within 2 working days.`;
  feedback.focus();
});

form.addEventListener('reset', () => {
  setTimeout(() => {
    form.querySelectorAll('.is-invalid, .is-valid').forEach((el) => el.classList.remove('is-invalid', 'is-valid'));
    form.querySelectorAll('.field__error').forEach((el) => { el.textContent = ''; });
    form.querySelectorAll('[aria-invalid]').forEach((el) => el.removeAttribute('aria-invalid'));
    document.getElementById('bmi-output').hidden = true;
  }, 0);
});

document.getElementById('dob').max = new Date().toISOString().slice(0, 10);

const BUSINESS_LOCATION = { lat: 32.0236, lon: 35.8770 };

function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2
          + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

document.getElementById('geo-btn').addEventListener('click', () => {
  const result = document.getElementById('geo-result');

  if (!('geolocation' in navigator)) {
    result.textContent = 'Your browser does not support geolocation.';
    return;
  }
  result.textContent = 'Finding your location…';

  navigator.geolocation.getCurrentPosition(
    (position) => {
      const { latitude, longitude } = position.coords;
      const km = haversineKm(latitude, longitude, BUSINESS_LOCATION.lat, BUSINESS_LOCATION.lon);
      const directions = `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${latitude}%2C${longitude}%3B${BUSINESS_LOCATION.lat}%2C${BUSINESS_LOCATION.lon}`;
      result.innerHTML = `You are about <strong>${km.toFixed(1)} km</strong> away. `
        + `<a href="${directions}" target="_blank" rel="noopener noreferrer">Get directions<span class="sr-only"> (opens in a new tab)</span></a>`;
    },
    (error) => {
      const messages = {
        1: 'Location permission was denied. You can still use the map above.',
        2: 'Your location could not be determined.',
        3: 'Finding your location took too long. Please try again.'
      };
      result.textContent = messages[error.code] || 'Something went wrong.';
    },
    { enableHighAccuracy: false, timeout: 10000 }
  );
});
