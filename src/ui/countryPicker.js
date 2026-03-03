/**
 * Country + flag selector (ISO 3166-1 alpha-2).
 * Renders into a container element.
 */

// Curated list of countries with their flag emojis
const COUNTRIES = [
  { code: 'AF', name: 'Afghanistan' },
  { code: 'AL', name: 'Albania' },
  { code: 'DZ', name: 'Algeria' },
  { code: 'AR', name: 'Argentina' },
  { code: 'AM', name: 'Armenia' },
  { code: 'AU', name: 'Australia' },
  { code: 'AT', name: 'Austria' },
  { code: 'AZ', name: 'Azerbaijan' },
  { code: 'BH', name: 'Bahrain' },
  { code: 'BD', name: 'Bangladesh' },
  { code: 'BY', name: 'Belarus' },
  { code: 'BE', name: 'Belgium' },
  { code: 'BO', name: 'Bolivia' },
  { code: 'BA', name: 'Bosnia and Herzegovina' },
  { code: 'BR', name: 'Brazil' },
  { code: 'BG', name: 'Bulgaria' },
  { code: 'KH', name: 'Cambodia' },
  { code: 'CA', name: 'Canada' },
  { code: 'CL', name: 'Chile' },
  { code: 'CN', name: 'China' },
  { code: 'CO', name: 'Colombia' },
  { code: 'HR', name: 'Croatia' },
  { code: 'CU', name: 'Cuba' },
  { code: 'CY', name: 'Cyprus' },
  { code: 'CZ', name: 'Czech Republic' },
  { code: 'DK', name: 'Denmark' },
  { code: 'EC', name: 'Ecuador' },
  { code: 'EG', name: 'Egypt' },
  { code: 'ET', name: 'Ethiopia' },
  { code: 'FI', name: 'Finland' },
  { code: 'FR', name: 'France' },
  { code: 'GE', name: 'Georgia' },
  { code: 'DE', name: 'Germany' },
  { code: 'GH', name: 'Ghana' },
  { code: 'GR', name: 'Greece' },
  { code: 'GT', name: 'Guatemala' },
  { code: 'HU', name: 'Hungary' },
  { code: 'IN', name: 'India' },
  { code: 'ID', name: 'Indonesia' },
  { code: 'IR', name: 'Iran' },
  { code: 'IQ', name: 'Iraq' },
  { code: 'IE', name: 'Ireland' },
  { code: 'IL', name: 'Israel' },
  { code: 'IT', name: 'Italy' },
  { code: 'JP', name: 'Japan' },
  { code: 'JO', name: 'Jordan' },
  { code: 'KZ', name: 'Kazakhstan' },
  { code: 'KE', name: 'Kenya' },
  { code: 'KW', name: 'Kuwait' },
  { code: 'KG', name: 'Kyrgyzstan' },
  { code: 'LB', name: 'Lebanon' },
  { code: 'LY', name: 'Libya' },
  { code: 'LT', name: 'Lithuania' },
  { code: 'MK', name: 'North Macedonia' },
  { code: 'MY', name: 'Malaysia' },
  { code: 'MX', name: 'Mexico' },
  { code: 'MD', name: 'Moldova' },
  { code: 'MN', name: 'Mongolia' },
  { code: 'MA', name: 'Morocco' },
  { code: 'NP', name: 'Nepal' },
  { code: 'NL', name: 'Netherlands' },
  { code: 'NZ', name: 'New Zealand' },
  { code: 'NG', name: 'Nigeria' },
  { code: 'NO', name: 'Norway' },
  { code: 'OM', name: 'Oman' },
  { code: 'PK', name: 'Pakistan' },
  { code: 'PS', name: 'Palestine' },
  { code: 'PA', name: 'Panama' },
  { code: 'PY', name: 'Paraguay' },
  { code: 'PE', name: 'Peru' },
  { code: 'PH', name: 'Philippines' },
  { code: 'PL', name: 'Poland' },
  { code: 'PT', name: 'Portugal' },
  { code: 'QA', name: 'Qatar' },
  { code: 'RO', name: 'Romania' },
  { code: 'RU', name: 'Russia' },
  { code: 'SA', name: 'Saudi Arabia' },
  { code: 'SN', name: 'Senegal' },
  { code: 'RS', name: 'Serbia' },
  { code: 'SG', name: 'Singapore' },
  { code: 'SK', name: 'Slovakia' },
  { code: 'ZA', name: 'South Africa' },
  { code: 'KR', name: 'South Korea' },
  { code: 'ES', name: 'Spain' },
  { code: 'LK', name: 'Sri Lanka' },
  { code: 'SD', name: 'Sudan' },
  { code: 'SE', name: 'Sweden' },
  { code: 'CH', name: 'Switzerland' },
  { code: 'SY', name: 'Syria' },
  { code: 'TW', name: 'Taiwan' },
  { code: 'TJ', name: 'Tajikistan' },
  { code: 'TZ', name: 'Tanzania' },
  { code: 'TH', name: 'Thailand' },
  { code: 'TN', name: 'Tunisia' },
  { code: 'TR', name: 'Turkey' },
  { code: 'TM', name: 'Turkmenistan' },
  { code: 'UA', name: 'Ukraine' },
  { code: 'AE', name: 'United Arab Emirates' },
  { code: 'GB', name: 'United Kingdom' },
  { code: 'US', name: 'United States' },
  { code: 'UY', name: 'Uruguay' },
  { code: 'UZ', name: 'Uzbekistan' },
  { code: 'VE', name: 'Venezuela' },
  { code: 'VN', name: 'Vietnam' },
  { code: 'YE', name: 'Yemen' },
  { code: 'ZW', name: 'Zimbabwe' },
].sort((a, b) => a.name.localeCompare(b.name));

