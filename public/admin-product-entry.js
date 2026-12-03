(() => {
  'use strict';

  const journalKey = 'love-product-entry-pending-v1';
  const $ = id => document.getElementById(id);
  const tr = (en, ar) => {
    try { return localStorage.getItem('love-admin-language') === 'ar' ? ar : en; }
    catch { return en; }
  };
  const localized = [];

  function text(element, en, ar) {
    const node = document.createTextNode(tr(en, ar));
    element.append(node);
    localized.push([node, en, ar]);
    return element;
  }

  function updateLabels() {
    for (const [node, en, ar] of localized) node.nodeValue = tr(en, ar);
    preview.alt = tr('Selected product photo', 'صورة المنتج المختارة');
  }

  function journal(value) {
    const serialized = JSON.stringify(value);
    sessionStorage.setItem(journalKey, serialized);
    if (sessionStorage.getItem(journalKey) !== serialized) throw new Error('RECOVERY_UNAVAILABLE');
  }

  async function send(path, data, contentType = 'application/json') {
    const response = await fetch('/api/v1/admin/' + path, {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': contentType },
      body: contentType === 'application/json' ? JSON.stringify(data) : data
    });
    let result;
    try { result = await response.json(); }
    catch { throw new Error('UNCERTAIN'); }
    if (!response.ok) {
      const error = new Error(result.error?.code || 'REQUEST_FAILED');
      error.status = response.status;
      throw error;
    }
    if (!result.data || typeof result.data.id !== 'string' || !/^\d+$/.test(result.data.id)) {
      throw new Error('UNCERTAIN');
    }
    return result.data;
  }

  // Each write is journaled before it is sent. A lost response must not silently
  // duplicate a brand, product, or photo when an administrator tries again.
  async function create(payload, files, progress = () => {}, publishAfterPhoto = false) {
    if (sessionStorage.getItem(journalKey)) throw new Error('RECONCILIATION_REQUIRED');
    const state = {
      phase: 'prepared', productId: null, brandId: payload.brandId || null,
      uploaded: 0, attached: 0, needsReview: 0, productStatus: null
    };
    journal(state);
    try {
      if (!state.brandId) {
        state.phase = 'brand-request'; journal(state);
        const brand = await send('brands', payload.brand);
        state.brandId = brand.id; state.phase = 'brand-saved'; journal(state);
      }
      state.phase = 'product-request'; journal(state);
      const product = await send('products', {
        brandId: state.brandId,
        deferPublish: true,
        nameEn: payload.name, nameAr: payload.name,
        descriptionEn: payload.description, descriptionAr: payload.description,
        variants: [{ sku: payload.sku, sizeMl: null, priceFils: payload.priceFils }]
      });
      state.productId = product.id;
      state.productStatus = product.status === 'PUBLISHED' ? 'PUBLISHED' : 'DRAFT';
      state.phase = 'product-saved'; journal(state); progress({ ...state });
      for (let index = 0; index < files.length; index++) {
        state.phase = 'image-request'; state.imageIndex = index; journal(state);
        const image = await send(`products/${product.id}/media-quarantine`, files[index], files[index].type);
        if (image.status === 'ATTACHED') state.attached++;
        else state.needsReview++;
        state.uploaded = index + 1; state.phase = 'product-saved'; journal(state);
        progress({ ...state });
      }
      if (publishAfterPhoto && files.length > 0 && state.attached === files.length) {
        state.phase = 'publish-request'; journal(state);
        await send(`products/${product.id}/publish`, {});
        state.productStatus = 'PUBLISHED';
        state.phase = 'published'; journal(state); progress({ ...state });
      }
      sessionStorage.removeItem(journalKey);
      return { ...state, phase: 'complete' };
    } catch (error) {
      error.entryState = state;
      throw error;
    }
  }
  window.LoveProductEntry = { create };

  const section = document.createElement('section');
  section.id = 'unified-product-entry';
  section.className = 'simple-product-entry';
  text(section.appendChild(document.createElement('h3')), 'Add item', 'إضافة منتج');
  text(section.appendChild(document.createElement('p')),
    'Add a photo and the essentials. Super Admin items publish after the photo is attached.',
    'أضف صورة ومعلومات المنتج الأساسية. تُنشر منتجات المدير العام بعد إرفاق الصورة.');

  const form = document.createElement('form');
  form.id = 'unified-product-form';
  section.append(form);

  function field(labelEn, labelAr, name, type = 'text') {
    const label = text(document.createElement('label'), labelEn, labelAr);
    const input = document.createElement(type === 'textarea' ? 'textarea' : 'input');
    if (type !== 'textarea') input.type = type;
    input.name = name;
    input.required = true;
    label.append(input);
    form.append(label);
    return input;
  }

  const photo = field('Photo', 'الصورة', 'photo', 'file');
  photo.accept = 'image/jpeg,image/png,image/webp';
  const preview = document.createElement('img');
  preview.id = 'simple-product-photo-preview';
  preview.hidden = true;
  preview.alt = tr('Selected product photo', 'صورة المنتج المختارة');
  form.append(preview);
  let previewUrl = null;
  photo.addEventListener('change', () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    const file = photo.files?.[0];
    previewUrl = file && file.type.startsWith('image/') ? URL.createObjectURL(file) : null;
    preview.hidden = !previewUrl;
    if (previewUrl) preview.src = previewUrl;
    else preview.removeAttribute('src');
  });

  const name = field('Item name', 'اسم المنتج', 'name');
  name.maxLength = 200;
  const brand = field('Brand', 'العلامة التجارية', 'brand');
  brand.maxLength = 200;
  brand.setAttribute('list', 'simple-product-brands');
  const brandSuggestions = document.createElement('datalist');
  brandSuggestions.id = 'simple-product-brands';
  form.append(brandSuggestions);
  const description = field('Description', 'الوصف', 'description', 'textarea');
  description.maxLength = 10000;
  const price = field('Price (JOD)', 'السعر (دينار أردني)', 'price');
  price.inputMode = 'decimal';
  price.placeholder = '25.000';
  price.pattern = '[0-9]{1,9}([.][0-9]{1,3})?';
  text(form.appendChild(document.createElement('p')),
    'The name and description appear in both languages until you edit their translations in the catalog.',
    'يظهر الاسم والوصف باللغتين إلى أن تُعدّل ترجمتهما من قائمة المنتجات.');
  const submit = text(document.createElement('button'), 'Add item', 'إضافة المنتج');
  submit.type = 'submit';
  form.append(submit);
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  section.append(status);

  const oldBrand = $('brand-form');
  const oldProduct = $('product-form');
  oldBrand.hidden = true;
  oldProduct.hidden = true;
  oldBrand.parentElement.append(section);

  function pendingMessage(state) {
    return tr(
      `A previous save may have completed. Check the catalog and image review before creating again. ${state?.productId ? `Product ID: ${state.productId}. ` : ''}Photos staged: ${state?.uploaded || 0}.`,
      `قد تكون عملية الحفظ السابقة اكتملت. راجع قائمة المنتجات والصور قبل الإضافة مرة أخرى. ${state?.productId ? `رقم المنتج: ${state.productId}. ` : ''}الصور المرفوعة: ${state?.uploaded || 0}.`
    );
  }
  const reconcile = text(document.createElement('button'),
    'I checked the catalog; start a new item', 'راجعت المنتجات؛ ابدأ منتجاً جديداً');
  reconcile.type = 'button';
  reconcile.hidden = true;
  section.append(reconcile);
  reconcile.onclick = () => {
    if (!confirm(tr(
      'Only continue after checking the brand, product, and image review. Starting again may create duplicates. Continue?',
      'استمر فقط بعد مراجعة العلامة والمنتج والصور. قد تؤدي المحاولة الجديدة إلى تكرار البيانات. هل تريد المتابعة؟'
    ))) return;
    try {
      sessionStorage.removeItem(journalKey);
      reconcile.hidden = true;
      submit.disabled = false;
      status.textContent = tr('Ready for a new item.', 'جاهز لإضافة منتج جديد.');
    } catch {
      status.textContent = tr('Browser recovery storage is unavailable.', 'تعذر الوصول إلى تخزين الاستعادة في المتصفح.');
    }
  };
  let existing;
  try { existing = JSON.parse(sessionStorage.getItem(journalKey) || 'null'); }
  catch { existing = {}; }
  if (existing) {
    submit.disabled = true;
    reconcile.hidden = false;
    status.textContent = pendingMessage(existing);
  }

  let brands = [];
  function normalize(value) { return value.trim().replace(/\s+/g, ' ').toLocaleLowerCase(); }
  async function refreshBrands() {
    try {
      const response = await fetch('/api/v1/admin/brands', { credentials: 'same-origin', cache: 'no-store' });
      if (!response.ok) throw new Error('BRANDS_UNAVAILABLE');
      const result = await response.json();
      if (!Array.isArray(result.data)) throw new Error('BRANDS_UNAVAILABLE');
      brands = result.data;
      brandSuggestions.replaceChildren();
      for (const item of brands) {
        for (const value of new Set([item.name_en, item.name_ar])) {
          if (typeof value !== 'string' || !value.trim()) continue;
          const option = document.createElement('option');
          option.value = value;
          option.label = `${item.name_en} / ${item.name_ar}`;
          brandSuggestions.append(option);
        }
      }
      return true;
    } catch {
      status.textContent = tr('Sign in and reload the brand list before adding an item.', 'سجل الدخول وحدّث قائمة العلامات قبل إضافة منتج.');
      return false;
    }
  }

  async function isSuperAdmin() {
    const response = await fetch('/api/v1/admin/me', { credentials: 'same-origin', cache: 'no-store' });
    if (!response.ok) throw new Error('ACCOUNT_UNAVAILABLE');
    const result = await response.json();
    if (!Array.isArray(result.data?.permissions)) throw new Error('ACCOUNT_UNAVAILABLE');
    return result.data.permissions.includes('staff.manage');
  }

  function newSku() {
    if (!window.crypto?.getRandomValues) throw new Error('RANDOM_UNAVAILABLE');
    const bytes = new Uint8Array(6);
    window.crypto.getRandomValues(bytes);
    const suffix = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
    return `LV-${Date.now().toString(36).toUpperCase()}-${suffix}`;
  }

  function parsePriceFils(value) {
    const match = /^(\d{1,9})(?:\.(\d{1,3}))?$/.exec(value.trim());
    if (!match) return null;
    const fils = BigInt(match[1]) * 1000n + BigInt((match[2] || '').padEnd(3, '0'));
    return fils > 0n ? String(fils) : null;
  }

  $('admin-language')?.addEventListener('click', () => setTimeout(updateLabels, 0));
  const dashboard = $('dashboard');
  new MutationObserver(() => {
    if (!dashboard.hidden) refreshBrands();
  }).observe(dashboard, { attributes: true, attributeFilter: ['hidden'] });
  if (!dashboard.hidden) refreshBrands();

  form.onsubmit = async event => {
    event.preventDefault();
    const file = photo.files?.[0];
    if (!file || file.size > 4000000 || !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      status.textContent = tr('Choose one JPEG, PNG, or WebP photo under 4 MB.', 'اختر صورة واحدة JPEG أو PNG أو WebP بحجم أقل من ٤ ميجابايت.');
      return;
    }
    if (!await refreshBrands()) return;
    let publishAfterPhoto;
    try { publishAfterPhoto = await isSuperAdmin(); }
    catch {
      status.textContent = tr('We could not check your publishing permission. Sign in again and retry.', 'تعذر التحقق من صلاحية النشر. سجل الدخول ثم أعد المحاولة.');
      return;
    }
    const priceFils = parsePriceFils(price.value);
    if (!priceFils) {
      status.textContent = tr('Enter a price above zero with up to three decimal places.', 'أدخل سعراً أكبر من صفر بثلاث خانات عشرية كحد أقصى.');
      price.focus();
      return;
    }
    const nameValue = name.value.trim();
    const brandValue = brand.value.trim();
    const descriptionValue = description.value.trim();
    if (!nameValue || !brandValue || !descriptionValue) {
      status.textContent = tr('Fill in the item name, brand, and description.', 'أدخل اسم المنتج والعلامة والوصف.');
      return;
    }
    const matchedBrand = brands.find(item =>
      normalize(item.name_en || '') === normalize(brandValue) ||
      normalize(item.name_ar || '') === normalize(brandValue));
    let sku;
    try { sku = newSku(); }
    catch {
      status.textContent = tr('This browser cannot generate a safe item code. Try another browser.', 'تعذر إنشاء رمز آمن للمنتج في هذا المتصفح. جرّب متصفحاً آخر.');
      return;
    }
    const payload = {
      brandId: matchedBrand?.id || null,
      brand: { nameEn: brandValue, nameAr: brandValue },
      name: nameValue,
      description: descriptionValue,
      priceFils,
      sku
    };
    submit.disabled = true;
    status.textContent = tr('Saving item and photo…', 'جارٍ حفظ المنتج والصورة…');
    try {
      const saved = await create(payload, [file], state => {
        status.textContent = tr(
          `Item ${state.productId} saved; ${state.attached} photo attached and ${state.needsReview} awaiting review.`,
          `تم حفظ المنتج ${state.productId}؛ الصور المرفقة ${state.attached} وبانتظار المراجعة ${state.needsReview}.`
        );
      }, publishAfterPhoto);
      form.reset();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = null;
      preview.hidden = true;
      preview.removeAttribute('src');
      await refreshBrands();
      let refreshFailed = false;
      try { if (typeof window.refresh === 'function') await window.refresh(); }
      catch { refreshFailed = true; }
      status.textContent = tr(
        `Item ${saved.productId} ${saved.productStatus === 'PUBLISHED' ? 'published' : 'saved as a draft'}. ${saved.attached ? 'Photo attached.' : 'Photo needs review.'}${refreshFailed ? ' Catalog refresh failed.' : ''}`,
        `المنتج ${saved.productId} ${saved.productStatus === 'PUBLISHED' ? 'تم نشره' : 'تم حفظه كمسودة'}. ${saved.attached ? 'تم إرفاق الصورة.' : 'تحتاج الصورة إلى مراجعة.'}${refreshFailed ? ' تعذر تحديث قائمة المنتجات.' : ''}`
      );
      submit.disabled = false;
    } catch (error) {
      let state = error.entryState;
      try { if (!state) state = JSON.parse(sessionStorage.getItem(journalKey) || 'null'); }
      catch { /* A missing recovery store is reported below. */ }
      reconcile.hidden = false;
      const reason = error.message === 'MEDIA_STORAGE_UNAVAILABLE'
        ? tr('Photo storage is unavailable. ', 'خدمة تخزين الصور غير متاحة. ')
        : error.status
          ? tr(`The server returned ${error.message} (${error.status}). `, `أعاد الخادم ${error.message} (${error.status}). `)
          : tr('The request result could not be confirmed. ', 'تعذر تأكيد نتيجة الطلب. ');
      status.textContent = reason + pendingMessage(state);
    }
  };
})();
