(() => {
  'use strict';

  document.body.classList.add('has-js');

  const year = String(new Date().getFullYear());
  document.querySelectorAll('[data-current-year]').forEach(node => { node.textContent = year; });

  const sidebar = document.querySelector('#app-sidebar');
  const backdrop = document.querySelector('.sidebar-backdrop');
  const menuButtons = [...document.querySelectorAll('[data-menu-toggle]')];
  let lastMenuTrigger = null;

  function closeMenu(restoreFocus = false) {
    document.body.classList.remove('sidebar-open', 'menu-open');
    menuButtons.forEach(button => {
      button.setAttribute('aria-expanded', 'false');
      if (button.classList.contains('menu-toggle')) button.setAttribute('aria-label', 'Open all pages');
    });
    if (backdrop) backdrop.hidden = true;
    if (restoreFocus && lastMenuTrigger) lastMenuTrigger.focus();
  }

  function openMenu(trigger) {
    closeSearch();
    lastMenuTrigger = trigger;
    document.body.classList.add('sidebar-open', 'menu-open');
    menuButtons.forEach(button => button.setAttribute('aria-expanded', 'true'));
    if (backdrop) backdrop.hidden = false;
    sidebar?.querySelector('.side-link')?.focus({ preventScroll: true });
  }

  menuButtons.forEach(button => button.addEventListener('click', () => {
    const expanded = button.getAttribute('aria-expanded') === 'true';
    if (expanded) closeMenu(true);
    else openMenu(button);
  }));
  backdrop?.addEventListener('click', () => closeMenu(true));
  sidebar?.querySelectorAll('a').forEach(link => link.addEventListener('click', () => closeMenu()));
  window.addEventListener('resize', () => { if (window.innerWidth > 790) closeMenu(); });

  const searchIndex = (() => {
    try {
      return JSON.parse(document.querySelector('#search-index')?.textContent || '[]');
    } catch (error) {
      console.error('Public page search index is invalid.', error);
      return [];
    }
  })();
  const overlay = document.querySelector('#search-overlay');
  const searchLaunch = document.querySelector('#search-launch');
  const searchClose = document.querySelector('[data-close-search]');
  const searchInput = document.querySelector('#site-search');
  const searchResults = document.querySelector('#search-results');
  const dialog = document.querySelector('.search-dialog');

  function renderSearch(query) {
    if (!searchResults) return;
    searchResults.replaceChildren();
    const normalized = query.trim().toLowerCase();
    if (!normalized) {
      const hint = document.createElement('p');
      hint.className = 'search-hint';
      hint.textContent = 'Search pages and public topics.';
      searchResults.append(hint);
      return;
    }
    const terms = normalized.split(/\s+/).filter(Boolean);
    const matches = searchIndex.filter(page => {
      const haystack = `${page.title} ${page.label} ${page.keywords} ${page.description}`.toLowerCase();
      return terms.every(term => haystack.includes(term));
    });
    if (!matches.length) {
      const empty = document.createElement('p');
      empty.className = 'search-empty';
      empty.textContent = 'No matching public page. Try a shorter search term.';
      searchResults.append(empty);
      return;
    }
    matches.forEach(page => {
      const link = document.createElement('a');
      link.className = 'search-result';
      link.href = page.route;
      const copy = document.createElement('span');
      copy.textContent = page.title;
      const description = document.createElement('small');
      description.textContent = page.description;
      copy.append(description);
      const arrow = document.createElement('span');
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '↗';
      link.append(copy, arrow);
      link.addEventListener('click', () => closeSearch());
      searchResults.append(link);
    });
  }

  function openSearch() {
    closeMenu();
    if (!overlay) return;
    overlay.hidden = false;
    overlay.setAttribute('aria-hidden', 'false');
    document.body.classList.add('search-open');
    renderSearch('');
    window.requestAnimationFrame(() => overlay.classList.add('is-open'));
    window.setTimeout(() => searchInput?.focus(), 30);
  }

  function closeSearch(restoreFocus = true) {
    if (!overlay || overlay.hidden) return;
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('search-open');
    window.setTimeout(() => { if (!overlay.classList.contains('is-open')) overlay.hidden = true; }, 190);
    if (restoreFocus) searchLaunch?.focus();
  }

  searchLaunch?.addEventListener('click', openSearch);
  searchClose?.addEventListener('click', () => closeSearch());
  searchInput?.addEventListener('input', event => renderSearch(event.target.value));
  overlay?.addEventListener('click', event => { if (event.target === overlay) closeSearch(); });
  dialog?.addEventListener('keydown', event => {
    if (event.key !== 'Tab') return;
    const focusable = [...dialog.querySelectorAll('button:not([disabled]), input:not([disabled]), a[href]')];
    if (!focusable.length) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      if (overlay && !overlay.hidden) closeSearch();
      else if (document.body.classList.contains('sidebar-open')) closeMenu(true);
    }
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      if (overlay && !overlay.hidden) closeSearch();
      else openSearch();
    }
  });

  const chart = document.querySelector('#budget-chart');
  const caption = document.querySelector('#budget-caption');
  const budgetButtons = [...document.querySelectorAll('[data-budget-view]')];
  const formatKsh = amount => `KSh ${new Intl.NumberFormat('en-KE').format(amount)}`;
  let budget = null;
  let currentView = 'income';

  function renderBudget(view) {
    if (!budget || !chart || !caption) return;
    const selection = budget[view];
    if (!selection?.rows?.length) return;
    currentView = view;
    caption.textContent = selection.caption;
    chart.replaceChildren();
    const maximum = Math.max(...selection.rows.map(row => row.amount));
    selection.rows.forEach(({ label, amount }) => {
      const row = document.createElement('div');
      row.className = 'budget-row';
      row.setAttribute('role', 'group');
      row.setAttribute('aria-label', `${label}: ${formatKsh(amount)}, proposed`);
      const name = document.createElement('span');
      name.className = 'budget-label';
      name.textContent = label;
      const track = document.createElement('span');
      track.className = 'budget-track';
      track.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('span');
      fill.className = 'budget-fill';
      fill.style.width = `${Math.max(3, amount / maximum * 100)}%`;
      track.append(fill);
      const value = document.createElement('span');
      value.className = 'budget-amount';
      value.textContent = formatKsh(amount);
      row.append(name, track, value);
      chart.append(row);
    });
    budgetButtons.forEach(button => {
      const selected = button.dataset.budgetView === view;
      button.classList.toggle('is-active', selected);
      button.setAttribute('aria-pressed', String(selected));
    });
  }

  async function loadBudget() {
    if (!chart || !caption) return;
    try {
      const response = await fetch('data/proposed-budget-2026-27.json');
      if (!response.ok) throw new Error(`Budget data unavailable (${response.status})`);
      const source = await response.json();
      const sum = rows => rows.reduce((total, row) => total + Number(row.amount), 0);
      const incomeTotal = sum(source.income || []);
      const allocationTotal = sum(source.allocations || []);
      if (source.dataStatus !== 'PROPOSED_ONLY' || incomeTotal !== source.proposedIncomeTotal || allocationTotal !== source.proposedAllocationTotal) {
        throw new Error('Budget data did not pass its proposal and total checks');
      }
      budget = {
        income: {
          caption: `Proposed income sources · ${formatKsh(incomeTotal)} total · not received`,
          rows: source.income.map(entry => ({ label: entry.category, amount: Number(entry.amount) }))
        },
        allocation: {
          caption: `Proposed allocations · ${formatKsh(allocationTotal)} total · not actual expenditure`,
          rows: source.allocations.map(entry => ({ label: entry.category, amount: Number(entry.amount) }))
        }
      };
      renderBudget(currentView);
    } catch (error) {
      chart.replaceChildren();
      const message = document.createElement('p');
      message.className = 'chart-fallback';
      message.textContent = 'The proposed breakdown is temporarily unavailable. Actual transactions and balance remain unknown.';
      chart.append(message);
      caption.textContent = 'Proposed figures · source data unavailable';
      console.error(error);
    }
  }

  budgetButtons.forEach(button => button.addEventListener('click', () => {
    const view = button.dataset.budgetView;
    if (budget?.[view]) renderBudget(view);
  }));
  loadBudget();

  const galleryGrid = document.querySelector('[data-gallery-grid]');
  const galleryCards = galleryGrid ? [...galleryGrid.querySelectorAll('[data-gallery-card]')] : [];
  const galleryFilters = [...document.querySelectorAll('[data-gallery-filter]')];
  const galleryEmpty = document.querySelector('[data-gallery-empty]');
  const galleryFilterCount = document.querySelector('[data-gallery-filter-count]');
  const viewer = document.querySelector('#gallery-viewer');
  const viewerImage = viewer?.querySelector('[data-viewer-image]');
  const viewerPosition = viewer?.querySelector('[data-viewer-position]');
  const viewerTitle = viewer?.querySelector('[data-viewer-title]');
  const viewerDescription = viewer?.querySelector('[data-viewer-description]');
  const viewerClose = viewer?.querySelector('[data-viewer-close]');
  let visibleGalleryLinks = [];
  let viewerIndex = 0;
  let lastGalleryTrigger = null;

  function refreshGalleryFilterCount() {
    const visibleCount = galleryCards.filter(card => !card.hidden).length;
    if (galleryFilterCount) galleryFilterCount.textContent = `Showing ${visibleCount} ${visibleCount === 1 ? 'photo' : 'photos'}`;
    if (galleryEmpty) galleryEmpty.hidden = visibleCount !== 0;
  }

  galleryFilters.forEach(button => button.addEventListener('click', () => {
    const selected = button.dataset.galleryFilter;
    galleryFilters.forEach(filter => {
      const active = filter === button;
      filter.classList.toggle('is-active', active);
      filter.setAttribute('aria-pressed', String(active));
    });
    galleryCards.forEach(card => { card.hidden = selected !== 'all' && card.dataset.category !== selected; });
    refreshGalleryFilterCount();
  }));

  function activeGalleryLinks() {
    return galleryCards.filter(card => !card.hidden)
      .map(card => card.querySelector('[data-gallery-open]')).filter(Boolean);
  }

  function showGalleryPhoto(index) {
    if (!viewer || !viewerImage || !visibleGalleryLinks.length) return;
    viewerIndex = (index + visibleGalleryLinks.length) % visibleGalleryLinks.length;
    const link = visibleGalleryLinks[viewerIndex];
    const thumb = link.querySelector('img');
    const caption = link.closest('figure')?.querySelector('figcaption');
    const title = caption?.querySelector('strong')?.textContent || caption?.querySelector('.gallery-kind')?.textContent || 'MULEMBE Union photo';
    viewerImage.src = link.href;
    viewerImage.alt = thumb?.alt || title;
    if (viewerTitle) viewerTitle.textContent = title;
    if (viewerDescription) viewerDescription.textContent = caption?.querySelector('small')?.textContent || '';
    if (viewerPosition) viewerPosition.textContent = `Photo ${viewerIndex + 1} of ${visibleGalleryLinks.length}`;
    const previous = viewer.querySelector('[data-viewer-previous]');
    const next = viewer.querySelector('[data-viewer-next]');
    if (previous) previous.disabled = visibleGalleryLinks.length < 2;
    if (next) next.disabled = visibleGalleryLinks.length < 2;
  }

  galleryGrid?.addEventListener('click', event => {
    const trigger = event.target.closest('[data-gallery-open]');
    if (!trigger || !viewer?.showModal) return;
    event.preventDefault();
    visibleGalleryLinks = activeGalleryLinks();
    const index = visibleGalleryLinks.indexOf(trigger);
    if (index < 0) return;
    lastGalleryTrigger = trigger;
    showGalleryPhoto(index);
    viewer.showModal();
    viewerClose?.focus({ preventScroll: true });
  });
  viewerClose?.addEventListener('click', () => viewer?.close());
  viewer?.addEventListener('click', event => { if (event.target === viewer) viewer.close(); });
  viewer?.addEventListener('close', () => {
    if (viewerImage) viewerImage.removeAttribute('src');
    lastGalleryTrigger?.focus({ preventScroll: true });
  });
  viewer?.querySelector('[data-viewer-previous]')?.addEventListener('click', () => showGalleryPhoto(viewerIndex - 1));
  viewer?.querySelector('[data-viewer-next]')?.addEventListener('click', () => showGalleryPhoto(viewerIndex + 1));
  viewer?.addEventListener('keydown', event => {
    if (event.key === 'ArrowLeft') { event.preventDefault(); showGalleryPhoto(viewerIndex - 1); }
    if (event.key === 'ArrowRight') { event.preventDefault(); showGalleryPhoto(viewerIndex + 1); }
  });
  const viewerImageWrap = viewer?.querySelector('.viewer-image-wrap');
  let touchStartX = null;
  viewerImageWrap?.addEventListener('touchstart', event => { touchStartX = event.changedTouches[0]?.screenX ?? null; }, { passive: true });
  viewerImageWrap?.addEventListener('touchend', event => {
    const endX = event.changedTouches[0]?.screenX;
    if (touchStartX === null || typeof endX !== 'number') return;
    const delta = endX - touchStartX;
    if (Math.abs(delta) > 55) showGalleryPhoto(viewerIndex + (delta < 0 ? 1 : -1));
    touchStartX = null;
  }, { passive: true });
  if (galleryCards.length) refreshGalleryFilterCount();

  const donationCard = document.querySelector('#donation-form');
  const donationButton = donationCard?.querySelector('[data-donation-submit]');
  const paypalButton = donationCard?.querySelector('[data-paypal-submit]');
  const paypalButtons = donationCard?.querySelector('[data-paypal-buttons]');
  const donationTotal = donationCard?.querySelector('[data-donation-total]');
  const donationStatus = document.querySelector('#donation-status');
  const customAmount = document.querySelector('#custom-amount');
  const phoneInput = document.querySelector('#donation-phone');
  const paypalEmail = document.querySelector('#paypal-email');
  const amountRadios = [...document.querySelectorAll('input[name="suggestedAmount"]')];
  let donationConfig = { enabled: false, apiBaseUrl: '', currency: 'KES', minAmount: 10, maxAmount: 1000000 };
  let paypalConfig = null;
  let donationConfigReady = false;
  let paypalOrderId = null;

  function setDonationStatus(state, title, message) {
    if (!donationStatus) return;
    donationStatus.dataset.state = state;
    donationStatus.classList.remove('is-pending', 'is-successful', 'is-failed', 'is-unavailable', 'is-invalid');
    if (state !== 'inactive') donationStatus.classList.add(`is-${state}`);
    const titleNode = donationStatus.querySelector('strong');
    const messageNode = donationStatus.querySelector('small');
    if (titleNode) titleNode.textContent = title;
    if (messageNode) messageNode.textContent = message;
  }

  function updateDonationTotal(total) {
    if (!donationTotal) return;
    const amountNode = donationTotal.querySelector('strong');
    if (amountNode) amountNode.textContent = `KSh ${Number(total).toLocaleString('en-KE', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  }

  async function loadDonationConfig() {
    if (!donationCard) return;
    try {
      const response = await fetch('data/donation-client-config.json', { cache: 'no-store' });
      if (!response.ok) throw new Error(`Donation configuration unavailable (${response.status})`);
      const config = await response.json();
      if (config.contractVersion !== 2 || config.currency !== 'KES') throw new Error('Unsupported donation contract');
      const apiBaseUrl = typeof config.apiBaseUrl === 'string' ? config.apiBaseUrl.replace(/\/$/, '') : '';
      const api = new URL(apiBaseUrl);
      if (api.protocol !== 'https:' || api.origin !== 'https://uoemulembe-api.onrender.com') throw new Error('Unexpected donation API origin');
      donationConfig = { enabled: config.enabled === true, apiBaseUrl: api.origin, currency: 'KES', minAmount: Number(config.minAmount) || 10, maxAmount: Number(config.maxAmount) || 1000000 };
      if (!donationConfig.enabled) throw new Error('Payment service is not connected.');
      const [paypalResponse, totalResponse] = await Promise.all([
        fetch(`${donationConfig.apiBaseUrl}/api/paypal/config`, { headers: { Accept: 'application/json' }, cache: 'no-store' }),
        fetch(`${donationConfig.apiBaseUrl}/api/donations/summary`, { headers: { Accept: 'application/json' }, cache: 'no-store' }).catch(() => null),
      ]);
      const paypalResult = await paypalResponse.json().catch(() => ({}));
      if (!paypalResponse.ok || paypalResult.success === false) throw new Error(paypalResult.error || 'PayPal configuration unavailable');
      paypalConfig = paypalResult.data;
      const totalResult = totalResponse ? await totalResponse.json().catch(() => ({})) : {};
      if (totalResponse?.ok && totalResult.success !== false && Number.isFinite(Number(totalResult.data?.total))) updateDonationTotal(totalResult.data.total);
    } catch (error) {
      donationConfig = { enabled: false, apiBaseUrl: '', currency: 'KES', minAmount: 10, maxAmount: 1000000 };
      setDonationStatus('inactive', 'Payment service unavailable', 'No payment was initiated. Please try again later.');
      console.error(error);
    } finally {
      donationConfigReady = true;
      await setupPayPal();
    }
  }

  function donationAmount() {
    const customValue = customAmount?.value.trim() || '';
    const selectedValue = amountRadios.find(radio => radio.checked)?.value || '';
    return Number(customValue || selectedValue);
  }

  function normalizedPhone() {
    const phone = phoneInput?.value.trim() || '';
    return phone.startsWith('+254') ? phone.slice(1) : phone.startsWith('0') ? `254${phone.slice(1)}` : phone;
  }

  function validatedPayPalEmail() {
    const email = paypalEmail?.value.trim() || '';
    if (!email) return '';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setDonationStatus('invalid', 'Check the email address', 'Enter a valid Gmail or other email address, or leave it blank.');
      paypalEmail?.focus();
      return null;
    }
    return email;
  }

  function validateAmountAndPhone(requirePhone = true) {
    const amount = donationAmount();
    if (!Number.isSafeInteger(amount) || amount < donationConfig.minAmount || amount > donationConfig.maxAmount) {
      setDonationStatus('invalid', 'Check the amount', `Enter a whole-shilling amount between KSh ${donationConfig.minAmount} and KSh ${donationConfig.maxAmount}.`);
      customAmount?.focus();
      return null;
    }
    if (requirePhone && !/^254(?:7|1)[0-9]{8}$/.test(normalizedPhone())) {
      setDonationStatus('invalid', 'Check the phone number', 'Enter a Kenyan mobile number such as 0712345678. No payment was initiated.');
      phoneInput?.focus();
      return null;
    }
    return amount;
  }

  async function apiRequest(path, options = {}) {
    if (!donationConfig.enabled || !donationConfig.apiBaseUrl) throw new Error('Payment service is not connected.');
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 30000);
    let response;
    try {
      response = await fetch(`${donationConfig.apiBaseUrl}${path}`, { ...options, signal: controller.signal, headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(options.headers || {}) } });
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('The payment service took too long to respond. Please try again.');
      throw error;
    } finally {
      clearTimeout(timeout);
    }
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.success === false) {
      const providerCode = result.details?.providerCode ? ` (${result.details.providerCode})` : '';
      throw new Error(`${result.error || `Payment service returned ${response.status}`}${providerCode}`);
    }
    return result.data;
  }

  async function createDonation(amount, email = '') {
    return apiRequest('/api/donations', { method: 'POST', body: JSON.stringify({ amount, currency: donationConfig.currency, anonymous: true, purpose: 'MULEMBE_UNION_DONATION', ...(email ? { email } : {}) }) });
  }

  async function pollMpesa(checkoutRequestId) {
    for (let attempt = 0; attempt < 30; attempt += 1) {
      await new Promise(resolve => setTimeout(resolve, 4000));
      const result = await apiRequest(`/api/mpesa/status/${encodeURIComponent(checkoutRequestId)}`);
      const status = result?.status || result?.donation_status;
      if (status === 'successful') return 'successful';
      if (status === 'failed' || status === 'cancelled') return 'failed';
    }
    return 'pending';
  }

  amountRadios.forEach(radio => radio.addEventListener('change', () => { if (customAmount) customAmount.value = radio.value; }));
  if (customAmount) { const selectedAmount = amountRadios.find(radio => radio.checked); if (selectedAmount) customAmount.value = selectedAmount.value; }

  donationButton?.addEventListener('click', async () => {
    if (!donationConfigReady) { setDonationStatus('pending', 'Connecting securely', 'Checking the secure payment service. Please try again in a moment.'); return; }
    const amount = validateAmountAndPhone(true);
    if (!amount) return;
    donationButton.disabled = true;
    setDonationStatus('pending', 'Processing M-Pesa', 'Sending the secure payment prompt to your phone. Please wait.');
    try {
      const donation = await createDonation(amount);
      const push = await apiRequest('/api/mpesa/stkpush', { method: 'POST', body: JSON.stringify({ donationId: donation.id, phone: normalizedPhone() }) });
      setDonationStatus('pending', 'Processing M-Pesa', 'The prompt was accepted by Safaricom. Check your phone and complete it. Never share your PIN here.');
      const status = await pollMpesa(push.checkoutRequestId);
      setDonationStatus(status, status === 'successful' ? 'Successful' : status === 'failed' ? 'Failed' : 'Still pending', status === 'successful' ? 'The backend reports a verified donation.' : status === 'failed' ? 'The payment did not complete.' : 'The payment is still pending; check again later.');
    } catch (error) { setDonationStatus('unavailable', 'Unable to connect', error.message || 'No verified response was received.'); console.error(error); }
    finally { donationButton.disabled = false; }
  });

  async function createPayPalOrder() {
    const amount = validateAmountAndPhone(false);
    if (!amount) throw new Error('Please correct the donation amount.');
    const email = validatedPayPalEmail();
    if (email === null) throw new Error('Please correct the email address.');
    const donation = await createDonation(amount, email);
    const order = await apiRequest('/api/paypal/create-order', { method: 'POST', body: JSON.stringify({ donationId: donation.id }) });
    paypalOrderId = order.orderId;
    sessionStorage.setItem('mulembe_paypal_order', paypalOrderId);
    return paypalOrderId;
  }

  async function createPayPalRedirectOrder() {
    const amount = validateAmountAndPhone(false);
    if (!amount) throw new Error('Please correct the donation amount.');
    const email = validatedPayPalEmail();
    if (email === null) throw new Error('Please correct the email address.');
    const donation = await createDonation(amount, email);
    const order = await apiRequest('/api/paypal/create-order', { method: 'POST', body: JSON.stringify({ donationId: donation.id }) });
    paypalOrderId = order.orderId;
    sessionStorage.setItem('mulembe_paypal_order', paypalOrderId);
    return order;
  }

  async function capturePayPalOrder(orderId) {
    const result = await apiRequest('/api/paypal/capture-order', { method: 'POST', body: JSON.stringify({ orderId }) });
    if (result.status !== 'successful') throw new Error('PayPal did not confirm a completed payment.');
    sessionStorage.removeItem('mulembe_paypal_order');
    setDonationStatus('successful', 'Successful', 'The backend reports a verified PayPal donation.');
  }

  async function cancelPayPalOrder(orderId) {
    if (!orderId) return;
    try { await apiRequest('/api/paypal/cancel-order', { method: 'POST', body: JSON.stringify({ orderId }) }); } catch (error) { console.warn('PayPal cancellation could not be recorded.', error); }
    sessionStorage.removeItem('mulembe_paypal_order');
  }

  function loadPayPalSdk(clientId, currency) {
    return new Promise((resolve, reject) => {
      if (window.paypal) return resolve(window.paypal);
      const script = document.createElement('script');
      script.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=${encodeURIComponent(currency)}&intent=capture&components=buttons`;
      script.onload = () => window.paypal ? resolve(window.paypal) : reject(new Error('PayPal SDK did not load.'));
      script.onerror = () => reject(new Error('PayPal SDK could not load.'));
      document.head.appendChild(script);
    });
  }

  async function setupPayPal() {
    if (!paypalButtons || !paypalConfig?.enabled || !paypalConfig.clientId || paypalConfig.currency !== donationConfig.currency) { if (paypalButton) paypalButton.hidden = false; return; }
    try {
      const paypal = await loadPayPalSdk(paypalConfig.clientId, paypalConfig.currency);
      await paypal.Buttons({
        style: { layout: 'vertical', shape: 'rect', label: 'paypal' },
        createOrder: createPayPalOrder,
        onApprove: async data => { setDonationStatus('pending', 'Confirming PayPal', 'Verifying the PayPal payment with the backend.'); try { await capturePayPalOrder(data.orderID); } catch (error) { setDonationStatus('failed', 'Payment not confirmed', error.message || 'PayPal capture failed.'); console.error(error); } },
        onCancel: async data => { await cancelPayPalOrder(data.orderID || paypalOrderId); setDonationStatus('failed', 'Cancelled', 'No donation was completed.'); },
        onError: error => { setDonationStatus('unavailable', 'PayPal unavailable', 'PayPal could not complete this checkout. No successful donation was recorded.'); console.error(error); },
      }).render(paypalButtons);
      if (paypalButton) paypalButton.hidden = true;
    } catch (error) { if (paypalButton) paypalButton.hidden = false; console.error(error); }
  }

  paypalButton?.addEventListener('click', async () => {
    if (!donationConfigReady) { setDonationStatus('pending', 'Connecting securely', 'Checking the secure payment service. Please try again in a moment.'); return; }
    paypalButton.disabled = true;
    setDonationStatus('pending', 'Opening PayPal', 'Preparing a secure PayPal checkout.');
    try { const order = await createPayPalRedirectOrder(); if (!order.approvalUrl) throw new Error('PayPal did not return an approval URL.'); window.location.assign(order.approvalUrl); } catch (error) { setDonationStatus('unavailable', 'Unable to connect', error.message || 'PayPal checkout could not be started.'); paypalButton.disabled = false; }
  });

  async function captureReturnedPayPalOrder() {
    const params = new URLSearchParams(window.location.search);
    const orderId = params.get('token');
    const cancelled = params.get('paypal') === 'cancelled' || params.has('cancel');
    if (cancelled) { await cancelPayPalOrder(sessionStorage.getItem('mulembe_paypal_order')); setDonationStatus('failed', 'Cancelled', 'No donation was completed.'); window.history.replaceState({}, document.title, window.location.pathname); return; }
    if (!orderId || !donationCard) return;
    setDonationStatus('pending', 'Confirming PayPal', 'Verifying the PayPal payment with the backend.');
    try { await capturePayPalOrder(orderId); window.history.replaceState({}, document.title, window.location.pathname); } catch (error) { setDonationStatus('failed', 'Unable to confirm', error.message || 'PayPal confirmation failed.'); }
  }
  loadDonationConfig();
  captureReturnedPayPalOrder();

  const installButton = document.querySelector('[data-pwa-install]');
  let installPrompt = null;
  if (installButton) {
    window.addEventListener('beforeinstallprompt', event => {
      event.preventDefault();
      installPrompt = event;
      installButton.hidden = false;
    });
    installButton.addEventListener('click', async () => {
      if (!installPrompt) return;
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice?.outcome === 'accepted') installButton.hidden = true;
      installPrompt = null;
    });
    window.addEventListener('appinstalled', () => {
      installButton.hidden = true;
      installPrompt = null;
    });
  }

  if ('serviceWorker' in navigator && window.isSecureContext) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('service-worker.js', { scope: './' })
        .catch(error => console.error('Offline support could not be enabled.', error));
    }, { once: true });
  }
})();