/**
 * Convert ISO 3166-1 alpha-2 code to flag emoji.
 * Uses regional indicator symbols (works on all modern platforms).
 */
export function codeToFlag(code) {
  if (!code || code.length !== 2) return '🌍';
  return String.fromCodePoint(
    ...code.toUpperCase().split('').map(c => 0x1F1E6 + c.charCodeAt(0) - 65)
  );
}

/**
 * Mount country picker into a container element.
 * @param {HTMLElement} container
 * @param {function} onChange - called with { code, name } on selection
 * @returns {{ getValue: () => {code,name}|null }}
 */
export function mountCountryPicker(container, onChange) {
  let selected = null;
  let isOpen = false;

  // Build UI
  container.innerHTML = `
    <div class="country-select" id="country-trigger" tabindex="0" role="button" aria-haspopup="listbox">
      <span id="country-flag">🌍</span>
      <span id="country-label">Select country…</span>
    </div>
    <div class="country-dropdown" id="country-dropdown" role="listbox">
      <input class="country-search" id="country-search" type="text" placeholder="Search…" autocomplete="off" />
      <div id="country-list"></div>
    </div>
  `;

  const trigger   = container.querySelector('#country-trigger');
  const dropdown  = container.querySelector('#country-dropdown');
  const search    = container.querySelector('#country-search');
  const list      = container.querySelector('#country-list');

  function renderList(filter = '') {
    const lower = filter.toLowerCase();
    const items = filter
      ? COUNTRIES.filter(c => c.name.toLowerCase().includes(lower) || c.code.toLowerCase().includes(lower))
      : COUNTRIES;

    list.innerHTML = items.map(c => `
      <div class="country-option${selected?.code === c.code ? ' selected' : ''}"
           data-code="${c.code}" data-name="${c.name}" role="option">
        <span>${codeToFlag(c.code)}</span>
        <span>${c.name}</span>
      </div>
    `).join('');
  }

  function open() {
    isOpen = true;
    dropdown.classList.add('open');
    search.value = '';
    renderList();
    search.focus();
  }

  function close() {
    isOpen = false;
    dropdown.classList.remove('open');
  }

  function select(code, name) {
    selected = { code, name };
    trigger.querySelector('#country-flag').textContent = codeToFlag(code);
    trigger.querySelector('#country-label').textContent = name;
    close();
    onChange(selected);
  }

  trigger.addEventListener('click', () => isOpen ? close() : open());
  trigger.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); isOpen ? close() : open(); }
    if (e.key === 'Escape') close();
  });

  search.addEventListener('input', () => renderList(search.value));

  list.addEventListener('click', e => {
    const opt = e.target.closest('.country-option');
    if (opt) select(opt.dataset.code, opt.dataset.name);
  });

  document.addEventListener('click', e => {
    if (!container.contains(e.target)) close();
  });

  renderList();

  function setValue(code) {
    const country = COUNTRIES.find(c => c.code === code.toUpperCase());
    if (country) select(country.code, country.name);
  }

  return {
    getValue: () => selected,
    setValue,
  };
}
