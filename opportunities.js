(() => {
  'use strict';

  const root = document.querySelector('[data-opportunities-app]');
  if (!root) return;

  const form = root.querySelector('[data-opportunity-filters]');
  const results = root.querySelector('[data-opportunity-results]');
  const status = root.querySelector('[data-opportunity-status]');
  const count = root.querySelector('[data-opportunity-count]');
  const pagination = root.querySelector('[data-opportunity-pagination]');
  const pageLabel = root.querySelector('[data-opportunity-page]');
  const previousButton = root.querySelector('[data-opportunity-previous]');
  const nextButton = root.querySelector('[data-opportunity-next]');
  const submitButton = root.querySelector('[data-opportunity-submit]');
  const refreshButton = root.querySelector('[data-opportunity-refresh]');
  const dialog = document.querySelector('[data-opportunity-dialog]');
  const dialogTitle = dialog?.querySelector('#opportunity-dialog-title');
  const dialogContent = dialog?.querySelector('[data-opportunity-detail-content]');
  const dialogClose = dialog?.querySelector('[data-opportunity-dialog-close]');
  const CATEGORY_LABELS = {
    jobs: 'Jobs',
    scholarships: 'Scholarships',
    fellowships: 'Fellowships',
    grants_funding: 'Grants & funding',
    volunteering: 'Volunteering',
    technology: 'Technology',
    courses_training: 'Courses & training',
    entrepreneurship_startups: 'Entrepreneurship & startups',
    conferences_programs: 'Conferences & programmes',
    other: 'Other opportunities'
  };
  let apiBase = '';
  let pageSize = 10;
  let currentPage = 1;
  let allOpportunities = [];
  let listController = null;
  let lastDetailTrigger = null;

  function node(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined && text !== null && String(text).trim()) element.textContent = String(text);
    return element;
  }

  function setStatus(message, state = 'info') {
    if (!status) return;
    status.dataset.state = state;
    status.textContent = message;
    status.hidden = !message;
  }

  function allowedExternalUrl(value) {
    if (typeof value !== 'string' || !value.trim()) return '';
    try {
      const url = new URL(value);
      return ['https:', 'http:'].includes(url.protocol) ? url.href : '';
    } catch {
      return '';
    }
  }

  function externalLink(label, value, className = 'button button-soft') {
    const href = allowedExternalUrl(value);
    if (!href) return null;
    const link = node('a', className, label);
    link.href = href;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.setAttribute('aria-label', `${label} (opens in a new tab)`);
    link.append(document.createTextNode(' ↗'));
    return link;
  }

  function parsedDate(value) {
    if (typeof value !== 'string' || !value) return null;
    const parsed = /^\d{4}-\d{2}-\d{2}$/u.test(value) ? new Date(`${value}T00:00:00`) : new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  function formatDeadline(value) {
    if (typeof value !== 'string' || !value) return 'Not specified';
    const parsed = parsedDate(value);
    if (!parsed) return value;
    return new Intl.DateTimeFormat('en', { dateStyle: 'medium' }).format(parsed);
  }

  function isExpired(record) {
    const deadline = parsedDate(record.deadline);
    return Boolean(deadline && deadline < new Date(new Date().toDateString()));
  }

  function renderOpportunity(record) {
    const article = node('article', 'opportunity-card');
    const meta = node('div', 'opportunity-card-meta');
    meta.append(node('span', 'opportunity-category', CATEGORY_LABELS[record.category] || record.category || 'Opportunity'));
    if (record.workMode && record.workMode !== 'unknown') meta.append(node('span', 'opportunity-work-mode', record.workMode.replace(/_/gu, ' ')));
    if (isExpired(record)) meta.append(node('span', 'opportunity-expired', 'Expired'));
    article.append(meta);

    article.append(node('h3', 'opportunity-card-title', record.title || 'Opportunity'));
    if (record.organization) article.append(node('p', 'opportunity-organization', record.organization));
    article.append(node('p', 'opportunity-summary', record.description || 'Open the listing to review its full details and requirements.'));

    const facts = node('dl', 'opportunity-facts');
    [['Location', record.location], ['Deadline', formatDeadline(record.deadline)], ['Funding', record.fundingDetails]].forEach(([label, value]) => {
      if (!value || !String(value).trim()) return;
      facts.append(node('dt', '', label), node('dd', '', value));
    });
    if (facts.childElementCount) article.append(facts);

    const actions = node('div', 'opportunity-card-actions');
    const detailButton = node('button', 'button button-soft', 'View details');
    detailButton.type = 'button';
    detailButton.dataset.openOpportunity = '';
    detailButton.dataset.opportunityId = String(record.id || '');
    detailButton.disabled = !record.id;
    actions.append(detailButton);
    const application = externalLink('Apply on provider site', record.applicationLink);
    if (application) actions.append(application);
    const source = externalLink(record.sourceName ? `Source: ${record.sourceName}` : 'View source', record.sourceLink, 'opportunity-source-link');
    if (source) actions.append(source);
    article.append(actions);
    return article;
  }

  function filterAndSort() {
    const values = new FormData(form);
    const query = String(values.get('q') || '').trim().toLowerCase();
    const category = String(values.get('category') || '').trim();
    const country = String(values.get('country') || '').trim().toLowerCase();
    const deadlineBefore = String(values.get('deadlineBefore') || '').trim();
    const remote = String(values.get('remote') || '').trim();
    const sort = String(values.get('sort') || 'newest');
    const filtered = allOpportunities.filter(record => {
      const searchable = [record.title, record.organization, record.location, record.description, record.eligibility, record.keywords, record.category, record.fundingDetails].filter(Boolean).join(' ').toLowerCase();
      if (query && !query.split(/\s+/u).every(term => searchable.includes(term))) return false;
      if (category && record.category !== category) return false;
      if (country && !String(record.location || '').toLowerCase().includes(country)) return false;
      if (deadlineBefore && (!record.deadline || record.deadline > deadlineBefore)) return false;
      if (remote === 'true' && record.workMode !== 'remote') return false;
      if (remote === 'false' && record.workMode === 'remote') return false;
      return true;
    });
    filtered.sort((left, right) => {
      const expiredDifference = Number(isExpired(left)) - Number(isExpired(right));
      if (expiredDifference) return expiredDifference;
      if (sort === 'deadline') return (parsedDate(left.deadline)?.getTime() ?? Number.MAX_SAFE_INTEGER) - (parsedDate(right.deadline)?.getTime() ?? Number.MAX_SAFE_INTEGER);
      if (sort === 'category') return String(left.category || '').localeCompare(String(right.category || '')) || String(left.title || '').localeCompare(String(right.title || ''));
      return (parsedDate(right.publicationDate || right.lastUpdatedAt || right.discoveredAt)?.getTime() ?? 0) - (parsedDate(left.publicationDate || left.lastUpdatedAt || left.discoveredAt)?.getTime() ?? 0);
    });
    return filtered;
  }

  function renderPage(page = 1) {
    const filtered = filterAndSort();
    const totalPages = Math.ceil(filtered.length / pageSize);
    currentPage = Math.max(1, Math.min(page, Math.max(totalPages, 1)));
    const visible = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
    results.replaceChildren();
    results.setAttribute('aria-busy', 'false');
    if (count) count.textContent = `${filtered.length} verified ${filtered.length === 1 ? 'opportunity' : 'opportunities'} loaded privately in this browser`;
    if (!visible.length) {
      pagination.hidden = true;
      const hasFilters = ['q', 'category', 'country', 'deadlineBefore', 'remote'].some(name => String(new FormData(form).get(name) || '').trim());
      setStatus(hasFilters ? 'No verified opportunities match these filters. Try different criteria or clear the filters.' : 'No verified opportunities are available right now. Pending or unverified listings are not published. Please check back later.', 'empty');
    } else {
      const fragment = document.createDocumentFragment();
      visible.forEach(record => fragment.append(renderOpportunity(record)));
      results.append(fragment);
      setStatus('', 'success');
      pagination.hidden = totalPages <= 1;
      pageLabel.textContent = `Page ${currentPage} of ${totalPages}`;
      previousButton.disabled = currentPage <= 1;
      nextButton.disabled = currentPage >= totalPages;
    }
    if (submitButton) submitButton.disabled = false;
    if (refreshButton) refreshButton.disabled = false;
  }

  async function requestJson(url, signal) {
    const response = await fetch(url, { method: 'GET', mode: 'cors', credentials: 'omit', cache: 'no-store', headers: { Accept: 'application/json' }, signal });
    const payload = await response.json().catch(() => null);
    if (!response.ok || !payload) throw new Error('The opportunities service is temporarily unavailable. Please try again later.');
    return payload;
  }

  async function loadOpportunities({ refresh = false } = {}) {
    if (!apiBase || !results) return;
    listController?.abort();
    const controller = new AbortController();
    listController = controller;
    results.replaceChildren();
    results.setAttribute('aria-busy', 'true');
    pagination.hidden = true;
    setStatus(refresh ? 'Refreshing verified opportunities…' : 'Loading verified opportunities…', 'loading');
    if (submitButton) submitButton.disabled = true;
    if (refreshButton) refreshButton.disabled = true;
    try {
      // Only opportunity data is requested. Search terms, filters and browsing actions never leave this browser.
      const url = new URL('/api/v1/opportunities', apiBase);
      url.searchParams.set('page', '1');
      url.searchParams.set('pageSize', '50');
      const payload = await requestJson(url.href, controller.signal);
      if (!Array.isArray(payload.data)) throw new Error('The opportunities service returned an unsupported response.');
      allOpportunities = payload.data;
      renderPage(1);
    } catch (error) {
      if (error.name === 'AbortError') return;
      allOpportunities = [];
      setStatus(error.message || 'The opportunities service is temporarily unavailable. Please try again later.', 'error');
      const retry = node('button', 'button button-soft', 'Try again');
      retry.type = 'button';
      retry.addEventListener('click', () => loadOpportunities({ refresh: true }));
      results.replaceChildren(retry);
      results.setAttribute('aria-busy', 'false');
      if (submitButton) submitButton.disabled = false;
      if (refreshButton) refreshButton.disabled = false;
    }
  }

  function detailField(container, label, value) {
    if (typeof value !== 'string' || !value.trim()) return;
    const section = node('section', 'opportunity-detail-field');
    section.append(node('h3', '', label), node('p', '', value));
    container.append(section);
  }

  function openDetails(id, trigger) {
    const record = allOpportunities.find(item => String(item.id) === String(id));
    if (!record || !dialog?.showModal || !dialogContent) return;
    lastDetailTrigger = trigger;
    dialogTitle.textContent = record.title || 'Opportunity details';
    const content = document.createDocumentFragment();
    if (record.organization) content.append(node('p', 'opportunity-detail-organization', record.organization));
    detailField(content, 'Category', CATEGORY_LABELS[record.category] || record.category);
    detailField(content, 'Location', record.location);
    detailField(content, 'Work mode', record.workMode);
    detailField(content, 'Deadline', record.deadline ? formatDeadline(record.deadline) : 'Not specified');
    detailField(content, 'Funding', record.fundingDetails);
    detailField(content, 'Published', record.publicationDate ? formatDeadline(record.publicationDate) : '');
    detailField(content, 'Description', record.description);
    detailField(content, 'Eligibility', record.eligibility);
    const links = node('div', 'opportunity-card-actions opportunity-detail-links');
    const application = externalLink('Apply on provider site', record.applicationLink);
    const source = externalLink(record.sourceName ? `Open source: ${record.sourceName}` : 'Open source', record.sourceLink);
    if (application) links.append(application);
    if (source) links.append(source);
    if (links.childElementCount) content.append(links);
    dialogContent.replaceChildren(content);
    dialog.showModal();
    dialogClose?.focus({ preventScroll: true });
  }

  form?.addEventListener('submit', event => { event.preventDefault(); renderPage(1); });
  form?.addEventListener('reset', () => window.setTimeout(() => renderPage(1), 0));
  previousButton?.addEventListener('click', () => { if (currentPage > 1) renderPage(currentPage - 1); });
  nextButton?.addEventListener('click', () => renderPage(currentPage + 1));
  refreshButton?.addEventListener('click', () => loadOpportunities({ refresh: true }));
  results?.addEventListener('click', event => {
    const trigger = event.target.closest('[data-open-opportunity]');
    if (trigger) openDetails(trigger.dataset.opportunityId, trigger);
  });
  dialogClose?.addEventListener('click', () => dialog.close());
  dialog?.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog?.addEventListener('close', () => lastDetailTrigger?.focus({ preventScroll: true }));

  async function start() {
    try {
      const response = await fetch('data/opportunities-client-config.json', { cache: 'no-store', credentials: 'same-origin' });
      if (!response.ok) throw new Error('The opportunities service configuration could not be loaded.');
      const config = await response.json();
      const base = new URL(config.apiBaseUrl);
      if (config.contractVersion !== 1 || base.protocol !== 'https:' || base.hostname !== 'mulembeapi-g9qixcaj.manus.space') throw new Error('The opportunities service is not configured safely.');
      apiBase = base.origin;
      pageSize = Math.min(10, Math.max(1, Number(config.pageSize) || 10));
      await loadOpportunities();
    } catch (error) {
      setStatus(error.message || 'The opportunities service is temporarily unavailable. Please try again later.', 'error');
      results.setAttribute('aria-busy', 'false');
    }
  }

  start();
})();
