// ==========================================================================
// منطق پنل مدیریت جامع، فروشندگان، اپراتورها و سفارشات - بوم چاش (boomchash.ir)
// ==========================================================================

/* ==========================================================================
       ADMIN LOGIN & PANEL CONTROLLERS
       ========================================================================== */
    function switchAdminTab(paneId, btn) {
      document.querySelectorAll('.admin-pane').forEach(p => p.classList.remove('active'));
      document.querySelectorAll('.admin-tab-btn').forEach(b => b.classList.remove('active'));
      document.getElementById(paneId).classList.add('active');
      btn.classList.add('active');
    }

    function openAdminPanel() {
      document.getElementById('adminLoginEmail').value = '';
      document.getElementById('adminLoginPassword').value = '';
      openModal('adminLoginModal');
    }

    async function submitAdminLogin(event) {
      event.preventDefault();
      const email = document.getElementById('adminLoginEmail').value.trim();
      const password = document.getElementById('adminLoginPassword').value;

      let authenticated = false;
      if (sbClient) {
        try {
          const { data } = await sbClient.auth.signInWithPassword({ email, password });
          if (data && data.user) authenticated = true;
        } catch (e) {}
      }

      const isPrimaryAdmin = (
        email.toLowerCase() === ADMIN_CREDENTIALS.email.toLowerCase() &&
        password === ADMIN_CREDENTIALS.password
      );

      if (!isPrimaryAdmin) {
        if (sbClient) {
          try { await sbClient.auth.signOut(); } catch (e) {}
        }
        alert('دسترسی به پنل مدیریت فروشگاه فقط برای مدیر کل مجاز است. برای ورود اپراتور سفارش‌ها از دکمه «پنل سفارش‌ها» استفاده کنید.');
        return;
      }

      authenticated = true;

      closeModal('adminLoginModal');
      syncCategoryDropdowns();
      applySocialLinks();
      populateAdminTextInputs();
      renderAdminCategories();
      renderAdminProducts();
      renderSiteMediaAdmin();
      renderSectionsManager();
      renderNavMenuManager();
      renderAdminCustomers();
      renderAdminVendors();
      renderAdminOrderOperators();
      loadAndRenderAdminOrders();
      updateAdminComplaintsUI();
      openModal('adminModal');
    }

    /* --- 1. Product Image & CRUD --- */
    function handleProductImageFile(input) {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = function(e) {
        uploadedProductImageData = e.target.result;
        document.getElementById('admImgUrl').value = '';
        showImagePreview(uploadedProductImageData);
      };
      reader.readAsDataURL(file);
    }

    function syncImageUrlPreview(val) {
      const trimmed = val.trim();
      if (trimmed) { uploadedProductImageData = trimmed; showImagePreview(trimmed); }
      else if (!document.getElementById('admImgFile').files.length) clearProductImage();
    }

    function showImagePreview(src) {
      document.getElementById('admPreviewTag').src = src;
      document.getElementById('admImgPreview').style.display = 'flex';
    }

    function clearProductImage() {
      uploadedProductImageData = '';
      document.getElementById('admImgFile').value = '';
      document.getElementById('admImgUrl').value = '';
      document.getElementById('admImgPreview').style.display = 'none';
    }

    function renderAdminProducts() {
      const box = document.getElementById('adminProductsList');
      if (!box) return;
      box.style.display = 'block';
      const q = (document.getElementById('admProdSearch')?.value || '').trim().toLowerCase();
      const items = q ? PRODUCTS.filter(p =>
        String(p.product_name || '').toLowerCase().includes(q) ||
        String(p.vendor_name || '').toLowerCase().includes(q) ||
        String(p.category_id || '').toLowerCase().includes(q)
      ) : PRODUCTS;
      if (!items.length) {
        box.innerHTML = `<p style="color:var(--text-muted); padding:10px 0;">${q ? 'کالایی با این عبارت یافت نشد.' : 'هنوز کالایی ثبت نشده است.'}</p>`;
        return;
      }
      box.innerHTML = items.map(p => `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:7px 0; border-bottom:1px solid var(--border-light); gap:8px;">
          <span style="display:inline-flex; align-items:center; gap:8px;">
            <span style="width:28px; height:28px; display:inline-flex; align-items:center; justify-content:center; overflow:hidden; border-radius:4px;">${renderMediaThumb(p.images[0])}</span>
            <strong>${p.product_name}</strong> — نمایش در سایت: ${formatMoney(getProductDisplayPricing(p).finalDisplayPrice)} <small style="color:var(--text-muted);">(وارده: ${formatMoney(getProductDisplayPricing(p).basePrice)})</small>
          </span>
          <div style="display:flex; gap:8px; flex-shrink:0;">
            <button type="button" onclick="adminEditProduct(${p.product_id})" style="color:#0066c0; background:none; border:none; cursor:pointer; font-weight:bold;">ویرایش ✏️</button>
            <button type="button" onclick="adminDeleteProduct(${p.product_id})" style="color:var(--accent-red); background:none; border:none; cursor:pointer; font-weight:bold;">حذف 🗑️</button>
          </div>
        </div>
      `).join('');
    }

    async function adminEditProduct(id) {
      const p = PRODUCTS.find(x => x.product_id === id);
      if (!p) return;
      const currentBase = p.base_price !== undefined ? p.base_price : p.price;
      const newName = prompt('نام جدید محصول:', p.product_name);
      if (newName === null) return;
      const newPrice = prompt('قیمت جدید وارده توسط فروشنده (تومان - ۱۰٪ به صورت خودکار اضافه می‌شود):', currentBase);
      if (newPrice === null) return;
      const newStock = prompt('موجودی جدید در انبار:', p.stock);
      if (newStock === null) return;
      p.product_name = newName.trim() || p.product_name;
      const enteredBase = Number(newPrice);
      if (Number.isFinite(enteredBase) && enteredBase > 0) {
        p.base_price = enteredBase;
        p.price = calcDisplayPrice(enteredBase);
        if (p.base_discount_price) {
          p.discount_price = calcDisplayPrice(p.base_discount_price);
        } else if (p.discount_price) {
          p.base_discount_price = p.discount_price;
          p.discount_price = calcDisplayPrice(p.discount_price);
        }
      }
      p.stock = Math.max(0, Number(newStock) || 0);
      saveProducts();
      if (sbClient && p.db_id) {
        try { await sbClient.from('products').update({ title: p.product_name, price: p.discount_price || p.price }).eq('id', p.db_id); } catch (e) {}
      }
      syncCategoryDropdowns();
      renderCategories();
      renderBestTabs();
      renderAdminProducts();
      renderAllSections();
    }

    async function adminDeleteProduct(id) {
      const target = PRODUCTS.find(p => p.product_id === id);
      PRODUCTS = PRODUCTS.filter(p => p.product_id !== id);
      saveProducts();
      if (sbClient && target && target.db_id) {
        try { await sbClient.from('products').delete().eq('id', target.db_id); } catch (e) {}
      }
      renderAdminProducts();
      renderAllSections();
    }

    async function adminAddProduct() {
      const product_name = document.getElementById('admTitle').value.trim();
      const price = Number(document.getElementById('admPrice').value);
      const discount_price = Number(document.getElementById('admDiscount').value) || null;
      const category_id = document.getElementById('admCat').value;
      const emoji = document.getElementById('admEmoji').value.trim() || '🌿';
      const urlVal = document.getElementById('admImgUrl').value.trim();
      const mediaItem = uploadedProductImageData || urlVal || emoji;
      const description = document.getElementById('admDesc').value.trim();

      if (!product_name || !price) return alert('نام محصول و قیمت الزامی است.');

      const displayPrice = calcDisplayPrice(price);
      const displayDiscount = discount_price ? calcDisplayPrice(discount_price) : null;

      const newProd = {
        product_id: Date.now(), vendor_id: 'admin_boomchash', vendor_name: 'فروشگاه مرکزی بوم چاش',
        category_id, product_name, description: description || 'محصول طبیعی و باکیفیت عرضه شده در بوم چاش',
        base_price: price, price: displayPrice,
        base_discount_price: discount_price, discount_price: displayDiscount,
        stock: 25, sold: 1, rating: 5.0, reviews: 1,
        images: [mediaItem], section: 'saver', status: 'active'
      };

      if (sbClient) {
        try {
          const { data: inserted } = await sbClient.from('products').insert([{
            title: product_name,
            price: displayDiscount || displayPrice,
            image_url: isImageSource(mediaItem) ? mediaItem : '',
            category: category_id,
            stock: 25,
            description: newProd.description
          }]).select();
          if (inserted && inserted[0]) {
            newProd.db_id = inserted[0].id;
            newProd.product_id = inserted[0].id;
          }
        } catch (e) {}
      }

      newProd.subgroup = document.getElementById('admSubgroup')?.value || '';
      newProd.leaf = document.getElementById('admLeaf')?.value || '';
      PRODUCTS.unshift(newProd);
      saveProducts();
      syncCategoryDropdowns();
      renderCategories();
      renderBestTabs();
      document.getElementById('admTitle').value = '';
      document.getElementById('admPrice').value = '';
      document.getElementById('admDiscount').value = '';
      document.getElementById('admDesc').value = '';
      if (document.getElementById('adminCatSuggestChips')) document.getElementById('adminCatSuggestChips').innerHTML = '';
      clearProductImage();
      renderAdminProducts();
      renderAllSections();
      alert('محصول جدید اضافه شد و دسته‌بندی آن برای همه مشتریان فعال گردید!');
    }

    /* --- 2. Categories with Real Image Upload --- */
    function adminCreateCategory() {
      const name_fa = document.getElementById('newCatFa').value.trim();
      const name_en = document.getElementById('newCatEn').value.trim() || name_fa;
      const iconText = document.getElementById('newCatIcon').value.trim() || '📦';
      const fileInput = document.getElementById('newCatFile');

      if (!name_fa) return alert('نام دسته‌بندی را وارد کنید.');

      const finalizeAdd = (finalIcon) => {
        CATEGORIES.push({ category_id: 'cat_' + Date.now(), name_fa, name_en, name_ar: name_fa, icon: finalIcon });
        document.getElementById('newCatFa').value = '';
        document.getElementById('newCatEn').value = '';
        if (fileInput) fileInput.value = '';
        saveCategories();
        alert('دسته‌بندی جدید اضافه شد!');
      };

      if (fileInput && fileInput.files && fileInput.files[0]) {
        const reader = new FileReader();
        reader.onload = e => finalizeAdd(e.target.result);
        reader.readAsDataURL(fileInput.files[0]);
      } else {
        finalizeAdd(iconText);
      }
    }

    function adminEditCategory(catId) {
      const target = CATEGORIES.find(c => c.category_id === catId);
      if (!target) return;
      const nextFa = prompt('نام جدید دسته‌بندی (فارسی):', target.name_fa);
      if (nextFa === null) return;
      const nextEn = prompt('نام جدید دسته‌بندی (انگلیسی):', target.name_en);
      if (nextEn === null) return;
      target.name_fa = nextFa.trim() || target.name_fa;
      target.name_en = nextEn.trim() || target.name_en;
      target.name_ar = target.name_fa;
      saveCategories();
    }

    function adminChangeCategoryImage(catId, input) {
      const file = input.files && input.files[0];
      if (!file) return;
      const target = CATEGORIES.find(c => c.category_id === catId);
      if (!target) return;
      const reader = new FileReader();
      reader.onload = e => {
        target.icon = e.target.result;
        saveCategories();
      };
      reader.readAsDataURL(file);
    }

    function adminDeleteCategory(catId) {
      if (CATEGORIES.length <= 1) return alert('حداقل یک دسته‌بندی باید باقی بماند.');
      CATEGORIES = CATEGORIES.filter(c => c.category_id !== catId);
      if (activeCategory === catId) activeCategory = 'all';
      saveCategories();
    }

    function renderAdminCategories() {
      const box = document.getElementById('adminCategoriesList');
      if (!box) return;
      box.innerHTML = CATEGORIES.map(c => `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:8px 6px; border-bottom:1px solid var(--border-light); gap:8px; flex-wrap:wrap;">
          <span style="display:inline-flex; align-items:center; gap:8px;">
            <span class="media-slot-preview" style="width:34px; height:34px; font-size:18px;">${renderMediaThumb(c.icon)}</span>
            <strong>${c.name_fa}</strong> <small style="color:var(--text-muted);">(${c.name_en})</small>
          </span>
          <div style="display:flex; align-items:center; gap:8px;">
            <label style="font-size:11px; color:var(--accent-green); cursor:pointer; font-weight:bold; border:1px solid var(--border-light); padding:3px 7px; border-radius:4px; background:#fff;">
              🖼️ تغییر عکس
              <input type="file" accept="image/*" onchange="adminChangeCategoryImage('${c.category_id}', this)" style="display:none;" />
            </label>
            <button type="button" onclick="adminEditCategory('${c.category_id}')" style="color:#0066c0; background:none; border:none; cursor:pointer; font-weight:bold;">ویرایش نام ✏️</button>
            <button type="button" onclick="adminDeleteCategory('${c.category_id}')" style="color:var(--accent-red); background:none; border:none; cursor:pointer; font-weight:bold;">حذف 🗑️</button>
          </div>
        </div>
      `).join('');
    }

    /* --- 3. All Site Media / Stickers Replacement --- */
    function renderSiteMediaAdmin() {
      const box = document.getElementById('siteMediaSlotsContainer');
      if (!box) return;
      box.innerHTML = SITE_MEDIA_LABELS.map(item => `
        <div class="media-slot-card">
          <div style="display:flex; align-items:center; gap:10px;">
            <div class="media-slot-preview">${renderMediaThumb(SITE_MEDIA[item.key])}</div>
            <div>
              <strong style="font-size:12px; display:block;">${item.label}</strong>
              <small style="font-size:10px; color:var(--text-muted);">${isImageSource(SITE_MEDIA[item.key]) ? 'تصویر سفارشی بارگذاری شده' : 'استیکر/آیکون پیش‌فرض'}</small>
            </div>
          </div>
          <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
            <label class="add-cart-btn" style="width:auto; padding:6px 10px; font-size:11px; cursor:pointer;">
              📁 انتخاب فایل عکس
              <input type="file" accept="image/*" onchange="uploadSlotMediaFile('${item.key}', this)" style="display:none;" />
            </label>
            <button type="button" class="hero-cta" style="padding:6px 10px; font-size:11px; border:1px solid var(--border-light);" onclick="setSlotMediaUrl('${item.key}')">🔗 لینک عکس</button>
            <button type="button" onclick="resetSlotMedia('${item.key}')" style="background:none; border:none; color:var(--accent-red); font-size:11px; cursor:pointer;">بازنشانی</button>
          </div>
        </div>
      `).join('');
    }

    function uploadSlotMediaFile(key, input) {
      const file = input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = e => {
        SITE_MEDIA[key] = e.target.result;
        saveSiteMedia();
      };
      reader.readAsDataURL(file);
    }

    function setSlotMediaUrl(key) {
      const url = prompt('لینک مستقیم تصویر (URL) را وارد کنید:', isImageSource(SITE_MEDIA[key]) ? SITE_MEDIA[key] : '');
      if (url && url.trim()) {
        SITE_MEDIA[key] = url.trim();
        saveSiteMedia();
      }
    }

    function resetSlotMedia(key) {
      SITE_MEDIA[key] = DEFAULT_SITE_MEDIA[key];
      saveSiteMedia();
    }

    /* --- 4. Full Section Titles, Add/Delete Sections & Navigation Management --- */
    function populateAdminTextInputs() {
      document.getElementById('cfgBrandName').value = SITE_TEXTS.brandName;
      document.getElementById('cfgBrandSub').value = SITE_TEXTS.brandSub;
      document.getElementById('cfgPhone').value = SITE_TEXTS.phone;
      document.getElementById('cfgDomain').value = SITE_TEXTS.domain;
      document.getElementById('cfgHeroTag').value = SITE_TEXTS.heroTag;
      document.getElementById('cfgHeroTitle').value = SITE_TEXTS.heroTitle;
      document.getElementById('cfgHeroSub').value = SITE_TEXTS.heroSub;
      document.getElementById('cfgSidePromoTitle').value = SITE_TEXTS.sidePromoTitle;
      document.getElementById('cfgSidePromoSub').value = SITE_TEXTS.sidePromoSub;
      document.getElementById('cfgFooterTitle').value = SITE_TEXTS.footerTitle;
      document.getElementById('cfgFooterAbout').value = SITE_TEXTS.footerAbout;
      document.getElementById('cfgCopyright').value = SITE_TEXTS.copyright;
    }

    async function saveSiteTexts() {
      SITE_TEXTS = {
        brandName: document.getElementById('cfgBrandName').value.trim() || DEFAULT_SITE_TEXTS.brandName,
        brandSub: document.getElementById('cfgBrandSub').value.trim() || DEFAULT_SITE_TEXTS.brandSub,
        phone: document.getElementById('cfgPhone').value.trim() || DEFAULT_SITE_TEXTS.phone,
        domain: document.getElementById('cfgDomain').value.trim() || DEFAULT_SITE_TEXTS.domain,
        heroTag: document.getElementById('cfgHeroTag').value.trim() || DEFAULT_SITE_TEXTS.heroTag,
        heroTitle: document.getElementById('cfgHeroTitle').value.trim() || DEFAULT_SITE_TEXTS.heroTitle,
        heroSub: document.getElementById('cfgHeroSub').value.trim() || DEFAULT_SITE_TEXTS.heroSub,
        sidePromoTitle: document.getElementById('cfgSidePromoTitle').value.trim() || DEFAULT_SITE_TEXTS.sidePromoTitle,
        sidePromoSub: document.getElementById('cfgSidePromoSub').value.trim() || DEFAULT_SITE_TEXTS.sidePromoSub,
        footerTitle: document.getElementById('cfgFooterTitle').value.trim() || DEFAULT_SITE_TEXTS.footerTitle,
        footerAbout: document.getElementById('cfgFooterAbout').value.trim() || DEFAULT_SITE_TEXTS.footerAbout,
        copyright: document.getElementById('cfgCopyright').value.trim() || DEFAULT_SITE_TEXTS.copyright
      };
      localStorage.setItem('boomchash_site_texts_v5', JSON.stringify(SITE_TEXTS));
      applySiteTextsAndSections();

      if (sbClient) {
        try {
          const { data: existing } = await sbClient.from('store_settings').select('phone').limit(1);
          if (existing && existing.length > 0) {
            await sbClient.from('store_settings').update({ store_name: SITE_TEXTS.brandName, phone: SITE_TEXTS.phone }).eq('phone', existing[0].phone);
          } else {
            await sbClient.from('store_settings').insert([{ phone: SITE_TEXTS.phone, store_name: SITE_TEXTS.brandName }]);
          }
        } catch (e) {}
      }

      alert('متون هدر، بنرها و فوتر ذخیره شد!');
    }

    function saveSectionsState() {
      localStorage.setItem('boomchash_sections_v5', JSON.stringify(SECTIONS_STATE));
      localStorage.setItem('boomchash_custom_sections', JSON.stringify(CUSTOM_SECTIONS));
      applySiteTextsAndSections();
      renderSectionsManager();
    }

    function renderSectionsManager() {
      const box = document.getElementById('sectionsManagerList');
      if (!box) return;

      const builtInRows = SECTIONS_STATE.filter(s => !s.deleted).map((sec, idx) => `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:7px 6px; border-bottom:1px solid var(--border-light); gap:8px; flex-wrap:wrap;">
          <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer;">
            <input type="checkbox" ${sec.visible !== false ? 'checked' : ''} onchange="toggleBuiltInSection(${idx}, this.checked)" />
            <span><strong>${sec.title}</strong> <small style="color:var(--text-muted);">(${sec.label})</small></span>
          </label>
          <div style="display:flex; gap:8px;">
            ${sec.titleId ? `<button type="button" onclick="editBuiltInSectionTitle(${idx})" style="color:#0066c0; background:none; border:none; cursor:pointer; font-weight:bold;">ویرایش عنوان ✏️</button>` : ''}
            ${sec.removable ? `<button type="button" onclick="deleteBuiltInSection(${idx})" style="color:var(--accent-red); background:none; border:none; cursor:pointer; font-weight:bold;">حذف بخش 🗑️</button>` : ''}
          </div>
        </div>
      `).join('');

      const customRows = CUSTOM_SECTIONS.map((cs, cIdx) => `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:7px 6px; border-bottom:1px solid var(--border-light); background:#fffbeb; gap:8px; flex-wrap:wrap;">
          <label style="display:inline-flex; align-items:center; gap:6px; cursor:pointer;">
            <input type="checkbox" ${cs.visible !== false ? 'checked' : ''} onchange="toggleCustomSection(${cIdx}, this.checked)" />
            <span><strong>${cs.title}</strong> <small style="color:var(--accent-green);">(بخش سفارشی)</small></span>
          </label>
          <div style="display:flex; gap:8px;">
            <button type="button" onclick="editCustomSection(${cIdx})" style="color:#0066c0; background:none; border:none; cursor:pointer; font-weight:bold;">ویرایش ✏️</button>
            <button type="button" onclick="deleteCustomSection(${cIdx})" style="color:var(--accent-red); background:none; border:none; cursor:pointer; font-weight:bold;">حذف 🗑️</button>
          </div>
        </div>
      `).join('');

      box.innerHTML = builtInRows + customRows;
    }

    function toggleBuiltInSection(idx, checked) {
      SECTIONS_STATE[idx].visible = checked;
      saveSectionsState();
    }

    function editBuiltInSectionTitle(idx) {
      const next = prompt('عنوان جدید این بخش را وارد کنید:', SECTIONS_STATE[idx].title);
      if (next !== null && next.trim()) {
        SECTIONS_STATE[idx].title = next.trim();
        saveSectionsState();
      }
    }

    function deleteBuiltInSection(idx) {
      if (!confirm('آیا مطمئن هستید که می‌خواهید این بخش را از صفحه حذف کنید؟')) return;
      SECTIONS_STATE[idx].deleted = true;
      saveSectionsState();
    }

    function addCustomSection() {
      const title = document.getElementById('newCustomSecTitle').value.trim();
      const desc = document.getElementById('newCustomSecDesc').value.trim();
      if (!title) return alert('عنوان بخش جدید را وارد کنید.');
      CUSTOM_SECTIONS.push({ id: 'cs_' + Date.now(), title, desc, visible: true });
      document.getElementById('newCustomSecTitle').value = '';
      document.getElementById('newCustomSecDesc').value = '';
      saveSectionsState();
    }

    function toggleCustomSection(cIdx, checked) {
      CUSTOM_SECTIONS[cIdx].visible = checked;
      saveSectionsState();
    }

    function editCustomSection(cIdx) {
      const nextTitle = prompt('عنوان جدید بخش:', CUSTOM_SECTIONS[cIdx].title);
      if (nextTitle === null) return;
      const nextDesc = prompt('متن توضیح بخش:', CUSTOM_SECTIONS[cIdx].desc);
      if (nextDesc === null) return;
      CUSTOM_SECTIONS[cIdx].title = nextTitle.trim() || CUSTOM_SECTIONS[cIdx].title;
      CUSTOM_SECTIONS[cIdx].desc = nextDesc.trim();
      saveSectionsState();
    }

    function deleteCustomSection(cIdx) {
      CUSTOM_SECTIONS.splice(cIdx, 1);
      saveSectionsState();
    }

    function renderNavMenuManager() {
      const box = document.getElementById('navMenuManagerList');
      if (!box) return;
      box.innerHTML = NAV_ITEMS.map((item, idx) => `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:6px 4px; border-bottom:1px solid var(--border-light);">
          <span><strong>${item.label}</strong> <small style="color:var(--text-muted);">(${item.href})</small></span>
          <div style="display:flex; gap:8px;">
            <button type="button" onclick="editNavItem(${idx})" style="color:#0066c0; background:none; border:none; cursor:pointer; font-weight:bold;">ویرایش ✏️</button>
            <button type="button" onclick="deleteNavItem(${idx})" style="color:var(--accent-red); background:none; border:none; cursor:pointer; font-weight:bold;">حذف 🗑️</button>
          </div>
        </div>
      `).join('');
    }

    function addNavMenuItem() {
      const label = document.getElementById('newNavLabel').value.trim();
      const href = document.getElementById('newNavHref').value.trim() || '#';
      if (!label) return alert('عنوان منو را وارد کنید.');
      NAV_ITEMS.push({ id: 'nav_' + Date.now(), label, href });
      document.getElementById('newNavLabel').value = '';
      document.getElementById('newNavHref').value = '';
      localStorage.setItem('boomchash_nav_items', JSON.stringify(NAV_ITEMS));
      renderNavMenu();
      renderNavMenuManager();
    }

    function editNavItem(idx) {
      const nextLabel = prompt('عنوان جدید لینک منو:', NAV_ITEMS[idx].label);
      if (nextLabel === null) return;
      const nextHref = prompt('مقصد لینک:', NAV_ITEMS[idx].href);
      if (nextHref === null) return;
      NAV_ITEMS[idx].label = nextLabel.trim() || NAV_ITEMS[idx].label;
      NAV_ITEMS[idx].href = nextHref.trim() || NAV_ITEMS[idx].href;
      localStorage.setItem('boomchash_nav_items', JSON.stringify(NAV_ITEMS));
      renderNavMenu();
      renderNavMenuManager();
    }

    function deleteNavItem(idx) {
      NAV_ITEMS.splice(idx, 1);
      localStorage.setItem('boomchash_nav_items', JSON.stringify(NAV_ITEMS));
      renderNavMenu();
      renderNavMenuManager();
    }

    /* --- 5. Social Links --- */
    const DEFAULT_SOCIALS = { tg: 'https://t.me/boomchash', ig: 'https://instagram.com/boomchash', bale: 'https://ble.ir/boomchash', rubika: 'https://rubika.ir/boomchash', eitaa: 'https://eitaa.com/boomchash' };

    function applySocialLinks() {
      const saved = JSON.parse(localStorage.getItem('boomchash_socials') || 'null') || DEFAULT_SOCIALS;
      const map = { tg: 'link-tg', ig: 'link-ig', bale: 'link-bale', rubika: 'link-rubika', eitaa: 'link-eitaa' };
      Object.keys(map).forEach(k => { const el = document.getElementById(map[k]); if (el && saved[k]) el.href = saved[k]; });
      if (document.getElementById('socTelegram')) {
        document.getElementById('socTelegram').value = saved.tg || '';
        document.getElementById('socInstagram').value = saved.ig || '';
        document.getElementById('socBale').value = saved.bale || '';
        document.getElementById('socRubika').value = saved.rubika || '';
        document.getElementById('socEitaa').value = saved.eitaa || '';
      }
    }

    function saveSocialLinks() {
      const updated = {
        tg: document.getElementById('socTelegram').value.trim() || DEFAULT_SOCIALS.tg,
        ig: document.getElementById('socInstagram').value.trim() || DEFAULT_SOCIALS.ig,
        bale: document.getElementById('socBale').value.trim() || DEFAULT_SOCIALS.bale,
        rubika: document.getElementById('socRubika').value.trim() || DEFAULT_SOCIALS.rubika,
        eitaa: document.getElementById('socEitaa').value.trim() || DEFAULT_SOCIALS.eitaa
      };
      localStorage.setItem('boomchash_socials', JSON.stringify(updated));
      applySocialLinks();
      alert('لینک شبکه‌های اجتماعی به‌روزرسانی شد!');
    }

    function subscribeNewsletter() {
      const email = document.getElementById('newsEmail').value.trim();
      if (!email) return alert('لطفاً ایمیل خود را وارد کنید.');
      alert('عضویت شما در خبرنامه بوم چاش ثبت شد.');
      document.getElementById('newsEmail').value = '';
    }

    let remainingSec = 14 * 3600 + 28 * 60 + 45;
    setInterval(() => {
      if (remainingSec > 0) remainingSec--;
      const h = String(Math.floor(remainingSec / 3600)).padStart(2, '0');
      const m = String(Math.floor((remainingSec % 3600) / 60)).padStart(2, '0');
      const s = String(remainingSec % 60).padStart(2, '0');
      const timerEl = document.getElementById('saverTimer');
      if (timerEl) timerEl.innerText = `${h} : ${m} : ${s}`;
    }, 1000);

    /* ==========================================================================
       VENDORS / SERVICE PROVIDERS SYSTEM (REGISTRATION, LOGIN, STOREFRONT, REVIEWS & ADMIN RECORDS)
       ========================================================================== */
    const VENDORS_STORAGE_KEY = 'boomchash_registered_vendors_v1';
    const VENDOR_SESSION_KEY = 'boomchash_active_vendor_v1';
    const STORE_REVIEWS_KEY = 'boomchash_store_reviews_v1';
    let vendorFormMode = 'register';
    let selectedStoreStar = 5;

    function getRegisteredVendors() {
      try {
        return JSON.parse(localStorage.getItem(VENDORS_STORAGE_KEY) || '[]');
      } catch (_) {
        return [];
      }
    }

    function saveRegisteredVendors(list) {
      localStorage.setItem(VENDORS_STORAGE_KEY, JSON.stringify(list));
      renderAdminVendors();
    }

    function getActiveVendor() {
      try {
        return JSON.parse(localStorage.getItem(VENDOR_SESSION_KEY) || 'null');
      } catch (_) {
        return null;
      }
    }

    function setActiveVendor(vndObj) {
      if (vndObj) {
        localStorage.setItem(VENDOR_SESSION_KEY, JSON.stringify(vndObj));
      } else {
        localStorage.removeItem(VENDOR_SESSION_KEY);
      }
      updateVendorListingVisibility();
    }

    function getPersianTodayDate() {
      try {
        return new Date().toLocaleDateString('fa-IR');
      } catch (_) {
        return new Date().toISOString().slice(0, 10);
      }
    }

    function openVendorPortalModal() {
      const activeVnd = getActiveVendor();
      if (activeVnd) {
        switchVendorPortalMode('dashboard');
      } else {
        switchVendorPortalMode('login');
      }
      const modalEl = document.getElementById('vendorPortalModal');
      if (modalEl) {
        modalEl.classList.add('open');
        modalEl.style.display = 'flex';
      }
    }

    function switchVendorPortalMode(mode) {
      vendorFormMode = mode;
      const dashView = document.getElementById('vendorDashboardView');
      const loginView = document.getElementById('vendorLoginView');
      const regView = document.getElementById('vendorRegisterView');
      const activeVnd = getActiveVendor();

      if (mode === 'dashboard' && activeVnd) {
        dashView.style.display = 'block';
        loginView.style.display = 'none';
        regView.style.display = 'none';

        const socials = activeVnd.socials || {};
        const activeSocialBadges = [
          socials.eitaa ? 'ایتا' : '',
          socials.rubika ? 'روبیکا' : '',
          socials.instagram ? 'اینستاگرام' : '',
          socials.whatsapp ? 'واتساپ' : '',
          socials.telegram ? 'تلگرام' : '',
          socials.bale ? 'بله' : ''
        ].filter(Boolean);

        document.getElementById('vendorDashboardSummary').innerHTML = `
          <div class="user-panel-header">
            <div>
              <strong style="font-size:14px;">🏪 فروشگاه: ${activeVnd.store_name}</strong>
              <div style="color:var(--text-secondary);">مدیر فروشگاه: ${activeVnd.first_name} ${activeVnd.last_name} | تاریخ تأسیس: ${activeVnd.established_date}</div>
            </div>
            <button type="button" class="btn-logout-sm" onclick="logoutVendorPortal()">خروج از پنل فروشگاه</button>
          </div>
          <div><strong>کدملی / شناسه ملی:</strong> ${activeVnd.national_id} | <strong>تاریخ تولد:</strong> ${activeVnd.birth_date || '-'} | <strong>تأهل:</strong> ${activeVnd.marital_status || '-'}</div>
          <div><strong>شماره تماس:</strong> ${activeVnd.phone} (${activeVnd.show_phone_public ? '✅ قابل نمایش برای همگان' : '🔒 مخفی از دید عموم'})</div>
          <div><strong>موقعیت:</strong> استان ${activeVnd.province}، شهر ${activeVnd.city} — ${activeVnd.approx_address}</div>
          <div><strong>شبکه‌های اجتماعی فعال:</strong> ${activeSocialBadges.length ? activeSocialBadges.join('، ') : 'لینکی ثبت نشده است'}</div>
        `;

        const ownItems = PRODUCTS.filter(p => p.vendor_id === activeVnd.vendor_id || p.vendor_name === activeVnd.store_name);
        const listBox = document.getElementById('vendorOwnProductsList');
        if (listBox) {
          listBox.innerHTML = ownItems.length
            ? ownItems.map(item => `
              <div style="display:flex; justify-content:space-between; align-items:center; padding:8px; border-bottom:1px solid var(--border-light); gap:8px;">
                <span style="display:inline-flex; align-items:center; gap:8px;">
                  <span style="width:28px; height:28px; display:inline-flex; align-items:center; justify-content:center; overflow:hidden; border-radius:4px;">${renderMediaThumb(item.images[0])}</span>
                  <strong>${item.product_name}</strong> — قیمت قابل نمایش: ${formatMoney(getProductDisplayPricing(item).finalDisplayPrice)} <small style="color:var(--text-muted);">(وارده: ${formatMoney(getProductDisplayPricing(item).basePrice)})</small>
                </span>
                <button type="button" class="hero-cta" style="padding:4px 10px; font-size:11px; border:1px solid var(--border-light);" onclick="closeModal('vendorPortalModal'); openProductPreview(${item.product_id});">مشاهده</button>
              </div>
            `).join('')
            : '<p style="color:var(--text-muted); padding:10px 0;">هنوز کالا یا خدمتی در این فروشگاه ثبت نکرده‌اید. روی دکمه «افزودن کالا یا خدمت به این فروشگاه» کلیک کنید.</p>';
        }
        return;
      }

      dashView.style.display = 'none';
      loginView.style.display = mode === 'login' ? 'block' : 'none';
      regView.style.display = (mode === 'register' || mode === 'edit') ? 'block' : 'none';

      if (mode === 'register') {
        populateProvinceSelect('vndProvince', 'vndCity');
        document.getElementById('vndStoreName').value = '';
        document.getElementById('vndEstablishedDate').value = getPersianTodayDate();
        document.getElementById('vndPassword').value = '';
        document.getElementById('vndPasswordConfirm').value = '';
        document.getElementById('vndFirstName').value = '';
        document.getElementById('vndLastName').value = '';
        document.getElementById('vndNationalId').value = '';
        document.getElementById('vndBirthDate').value = '';
        document.getElementById('vndMaritalStatus').value = '';
        document.getElementById('vndPhone').value = '';
        document.getElementById('vndShowPhonePublic').checked = true;
        document.getElementById('vndApproxAddress').value = '';
        ['vndLinkEitaa', 'vndLinkRubika', 'vndLinkInstagram', 'vndLinkWhatsapp', 'vndLinkTelegram', 'vndLinkBale'].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.value = '';
        });
        document.getElementById('vndSubmitBtn').innerText = '✅ ثبت فروشگاه و ورود به پنل فروشنده';
      } else if (mode === 'edit' && activeVnd) {
        populateProvinceSelect('vndProvince', 'vndCity', activeVnd.province, activeVnd.city);
        document.getElementById('vndStoreName').value = activeVnd.store_name || '';
        document.getElementById('vndEstablishedDate').value = activeVnd.established_date || getPersianTodayDate();
        document.getElementById('vndPassword').value = activeVnd.password || '';
        document.getElementById('vndPasswordConfirm').value = activeVnd.password || '';
        document.getElementById('vndFirstName').value = activeVnd.first_name || '';
        document.getElementById('vndLastName').value = activeVnd.last_name || '';
        document.getElementById('vndNationalId').value = activeVnd.national_id || '';
        document.getElementById('vndBirthDate').value = activeVnd.birth_date || '';
        document.getElementById('vndMaritalStatus').value = activeVnd.marital_status || '';
        document.getElementById('vndPhone').value = activeVnd.phone || '';
        document.getElementById('vndShowPhonePublic').checked = Boolean(activeVnd.show_phone_public);
        document.getElementById('vndApproxAddress').value = activeVnd.approx_address || '';
        const soc = activeVnd.socials || {};
        document.getElementById('vndLinkEitaa').value = soc.eitaa || '';
        document.getElementById('vndLinkRubika').value = soc.rubika || '';
        document.getElementById('vndLinkInstagram').value = soc.instagram || '';
        document.getElementById('vndLinkWhatsapp').value = soc.whatsapp || '';
        document.getElementById('vndLinkTelegram').value = soc.telegram || '';
        document.getElementById('vndLinkBale').value = soc.bale || '';
        document.getElementById('vndSubmitBtn').innerText = '💾 ذخیره تغییرات فروشگاه';
      }
    }

    function logoutVendorPortal() {
      setActiveVendor(null);
      switchVendorPortalMode('login');
    }

    function handleVendorRegisterSubmit() {
      const store_name = document.getElementById('vndStoreName').value.trim();
      const established_date = document.getElementById('vndEstablishedDate').value.trim() || getPersianTodayDate();
      const password = document.getElementById('vndPassword').value;
      const password_confirm = document.getElementById('vndPasswordConfirm').value;
      const first_name = document.getElementById('vndFirstName').value.trim();
      const last_name = document.getElementById('vndLastName').value.trim();
      const national_id = document.getElementById('vndNationalId').value.trim();
      const birth_date = document.getElementById('vndBirthDate').value.trim();
      const marital_status = document.getElementById('vndMaritalStatus').value;
      const phone = document.getElementById('vndPhone').value.trim();
      const show_phone_public = document.getElementById('vndShowPhonePublic').checked;
      const province = document.getElementById('vndProvince').value.trim();
      const city = document.getElementById('vndCity').value.trim();
      const approx_address = document.getElementById('vndApproxAddress').value.trim();

      if (!store_name || !password || !password_confirm || !first_name || !last_name || !national_id || !birth_date || !marital_status || !phone || !province || !city || !approx_address) {
        return alert('لطفاً تمامی فیلدهای ستاره‌دار را به‌طور کامل پر کنید.');
      }
      if (password.length < 6) {
        return alert('رمز عبور باید حداقل ۶ کاراکتر باشد.');
      }
      if (password !== password_confirm) {
        return alert('رمز عبور و تکرار رمز عبور دقیقاً برابر نیستند.');
      }
      if (!/^\d{10,11}$/.test(national_id)) {
        return alert('کد ملی باید ۱۰ رقم و شناسه ملی ۱۱ رقم عددی باشد.');
      }
      if (!/^09\d{9}$/.test(phone)) {
        return alert('شماره تماس باید ۱۱ رقم و با 09 شروع شود.');
      }

      const socials = {
        eitaa: document.getElementById('vndLinkEitaa').value.trim(),
        rubika: document.getElementById('vndLinkRubika').value.trim(),
        instagram: document.getElementById('vndLinkInstagram').value.trim(),
        whatsapp: document.getElementById('vndLinkWhatsapp').value.trim(),
        telegram: document.getElementById('vndLinkTelegram').value.trim(),
        bale: document.getElementById('vndLinkBale').value.trim()
      };

      const vendors = getRegisteredVendors();
      const currentActive = getActiveVendor();
      const duplicateStore = vendors.find(v =>
        v.store_name.toLowerCase() === store_name.toLowerCase() &&
        (!currentActive || v.vendor_id !== currentActive.vendor_id)
      );
      if (duplicateStore) {
        return alert('این نام فروشگاه یا نام کاربری قبلاً ثبت شده است. لطفاً نام دیگری انتخاب کنید.');
      }

      const vendorRecord = {
        vendor_id: currentActive ? currentActive.vendor_id : ('vnd_' + Date.now()),
        store_name,
        established_date,
        password,
        first_name,
        last_name,
        national_id,
        birth_date,
        marital_status,
        phone,
        show_phone_public,
        province,
        city,
        approx_address,
        socials,
        admin_approved: currentActive ? Boolean(currentActive.admin_approved) : false,
        suspended: currentActive ? Boolean(currentActive.suspended) : false,
        updated_at: new Date().toISOString()
      };

      const existingIdx = vendors.findIndex(v => v.vendor_id === vendorRecord.vendor_id);
      if (existingIdx >= 0) vendors[existingIdx] = vendorRecord;
      else vendors.push(vendorRecord);

      saveRegisteredVendors(vendors);
      setActiveVendor(vendorRecord);
      switchVendorPortalMode('dashboard');
      alert(`فروشگاه «${store_name}» ثبت شد. پس از بررسی و تأیید نهایی توسط مدیر سایت، فروشگاه و محصولات شما برای سایر کاربران قابل نمایش خواهد شد.`);
    }

    function handleVendorLogin() {
      const storeInput = document.getElementById('vndLoginStoreName').value.trim().toLowerCase();
      const passInput = document.getElementById('vndLoginPassword').value;

      if (!storeInput || !passInput) {
        return alert('لطفاً نام فروشگاه (یا نام کاربری) و رمز عبور را وارد کنید.');
      }

      const vendors = getRegisteredVendors();
      const matched = vendors.find(v =>
        (v.store_name || '').toLowerCase() === storeInput && v.password === passInput
      );

      if (!matched) {
        return alert('نام فروشگاه یا رمز عبور واردشده صحیح نیست.');
      }

      setActiveVendor(matched);
      switchVendorPortalMode('dashboard');
    }

    /* --- Store Reviews & Public Storefront View --- */
    function getAllStoreReviewsMap() {
      try {
        return JSON.parse(localStorage.getItem(STORE_REVIEWS_KEY) || '{}');
      } catch (_) {
        return {};
      }
    }

    function saveAllStoreReviewsMap(mapObj) {
      localStorage.setItem(STORE_REVIEWS_KEY, JSON.stringify(mapObj));
    }

    function setStoreStar(starNum) {
      selectedStoreStar = starNum;
      document.querySelectorAll('#storeStarPicker button').forEach(btn => {
        btn.classList.toggle('active', Number(btn.dataset.star) <= starNum);
      });
      const lbl = document.getElementById('storeStarLabel');
      if (lbl) lbl.textContent = `${toPersianDigits(starNum)} از ۵ ستاره`;
    }

    function submitStoreReview(storeKey, storeTitle) {
      const author = (document.getElementById('stRevAuthor')?.value || '').trim() || 'مشتری بوم چاش';
      const satisfaction = document.getElementById('stRevSatisfaction')?.value || 'کاملاً راضی';
      const comment = (document.getElementById('stRevComment')?.value || '').trim();
      if (!comment) {
        return alert('لطفاً نظر خود را درباره عملکرد این فروشگاه بنویسید.');
      }
      const mapObj = getAllStoreReviewsMap();
      const list = Array.isArray(mapObj[storeKey]) ? mapObj[storeKey] : [];
      list.unshift({
        id: 'strev_' + Date.now(),
        author,
        satisfaction,
        rating: selectedStoreStar,
        comment,
        created_at: new Date().toISOString()
      });
      mapObj[storeKey] = list;
      saveAllStoreReviewsMap(mapObj);
      openPublicStorefront(storeKey, storeTitle);
    }

    function openPublicStorefront(vendorId, fallbackStoreName = '') {
      const vendors = getRegisteredVendors();
      const vnd = vendors.find(v => v.vendor_id === vendorId || v.store_name === fallbackStoreName);
      if (vnd && (!vnd.admin_approved || vnd.suspended)) {
        return alert('این فروشگاه در حال حاضر توسط مدیر سایت تأیید نشده یا فعالیت آن متوقف شده است.');
      }
      const storeName = vnd ? vnd.store_name : (fallbackStoreName || 'فروشگاه مرکزی بوم چاش');
      const storeKey = vnd ? vnd.vendor_id : (vendorId || 'admin_boomchash');
      selectedStoreStar = 5;

      // Public visibility rules:
      // 1) Store Name
      // 2) List of products belonging to this store
      // 3) Phone number ONLY if vendor approved (show_phone_public === true)
      // 4) ONLY social media channels where the vendor entered a non-empty link
      // 5) Customer reviews & satisfaction section for the store
      const storeProducts = PRODUCTS.filter(p =>
        p.status === 'active' && (p.vendor_id === storeKey || p.vendor_name === storeName)
      );

      let publicPhoneHtml = '';
      if (vnd && vnd.show_phone_public && vnd.phone) {
        publicPhoneHtml = `<div style="font-size:12px; color:#0f172a; margin-top:4px;">📞 شماره تماس فروشگاه: <strong dir="ltr">${vnd.phone}</strong></div>`;
      } else if (!vnd && storeKey === 'admin_boomchash') {
        publicPhoneHtml = `<div style="font-size:12px; color:#0f172a; margin-top:4px;">📞 شماره تماس پشتیبانی: <strong dir="ltr">${SITE_TEXTS.phone}</strong></div>`;
      }

      const soc = (vnd && vnd.socials) ? vnd.socials : {};
      const socialDefs = [
        { key: 'eitaa', label: '🟠 ایتا', cls: 'soc-eitaa' },
        { key: 'rubika', label: '🟣 روبیکا', cls: 'soc-rubika' },
        { key: 'instagram', label: '📸 اینستاگرام', cls: 'soc-ig' },
        { key: 'whatsapp', label: '🟢 واتساپ', cls: 'soc-bale' },
        { key: 'telegram', label: '✈️ تلگرام', cls: 'soc-tg' },
        { key: 'bale', label: '💬 بله', cls: 'soc-bale' }
      ];
      const filledSocials = socialDefs.filter(d => soc[d.key] && soc[d.key].trim().length > 0);
      const socialsHtml = filledSocials.length
        ? `<div class="social-links-grid" style="margin-top:8px;">${filledSocials.map(d => `<a href="${soc[d.key]}" target="_blank" rel="noopener" class="soc-pill ${d.cls}">${d.label}</a>`).join('')}</div>`
        : '';

      const storeReviews = getAllStoreReviewsMap()[storeKey] || [];
      const avgStoreRating = storeReviews.length
        ? (storeReviews.reduce((s, r) => s + Number(r.rating || 5), 0) / storeReviews.length).toFixed(1)
        : '۵.۰';

      const productsGridHtml = storeProducts.length
        ? `<div class="products-grid" style="margin-top:10px;">${storeProducts.map(createProductCardHTML).join('')}</div>`
        : '<p style="font-size:12px; color:var(--text-muted); padding:10px 0;">در حال حاضر کالای فعالی برای این فروشگاه ثبت نشده است.</p>';

      const reviewsHtml = storeReviews.length
        ? storeReviews.map(r => `
          <div class="review-item-card">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; margin-bottom:4px;">
              <div>
                <strong>${r.author}</strong>
                <span class="review-type-pill pill-suggestion">${r.satisfaction}</span>
              </div>
              <small style="color:var(--text-muted); font-size:10px;">${r.created_at ? new Date(r.created_at).toLocaleDateString('fa-IR') : ''}</small>
            </div>
            <div style="color:#1a73e8; font-size:12px; margin-bottom:4px;">${renderStarsInline(r.rating)}</div>
            <p style="font-size:12px; line-height:1.6;">${r.comment}</p>
          </div>
        `).join('')
        : '<p style="font-size:12px; color:var(--text-muted); padding:8px 0;">هنوز دیدگاهی برای این فروشگاه ثبت نشده است. اولین نفری باشید که نظر خود را ثبت می‌کند!</p>';

      document.getElementById('publicStorefrontBody').innerHTML = `
        <div class="modal-top">
          <h3>🏪 صفحه اختصاصی فروشگاه</h3>
          <button class="close-x" onclick="closeModal('publicStorefrontModal')">✕</button>
        </div>

        <div style="background:#f8fafc; border:1px solid var(--border-light); border-radius:12px; padding:14px; margin-bottom:14px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
            <h4 style="font-size:17px; font-weight:800; color:#0f172a; margin:0;">${storeName}</h4>
            <span style="background:#e8f0fe; color:#1967d2; font-size:12px; font-weight:bold; padding:3px 10px; border-radius:999px;">رضایت مشتریان: ${toPersianDigits(avgStoreRating)} ★ (${toPersianDigits(storeReviews.length)} رأی)</span>
          </div>
          ${publicPhoneHtml}
          ${socialsHtml}
        </div>

        <div style="margin-bottom:16px;">
          <strong style="font-size:13px;">📦 محصولات و خدمات این فروشگاه (${toPersianDigits(storeProducts.length)} مورد):</strong>
          ${productsGridHtml}
        </div>

        <div class="review-box-wrap">
          <h4 style="font-size:13px; margin-bottom:8px;">⭐ ثبت نظر و میزان رضایتمندی از فروشگاه «${storeName}»</h4>
          <div style="background:#f8fafc; border:1px solid var(--border-light); border-radius:8px; padding:12px; margin-bottom:12px;">
            <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:6px; margin-bottom:6px;">
              <span style="font-size:12px; font-weight:bold;">امتیاز به فروشگاه:</span>
              <div>
                <div class="star-picker" id="storeStarPicker">
                  <button type="button" data-star="1" class="active" onclick="setStoreStar(1)">★</button>
                  <button type="button" data-star="2" class="active" onclick="setStoreStar(2)">★</button>
                  <button type="button" data-star="3" class="active" onclick="setStoreStar(3)">★</button>
                  <button type="button" data-star="4" class="active" onclick="setStoreStar(4)">★</button>
                  <button type="button" data-star="5" class="active" onclick="setStoreStar(5)">★</button>
                </div>
                <span id="storeStarLabel" style="font-size:11px; color:#1967d2; font-weight:bold; margin-right:6px;">۵ از ۵ ستاره</span>
              </div>
            </div>
            <div class="order-grid-2">
              <input class="field-input" id="stRevAuthor" placeholder="نام شما (اختیاری)" style="margin-bottom:6px; font-size:12px;" />
              <select class="field-input" id="stRevSatisfaction" style="margin-bottom:6px; font-size:12px;">
                <option value="کاملاً راضی هستم">رضایتمندی: کاملاً راضی هستم 👍</option>
                <option value="متوسط">رضایتمندی: متوسط</option>
                <option value="ناراضی هستم">رضایتمندی: ناراضی هستم 👎</option>
              </select>
            </div>
            <textarea class="field-input" id="stRevComment" rows="2" placeholder="تجربه خرید یا دریافت خدمات از این فروشگاه را بنویسید..." style="margin-bottom:8px; font-size:12px;"></textarea>
            <button type="button" class="add-cart-btn" style="padding:8px; font-size:12px;" data-skey="${storeKey}" data-sname="${encodeURIComponent(storeName || '')}" onclick="submitStoreReview(this.dataset.skey, decodeURIComponent(this.dataset.sname || ''))">ثبت نظر درباره فروشگاه</button>
          </div>

          <strong style="font-size:13px; display:block; margin-bottom:8px;">نظرات ثبت‌شده مشتریان درباره فروشگاه:</strong>
          ${reviewsHtml}
        </div>
      `;

      const modalEl = document.getElementById('publicStorefrontModal');
      if (modalEl) {
        modalEl.classList.add('open');
        modalEl.style.display = 'flex';
      }
    }

    /* --- Admin Panel: Separate Customers & Vendors Records + Separate First/Last Name CSV Exports --- */
    function toggleInlinePanelList(listId, searchId) {
      const box = document.getElementById(listId);
      if (box) {
        box.style.display = 'block';
        box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }
      const sInp = searchId ? document.getElementById(searchId) : null;
      if (sInp) sInp.focus();
    }

    function exportProductsCSV() {
      if (!PRODUCTS.length) return alert('کالایی برای دانلود وجود ندارد.');
      const header = ['شناسه', 'عنوان کالا', 'فروشنده', 'دسته', 'قیمت وارده (تومان)', 'قیمت نمایشی (تومان)', 'موجودی', 'فروش'];
      const rows = PRODUCTS.map(p => {
        const pr = getProductDisplayPricing(p);
        return [
          p.product_id || '',
          p.product_name || '',
          p.vendor_name || '',
          p.category_id || '',
          pr.basePrice,
          pr.finalDisplayPrice,
          p.stock ?? 0,
          p.sold ?? 0
        ];
      });
      downloadCSVFile('boomchash_products.csv', [header, ...rows]);
    }

    function renderAdminCustomers() {
      const allUsers = getRegisteredUsers();
      const cntEl = document.getElementById('adminCustomersCount');
      if (cntEl) cntEl.textContent = allUsers.length;
      const q = (document.getElementById('admCustSearch')?.value || '').trim().toLowerCase();
      const users = q ? allUsers.filter(u =>
        String(u.first_name || '').toLowerCase().includes(q) ||
        String(u.last_name || '').toLowerCase().includes(q) ||
        String(u.national_id || '').toLowerCase().includes(q) ||
        String(u.phone || '').toLowerCase().includes(q) ||
        String(u.username || '').toLowerCase().includes(q)
      ) : allUsers;

      const box = document.getElementById('adminCustomersList');
      if (!box) return;
      box.style.display = 'block';
      if (!users.length) {
        box.innerHTML = `<p style="color:var(--text-muted); padding:12px 0;">${q ? 'مشتری با این مشخصات یافت نشد.' : 'هنوز مشتری ثبت‌نام نکرده است.'}</p>`;
        return;
      }
      box.innerHTML = users.map((u, idx) => `
        <div style="background:var(--bg-surface); border:1px solid var(--border-light); border-radius:8px; padding:10px; margin-bottom:8px;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
            <strong>${idx + 1}. نام: ${u.first_name || '-'} | نام خانوادگی: ${u.last_name || '-'}</strong>
            <span style="font-size:11px; color:var(--accent-green); font-weight:bold;">کاربری: ${u.username || '-'}</span>
          </div>
          <div style="margin-top:4px; color:var(--text-secondary);">کد ملی: <strong>${u.national_id || '-'}</strong> | موبایل: <strong dir="ltr">${u.phone || '-'}</strong> ${u.email ? `| ایمیل: ${u.email}` : ''}</div>
          <div style="margin-top:4px; font-size:11px;">نشانی: ${u.address || formatAddressString(u)}</div>
        </div>
      `).join('');
    }

    function renderAdminVendors() {
      const allVendors = getRegisteredVendors();
      const cntEl = document.getElementById('adminVendorsCount');
      if (cntEl) cntEl.textContent = allVendors.length;
      const q = (document.getElementById('admVndSearch')?.value || '').trim().toLowerCase();
      const vendors = q ? allVendors.filter(v =>
        String(v.store_name || '').toLowerCase().includes(q) ||
        String(v.first_name || '').toLowerCase().includes(q) ||
        String(v.last_name || '').toLowerCase().includes(q) ||
        String(v.national_id || '').toLowerCase().includes(q) ||
        String(v.city || '').toLowerCase().includes(q) ||
        String(v.phone || '').toLowerCase().includes(q)
      ) : allVendors;

      const box = document.getElementById('adminVendorsList');
      if (!box) return;
      box.style.display = 'block';
      if (!vendors.length) {
        box.innerHTML = `<p style="color:var(--text-muted); padding:12px 0;">${q ? 'فروشنده‌ای با این مشخصات یافت نشد.' : 'هنوز فروشنده یا ارائه‌دهنده خدماتی ثبت‌نام نکرده است.'}</p>`;
        return;
      }
      box.innerHTML = vendors.map((v, idx) => {
        const s = v.socials || {};
        const socLinksList = [
          s.eitaa ? `ایتا: ${s.eitaa}` : '',
          s.rubika ? `روبیکا: ${s.rubika}` : '',
          s.instagram ? `اینستاگرام: ${s.instagram}` : '',
          s.whatsapp ? `واتساپ: ${s.whatsapp}` : '',
          s.telegram ? `تلگرام: ${s.telegram}` : '',
          s.bale ? `بله: ${s.bale}` : ''
        ].filter(Boolean);

        const isApproved = Boolean(v.admin_approved);
        const isSuspended = Boolean(v.suspended);
        const statusBadge = isSuspended
          ? `<span style="background:#fee2e2; color:#b91c1c; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:bold;">⛔ جلوگیری از فعالیت شده</span>`
          : (isApproved
              ? `<span style="background:#dcfce7; color:#166534; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:bold;">✅ تأیید نهایی‌شده و فعال</span>`
              : `<span style="background:#fef3c7; color:#92400e; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:bold;">⏳ در انتظار تأیید مدیر</span>`);

        return `
          <div style="background:var(--bg-surface); border:1px solid var(--border-light); border-radius:8px; padding:10px; margin-bottom:8px; line-height:1.7;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
              <div>
                <strong style="color:#0f172a; font-size:13px;">${idx + 1}. فروشگاه: ${v.store_name}</strong>
                ${statusBadge}
              </div>
              <span style="font-size:11px; color:#0369a1; font-weight:bold;">تاریخ تأسیس: ${v.established_date || '-'}</span>
            </div>
            <div><strong>نام:</strong> ${v.first_name || '-'} | <strong>نام خانوادگی:</strong> ${v.last_name || '-'} | <strong>کدملی/شناسه ملی:</strong> ${v.national_id || '-'}</div>
            <div><strong>تاریخ تولد:</strong> ${v.birth_date || '-'} | <strong>وضعیت تأهل:</strong> ${v.marital_status || '-'} | <strong>رمز عبور:</strong> ${v.password || '-'}</div>
            <div><strong>شماره تماس:</strong> <span dir="ltr">${v.phone || '-'}</span> (${v.show_phone_public ? 'نمایش عمومی: بله' : 'نمایش عمومی: خیر'})</div>
            <div><strong>موقعیت:</strong> استان ${v.province || '-'}، شهر ${v.city || '-'} — <strong>آدرس محل آگهی:</strong> ${v.approx_address || '-'}</div>
            <div><strong>شبکه‌های اجتماعی:</strong> ${socLinksList.length ? socLinksList.join(' | ') : 'ندارد'}</div>

            <div style="margin-top:8px; padding-top:8px; border-top:1px dashed var(--border-light); display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:8px;">
              <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
                <label style="display:inline-flex; align-items:center; gap:5px; font-size:11px; font-weight:bold; cursor:pointer;">
                  <input type="checkbox" id="vndApproveCheck_${v.vendor_id}" ${isApproved ? 'checked' : ''} />
                  <span>تأیید مدیر</span>
                </label>
                <button type="button" class="add-cart-btn" style="width:auto; padding:5px 10px; font-size:11px; background:#26901b; color:#fff;" onclick="adminFinalizeVendorApproval('${v.vendor_id}')">تأیید نهایی ✓</button>
                <button type="button" class="hero-cta" style="padding:5px 10px; font-size:11px; border:1px solid #fecaca; color:#b91c1c; background:#fff;" onclick="adminToggleVendorSuspension('${v.vendor_id}')">${isSuspended ? 'رفع جلوگیری از فعالیت 🔓' : 'جلوگیری از فعالیت ⛔'}</button>
              </div>
              <div style="display:flex; align-items:center; gap:8px;">
                <button type="button" onclick="adminEditVendor('${v.vendor_id}')" style="color:#0066c0; background:none; border:none; cursor:pointer; font-weight:bold;">ویرایش ✏️</button>
                <button type="button" onclick="adminDeleteVendor('${v.vendor_id}')" style="color:var(--accent-red); background:none; border:none; cursor:pointer; font-weight:bold;">حذف 🗑️</button>
              </div>
            </div>
          </div>
        `;
      }).join('');
    }

    function adminFinalizeVendorApproval(vendorId) {
      const chk = document.getElementById(`vndApproveCheck_${vendorId}`);
      const approvedVal = chk ? Boolean(chk.checked) : true;
      const list = getRegisteredVendors();
      const target = list.find(v => v.vendor_id === vendorId);
      if (!target) return;
      target.admin_approved = approvedVal;
      if (approvedVal) target.suspended = false;
      saveRegisteredVendors(list);
      syncCategoryDropdowns();
      renderCategories();
      renderBestTabs();
      renderAllSections();
      alert(approvedVal ? `فروشگاه «${target.store_name}» تأیید نهایی شد و محصولات آن در سایت فعال گردید.` : `تأیید فروشگاه «${target.store_name}» برداشته شد.`);
    }

    function adminToggleVendorSuspension(vendorId) {
      const list = getRegisteredVendors();
      const target = list.find(v => v.vendor_id === vendorId);
      if (!target) return;
      target.suspended = !Boolean(target.suspended);
      saveRegisteredVendors(list);
      syncCategoryDropdowns();
      renderCategories();
      renderBestTabs();
      renderAllSections();
      alert(target.suspended ? `فعالیت فروشگاه «${target.store_name}» متوقف شد.` : `محدودیت فعالیت فروشگاه «${target.store_name}» برداشته شد.`);
    }

    function adminEditVendor(vendorId) {
      const list = getRegisteredVendors();
      const v = list.find(x => x.vendor_id === vendorId);
      if (!v) return;
      const nextStore = prompt('نام فروشگاه / نام کاربری:', v.store_name);
      if (nextStore === null) return;
      const nextFirst = prompt('نام فروشنده:', v.first_name);
      if (nextFirst === null) return;
      const nextLast = prompt('نام خانوادگی فروشنده:', v.last_name);
      if (nextLast === null) return;
      const nextPhone = prompt('شماره تماس:', v.phone);
      if (nextPhone === null) return;
      const nextAddr = prompt('آدرس محل آگهی:', v.approx_address);
      if (nextAddr === null) return;

      const oldStoreName = v.store_name;
      v.store_name = nextStore.trim() || v.store_name;
      v.first_name = nextFirst.trim() || v.first_name;
      v.last_name = nextLast.trim() || v.last_name;
      v.phone = nextPhone.trim() || v.phone;
      v.approx_address = nextAddr.trim() || v.approx_address;

      if (oldStoreName !== v.store_name) {
        PRODUCTS.forEach(p => {
          if (p.vendor_id === v.vendor_id || p.vendor_name === oldStoreName) {
            p.vendor_name = v.store_name;
          }
        });
        saveProducts();
      }
      saveRegisteredVendors(list);
      renderAllSections();
    }

    function adminDeleteVendor(vendorId) {
      if (!confirm('آیا از حذف این فروشنده از سامانه مطمئن هستید؟')) return;
      const updated = getRegisteredVendors().filter(v => v.vendor_id !== vendorId);
      saveRegisteredVendors(updated);
    }

    function downloadCSVFile(filename, rows) {
      const csvContent = '﻿' + rows.map(r =>
        r.map(cell => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')
      ).join('\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    }

    function exportCustomersCSV() {
      const users = getRegisteredUsers();
      if (!users.length) return alert('اطلاعاتی برای دانلود وجود ندارد.');
      const header = ['نام', 'نام خانوادگی', 'نام کاربری', 'کد ملی', 'شماره موبایل', 'ایمیل', 'استان', 'شهر', 'کد پستی', 'نشانی کامل'];
      const rows = users.map(u => [
        u.first_name || '',
        u.last_name || '',
        u.username || '',
        u.national_id || '',
        u.phone || '',
        u.email || '',
        u.province || '',
        u.city || '',
        u.postal_code || '',
        u.address || formatAddressString(u)
      ]);
      downloadCSVFile('boomchash_customers.csv', [header, ...rows]);
    }

    function exportVendorsCSV() {
      const vendors = getRegisteredVendors();
      if (!vendors.length) return alert('اطلاعاتی برای دانلود وجود ندارد.');
      const header = [
        'نام فروشگاه / نام کاربری',
        'نام',
        'نام خانوادگی',
        'کد ملی / شناسه ملی',
        'تاریخ تولد',
        'وضعیت تأهل',
        'تاریخ تأسیس فروشگاه',
        'شماره تماس',
        'نمایش عمومی شماره تماس',
        'استان',
        'شهر',
        'آدرس محل آگهی',
        'رمز عبور',
        'لینک ایتا',
        'لینک روبیکا',
        'لینک اینستاگرام',
        'لینک واتساپ',
        'لینک تلگرام',
        'لینک بله'
      ];
      const rows = vendors.map(v => {
        const s = v.socials || {};
        return [
          v.store_name || '',
          v.first_name || '',
          v.last_name || '',
          v.national_id || '',
          v.birth_date || '',
          v.marital_status || '',
          v.established_date || '',
          v.phone || '',
          v.show_phone_public ? 'بله' : 'خیر',
          v.province || '',
          v.city || '',
          v.approx_address || '',
          v.password || '',
          s.eitaa || '',
          s.rubika || '',
          s.instagram || '',
          s.whatsapp || '',
          s.telegram || '',
          s.bale || ''
        ];
      });
      downloadCSVFile('boomchash_vendors.csv', [header, ...rows]);
    }


    /* ==========================================================================
       ADMIN-ONLY ORDER REGISTRATION / PROCESSING OPERATORS MANAGEMENT
       ========================================================================== */
    const STAFF_OPERATORS_STORAGE_KEY = 'boomchash_staff_operators_v1';

    function getAdminOrderOperators() {
      try {
        return JSON.parse(localStorage.getItem(STAFF_OPERATORS_STORAGE_KEY) || '[]');
      } catch (_) {
        return [];
      }
    }

    function saveAdminOrderOperators(list) {
      localStorage.setItem(STAFF_OPERATORS_STORAGE_KEY, JSON.stringify(list));
      renderAdminOrderOperators();
    }

    function toggleAdminOperatorForm(show) {
      const box = document.getElementById('adminOperatorFormBox');
      if (!box) return;
      box.style.display = show ? 'block' : 'none';
      if (show) {
        ['admOpFirstName', 'admOpLastName', 'admOpNationalId', 'admOpBirthDate', 'admOpFieldOfStudy', 'admOpAddress', 'admOpUsername', 'admOpPassword'].forEach(id => {
          const el = document.getElementById(id);
          if (el) el.value = '';
        });
        if (document.getElementById('admOpGender')) document.getElementById('admOpGender').value = '';
        if (document.getElementById('admOpMaritalStatus')) document.getElementById('admOpMaritalStatus').value = '';
        if (document.getElementById('admOpEducation')) document.getElementById('admOpEducation').value = '';
      }
    }

    function adminRegisterOrderOperator() {
      const first_name = document.getElementById('admOpFirstName').value.trim();
      const last_name = document.getElementById('admOpLastName').value.trim();
      const national_id = document.getElementById('admOpNationalId').value.trim();
      const gender = document.getElementById('admOpGender').value;
      const marital_status = document.getElementById('admOpMaritalStatus').value;
      const birth_date = document.getElementById('admOpBirthDate').value.trim();
      const education = document.getElementById('admOpEducation').value;
      const field_of_study = document.getElementById('admOpFieldOfStudy').value.trim();
      const address = document.getElementById('admOpAddress').value.trim();
      const username = document.getElementById('admOpUsername').value.trim();
      const password = document.getElementById('admOpPassword').value;

      if (!first_name || !last_name || !national_id || !gender || !marital_status || !birth_date || !education || !field_of_study || !address || !username || !password) {
        return alert('لطفاً تمامی اطلاعات اپراتور را در فرم تکمیل کنید.');
      }
      if (!/^\d{10}$/.test(national_id)) {
        return alert('کد ملی باید دقیقاً ۱۰ رقم عددی باشد.');
      }
      if (password.length < 6) {
        return alert('رمز عبور اپراتور باید حداقل ۶ کاراکتر باشد.');
      }

      const list = getAdminOrderOperators();
      if (list.some(op => String(op.username || '').toLowerCase() === username.toLowerCase())) {
        return alert('این شناسه کاربری قبلاً برای اپراتور دیگری ثبت شده است.');
      }
      if (list.some(op => String(op.national_id || '') === national_id)) {
        return alert('این کد ملی قبلاً ثبت شده است.');
      }

      const newOp = {
        id: 'op_' + Date.now(),
        first_name,
        last_name,
        full_name: `${first_name} ${last_name}`.trim(),
        national_id,
        gender,
        marital_status,
        birth_date,
        education,
        field_of_study,
        address,
        username,
        password,
        created_at: new Date().toISOString()
      };

      list.unshift(newOp);
      saveAdminOrderOperators(list);
      toggleAdminOperatorForm(false);
      alert(`اپراتور «${first_name} ${last_name}» با موفقیت ثبت شد.`);
    }

    function adminDeleteOrderOperator(opId) {
      if (!confirm('آیا از حذف این اپراتور از سامانه مطمئن هستید؟')) return;
      const updated = getAdminOrderOperators().filter(op => op.id !== opId);
      saveAdminOrderOperators(updated);
    }

    function renderAdminOrderOperators() {
      const list = getAdminOrderOperators();
      const cntEl = document.getElementById('adminOperatorsCount');
      if (cntEl) cntEl.textContent = list.length;

      const box = document.getElementById('adminOrderOperatorsList');
      if (!box) return;

      const q = (document.getElementById('admOpSearchInput')?.value || '').trim().toLowerCase();
      const filtered = q
        ? list.filter(op =>
            String(op.first_name || '').toLowerCase().includes(q) ||
            String(op.last_name || '').toLowerCase().includes(q) ||
            String(op.national_id || '').toLowerCase().includes(q)
          )
        : list;

      if (!filtered.length) {
        box.innerHTML = `<p style="color:var(--text-muted); padding:12px 0;">${q ? 'اپراتوری با این نام، نام خانوادگی یا کد ملی یافت نشد.' : 'هنوز اپراتوری توسط مدیر سایت ثبت نشده است.'}</p>`;
        return;
      }

      box.innerHTML = filtered.map((op, idx) => `
        <div style="background:var(--bg-surface); border:1px solid var(--border-light); border-radius:8px; padding:10px; margin-bottom:8px; line-height:1.75;">
          <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
            <strong style="color:#0f172a; font-size:13px;">${idx + 1}. نام: ${op.first_name || '-'} | نام خانوادگی: ${op.last_name || '-'}</strong>
            <span style="font-size:11px; color:#0369a1; font-weight:bold;">کد ملی: ${op.national_id || '-'}</span>
          </div>
          <div><strong>جنسیت:</strong> ${op.gender || '-'} | <strong>وضعیت تأهل:</strong> ${op.marital_status || '-'} | <strong>تاریخ تولد:</strong> ${op.birth_date || '-'}</div>
          <div><strong>میزان تحصیلات:</strong> ${op.education || '-'} | <strong>رشته تحصیلی:</strong> ${op.field_of_study || '-'}</div>
          <div><strong>آدرس دقیق محل سکونت:</strong> ${op.address || '-'}</div>
          <div style="margin-top:4px; color:var(--text-secondary);"><strong>شناسه ورود:</strong> ${op.username || '-'} | <strong>رمز عبور:</strong> ${op.password || '-'}</div>
          <div style="margin-top:6px; text-align:left;">
            <button type="button" onclick="adminDeleteOrderOperator('${op.id}')" style="color:var(--accent-red); background:none; border:none; cursor:pointer; font-weight:bold;">حذف اپراتور 🗑️</button>
          </div>
        </div>
      `).join('');
    }

    /* ==========================================================================
       ADMIN ORDERS TAB (ALL PROCESSED & UNPROCESSED ORDERS, OPERATORS, EDIT & DELETE)
       ========================================================================== */
    const ADMIN_ORDERS_LOCAL_KEY = 'boomchash_orders_v1';
    let adminOrdersCache = [];

    function parseOrderLockMeta(raw) {
      const st = String(raw.status || '');
      let locked = st.toLowerCase() === 'locked' || st.toLowerCase() === 'processed' || Boolean(raw.operator_username);
      let opUser = raw.operator_username || raw.processed_by || '';
      let lockedAt = raw.locked_at || '';

      if (st.startsWith('locked:')) {
        locked = true;
        const parts = st.slice('locked:'.length).split('|');
        if (!opUser) opUser = parts[0] || '';
        if (!lockedAt) lockedAt = parts[1] || raw.updated_at || '';
      }
      return {
        is_locked: locked,
        operator_username: opUser,
        locked_at: lockedAt
      };
    }

    function formatFaDateTime(iso) {
      if (!iso) return '-';
      try {
        const d = new Date(iso);
        return `${d.toLocaleDateString('fa-IR')} — ساعت ${d.toLocaleTimeString('fa-IR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}`;
      } catch (_) {
        return iso;
      }
    }

    async function loadAndRenderAdminOrders() {
      let localList = [];
      try {
        localList = JSON.parse(localStorage.getItem(ADMIN_ORDERS_LOCAL_KEY) || '[]');
      } catch (_) {
        localList = [];
      }

      let dbList = [];
      if (sbClient) {
        try {
          const { data, error } = await sbClient.from('orders').select('*').order('created_at', { ascending: false });
          if (!error && Array.isArray(data)) dbList = data;
        } catch (_) {}
      }

      const mapById = new Map();
      localList.forEach(item => {
        const meta = parseOrderLockMeta(item);
        mapById.set(String(item.id), { ...item, ...meta });
      });
      dbList.forEach(dbo => {
        const meta = parseOrderLockMeta(dbo);
        const key = String(dbo.id);
        const prev = mapById.get(key);
        mapById.set(key, {
          ...dbo,
          ...(prev || {}),
          is_locked: meta.is_locked || (prev ? prev.is_locked : false),
          operator_username: meta.operator_username || (prev ? prev.operator_username : ''),
          locked_at: meta.locked_at || (prev ? prev.locked_at : ''),
          items: (prev && Array.isArray(prev.items) && prev.items.length) ? prev.items : (Array.isArray(dbo.items) ? dbo.items : [])
        });
      });

      adminOrdersCache = Array.from(mapById.values()).sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));
      renderAdminOrdersList();
    }

    function renderAdminOrdersList() {
      const cntEl = document.getElementById('adminOrdersCount');
      if (cntEl) cntEl.textContent = adminOrdersCache.length;

      const box = document.getElementById('adminOrdersList');
      if (!box) return;

      if (!adminOrdersCache.length) {
        box.innerHTML = '<p style="color:var(--text-muted); padding:12px 0;">هنوز سفارشی ثبت نشده است.</p>';
        return;
      }

      box.innerHTML = adminOrdersCache.map((ord, idx) => {
        const itemsText = Array.isArray(ord.items) && ord.items.length
          ? ord.items.map((it, i) => `${i + 1}. ${it.product_name || it.title || 'کالا'} — تعداد: ${it.qty || 1}${it.exact_amount ? ` | مقدار دقیق: ${it.exact_amount}` : ''}`).join('<br/>')
          : '-';

        const statusLabel = ord.is_locked
          ? `<span style="background:#dcfce7; color:#166534; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:bold;">🔒 پردازش‌شده و قفل‌شده</span>`
          : `<span style="background:#fef3c7; color:#92400e; padding:2px 8px; border-radius:999px; font-size:11px; font-weight:bold;">🔓 پردازش‌نشده (باز)</span>`;

        const opInfo = ord.operator_username
          ? `اپراتور: <strong>${ord.operator_username}</strong> | زمان تایید: ${formatFaDateTime(ord.locked_at)}`
          : 'اپراتور: تعیین‌نشده (در انتظار پردازش)';

        return `
          <div style="background:var(--bg-surface); border:1px solid var(--border-light); border-radius:8px; padding:10px; margin-bottom:8px; line-height:1.7;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px;">
              <div>
                <strong style="color:#0f172a; font-size:13px;">${idx + 1}. مشتری: ${ord.customer_name || '-'}</strong>
                ${statusLabel}
              </div>
              <span style="font-weight:800; color:var(--accent-green);">${formatMoney(ord.total_amount || 0)}</span>
            </div>
            <div><strong>تلفن:</strong> <span dir="ltr">${ord.phone || '-'}</span> | <strong>زمان ثبت:</strong> ${formatFaDateTime(ord.created_at)}</div>
            <div><strong>آدرس کامل:</strong> ${ord.address || '-'}</div>
            <div style="background:#fff; border:1px solid var(--border-light); border-radius:6px; padding:6px 8px; margin:6px 0; font-size:11px;">${itemsText}</div>
            <div style="font-size:11px; color:#334155;">${opInfo}</div>
            <div style="margin-top:6px; display:flex; justify-content:flex-end; gap:10px;">
              <button type="button" onclick="adminOpenEditOrder('${ord.id}')" style="color:#0066c0; background:none; border:none; cursor:pointer; font-weight:bold;">ویرایش ✏️</button>
              <button type="button" onclick="adminDeleteOrderRecord('${ord.id}')" style="color:var(--accent-red); background:none; border:none; cursor:pointer; font-weight:bold;">حذف 🗑️</button>
            </div>
          </div>
        `;
      }).join('');
    }

    function adminOpenEditOrder(orderId) {
      const ord = adminOrdersCache.find(o => String(o.id) === String(orderId));
      if (!ord) return;
      const editBox = document.getElementById('adminOrdersEditBox');
      if (!editBox) return;

      editBox.style.display = 'block';
      editBox.innerHTML = `
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
          <strong style="font-size:12px;">✏️ ویرایش رکورد سفارش</strong>
          <button type="button" onclick="document.getElementById('adminOrdersEditBox').style.display='none'" style="background:none; border:none; color:var(--accent-red); font-weight:bold; cursor:pointer;">✕</button>
        </div>
        <div class="order-grid-3">
          <input class="field-input" id="editOrdCustomer" value="${(ord.customer_name || '').replace(/"/g, '&quot;')}" placeholder="نام مشتری" style="margin-bottom:6px; font-size:12px;" />
          <input class="field-input" id="editOrdPhone" value="${(ord.phone || '').replace(/"/g, '&quot;')}" placeholder="تلفن" style="margin-bottom:6px; font-size:12px;" />
          <input class="field-input" id="editOrdTotal" type="number" value="${Number(ord.total_amount) || 0}" placeholder="مبلغ کل (تومان)" style="margin-bottom:6px; font-size:12px;" />
        </div>
        <input class="field-input" id="editOrdAddress" value="${(ord.address || '').replace(/"/g, '&quot;')}" placeholder="آدرس کامل" style="margin-bottom:6px; font-size:12px;" />
        <div class="order-grid-2">
          <select class="field-input" id="editOrdLockedState" style="margin-bottom:6px; font-size:12px;">
            <option value="unlocked" ${!ord.is_locked ? 'selected' : ''}>وضعیت: پردازش‌نشده (باز)</option>
            <option value="locked" ${ord.is_locked ? 'selected' : ''}>وضعیت: پردازش‌شده و قفل‌شده</option>
          </select>
          <input class="field-input" id="editOrdOperator" value="${(ord.operator_username || '').replace(/"/g, '&quot;')}" placeholder="نام کاربری اپراتور" style="margin-bottom:6px; font-size:12px;" />
        </div>
        <button type="button" class="add-cart-btn" style="padding:8px; font-size:12px;" onclick="adminSaveEditedOrder('${ord.id}')">💾 ذخیره تغییرات سفارش</button>
      `;
    }

    async function adminSaveEditedOrder(orderId) {
      const idx = adminOrdersCache.findIndex(o => String(o.id) === String(orderId));
      if (idx < 0) return;

      const customer_name = document.getElementById('editOrdCustomer').value.trim();
      const phone = document.getElementById('editOrdPhone').value.trim();
      const total_amount = Number(document.getElementById('editOrdTotal').value) || 0;
      const address = document.getElementById('editOrdAddress').value.trim();
      const is_locked = document.getElementById('editOrdLockedState').value === 'locked';
      const operator_username = document.getElementById('editOrdOperator').value.trim();
      const locked_at = is_locked ? (adminOrdersCache[idx].locked_at || new Date().toISOString()) : '';

      const updatedOrd = {
        ...adminOrdersCache[idx],
        customer_name,
        phone,
        total_amount,
        address,
        is_locked,
        operator_username: is_locked ? operator_username : '',
        locked_at,
        status: is_locked ? (operator_username ? `locked:${operator_username}|${locked_at}` : 'locked') : 'unlocked'
      };

      adminOrdersCache[idx] = updatedOrd;
      localStorage.setItem(ADMIN_ORDERS_LOCAL_KEY, JSON.stringify(adminOrdersCache));

      if (sbClient) {
        try {
          await sbClient.from('orders').update({
            customer_name,
            phone,
            total_amount,
            address,
            status: updatedOrd.status
          }).eq('id', updatedOrd.id);
        } catch (_) {}
      }

      document.getElementById('adminOrdersEditBox').style.display = 'none';
      renderAdminOrdersList();
      alert('سفارش با موفقیت ویرایش شد.');
    }

    async function adminDeleteOrderRecord(orderId) {
      if (!confirm('آیا از حذف این سفارش مطمئن هستید؟')) return;
      const target = adminOrdersCache.find(o => String(o.id) === String(orderId));
      adminOrdersCache = adminOrdersCache.filter(o => String(o.id) !== String(orderId));
      localStorage.setItem(ADMIN_ORDERS_LOCAL_KEY, JSON.stringify(adminOrdersCache));

      if (sbClient && target && target.id) {
        try {
          await sbClient.from('orders').delete().eq('id', target.id);
        } catch (_) {}
      }
      renderAdminOrdersList();
    }

    function exportAdminOrdersCSV() {
      if (!adminOrdersCache.length) return alert('سفارشی برای دانلود وجود ندارد.');
      const header = ['ردیف', 'نام مشتری', 'تلفن', 'آدرس کامل', 'اقلام', 'مبلغ کل (تومان)', 'وضعیت', 'اپراتور', 'زمان تایید'];
      const rows = adminOrdersCache.map((o, i) => {
        const itemsStr = (o.items || []).map(it => `${it.product_name || ''} (${it.exact_amount || ''}) × ${it.qty || 1}`).join(' | ');
        return [
          i + 1,
          o.customer_name || '',
          o.phone || '',
          o.address || '',
          itemsStr,
          o.total_amount || 0,
          o.is_locked ? 'پردازش‌شده و قفل‌شده' : 'پردازش‌نشده (باز)',
          o.operator_username || '-',
          o.locked_at ? formatFaDateTime(o.locked_at) : '-'
        ];
      });
      downloadCSVFile('boomchash_all_orders.csv', [header, ...rows]);
    }

    /* ==========================================================================
       LIVE PRICE FORMULA PREVIEW (SELLER INPUT × 1.10 = DISPLAY PRICE)
       ========================================================================== */
    function updateSellerDisplayPricePreview() {
      const inp = document.getElementById('lstPrice');
      const hint = document.getElementById('lstDisplayPriceHint');
      if (!inp || !hint) return;
      const baseVal = Number(inp.value) || 0;
      const dispVal = calcDisplayPrice(baseVal);
      hint.textContent = `قیمت قابل نمایش در سایت (با ۱۰٪ افزایش): ${formatMoney(dispVal)}`;
    }

    function updateAdminDisplayPricePreview() {
      const pInp = document.getElementById('admPrice');
      const dInp = document.getElementById('admDiscount');
      const pHint = document.getElementById('admDisplayPriceHint');
      const dHint = document.getElementById('admDisplayDiscountHint');
      if (pInp && pHint) {
        const disp = calcDisplayPrice(Number(pInp.value) || 0);
        pHint.textContent = `قیمت قابل نمایش (× ۱/۱۰): ${formatMoney(disp)}`;
      }
      if (dInp && dHint) {
        const dVal = Number(dInp.value) || 0;
        dHint.textContent = dVal > 0 ? `تخفیف قابل نمایش (× ۱/۱۰): ${formatMoney(calcDisplayPrice(dVal))}` : '';
      }
    }
