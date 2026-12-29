/* Zyrohealthcare — Interactive Pharmacy Storefront & Management */
(function () {
  'use strict';

  const STORAGE_KEY = 'zyrohealthcare_store_v2';
  const clone = (o) => JSON.parse(JSON.stringify(o));

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.store && Array.isArray(parsed.medicines)) {
          parsed.mrRequests = Array.isArray(parsed.mrRequests) ? parsed.mrRequests : [];
          parsed.rxRequests = Array.isArray(parsed.rxRequests) ? parsed.rxRequests : [];
          return parsed;
        }
      }
    } catch (e) {
      console.warn(e);
    }
    const fresh = clone(window.ZYRO_DEFAULT_DATA);
    fresh.mrRequests = [];
    fresh.rxRequests = [];
    return fresh;
  }

  let state = loadState();
  let viewMode = 'table';
  let activeSlot = '';
  let adminTab = 'stock';

  const saveState = () => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) {}
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  const inr = (n) => '₹' + Number(n || 0).toFixed(2);

  function initials(name) {
    return String(name || 'RP')
      .replace(/,.*$/, '')
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0] || '')
      .join('')
      .toUpperCase();
  }

  function showToast(msg) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    $('toastContainer').appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 2800);
  }

  function nowIST() {
    return (
      new Date().toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
      }) + ' IST'
    );
  }

  function avatarHTML(cls) {
    const name = state.store.pharmacist.name;
    return `<img src="assets/pharmacist.jpg" alt="${esc(name)}" class="${cls}" onerror="this.outerHTML='<div class=&quot;${cls} avatar-fallback&quot;>${esc(initials(name))}</div>'" />`;
  }

  // ---------- Render Store Info ----------
  function renderStoreInfo() {
    const s = state.store;
    const p = s.pharmacist;

    document.title = `${s.firmName} — Licensed Pharmacy & Live Medicine Availability`;
    $('hdrFirmName').textContent = s.firmName;
    $('hdrLicenseMini').textContent = `DL: ${s.retailLicense20}`;

    if (s.firmName.toLowerCase() === 'zyrohealthcare') {
      $('heroTitle').innerHTML = `Zyro<span>healthcare</span>`;
    } else {
      $('heroTitle').textContent = s.firmName;
    }

    $('heroDlRetail').textContent = s.retailLicense20;
    $('heroDlWholesale').textContent = s.wholesaleLicense20B;
    $('heroTimings').textContent = s.timings;
    $('heroColdTemp').textContent = `Cold Chain: ${s.coldChainTemp.split(' ')[0]} Active`;

    $('heroPharmAvatarWrap').innerHTML = avatarHTML('pharmacist-avatar');
    $('heroPharmName').textContent = p.name;
    $('heroPharmReg').textContent = p.regNo;

    $('compPharmAvatarWrap').innerHTML = avatarHTML('pharmacist-avatar-lg');
    $('compPharmName').textContent = p.name;
    $('compPharmCouncil').textContent = p.council;
    $('compPharmReg').textContent = p.regNo;

    $('lastSyncLabel').textContent = s.lastStockSync;

    const isHosp = state.mode === 'hospital';
    $('modeHospitalBtn').classList.toggle('active', isHosp);
    $('modeRetailBtn').classList.toggle('active', !isHosp);

    const kv = (rows) =>
      rows
        .map(
          ([k, v]) =>
            `<div class="kv-row"><span class="kv-k">${esc(k)}</span><span class="kv-v">${v.includes('<span') ? v : esc(v)}</span></div>`
        )
        .join('');

    $('licenseDetailsMount').innerHTML = kv([
      ['Registered Name', s.firmName],
      ['License Holder', s.licenseHolder],
      ['Form 20 (Retail)', `<span class="mono">${esc(s.retailLicense20)}</span>`],
      ['Form 21 (Retail)', `<span class="mono">${esc(s.retailLicense21)}</span>`],
      ['Form 20B / 21B', `<span class="mono">${esc(s.wholesaleLicense20B)}</span>`],
      ['GSTIN', `<span class="mono">${esc(s.gstNumber)}</span>`],
      ['Validity', `${s.validFrom} to ${s.validUpto}`],
      ['Premises Area', s.premisesArea],
      ['Address', s.address],
    ]);

    $('pharmacistDetailsMount').innerHTML = kv([
      ['Qualification', p.qualification],
      ['Council Reg. No.', `<span class="mono">${esc(p.regNo)}</span>`],
      ['Duty Hours', p.shift],
      ['Secondary Pharmacist', `${p.secondaryName} (${p.secondaryRegNo})`],
      ['Grievance Officer', s.grievanceOfficer],
    ]);

    $('certAuthority').textContent = s.issuingAuthority;
    $('certBodyMount').innerHTML = kv([
      ['Firm Name', s.firmName],
      ['License Holder', s.licenseHolder],
      ['Form 20', `<span class="mono">${esc(s.retailLicense20)}</span>`],
      ['Form 21', `<span class="mono">${esc(s.retailLicense21)}</span>`],
      ['Wholesale (20B / 21B)', `<span class="mono">${esc(s.wholesaleLicense20B)} / ${esc(s.wholesaleLicense21B)}</span>`],
      ['Pharmacist', `${p.name} (${p.regNo})`],
      ['Valid Upto', s.validUpto],
      ['Address', s.address],
    ]);

    $('chkInspection').textContent = s.inspectionBookStatus;
    $('chkH1').textContent = s.h1RegisterStatus;
    $('chkQuarantine').textContent = s.quarantineStatus;

    $('standeeFirmName').textContent = s.firmName;
    $('standeeDlText').textContent = `DL: ${s.retailLicense20} • ${s.retailLicense21}`;
    $('standeePharmText').textContent = `Pharmacist: ${p.name} (${p.regNo})`;

    $('mrWholesaleDl').textContent = s.wholesaleLicense20B;
    $('mrGst').textContent = s.gstNumber;

    $('ftrFirmName').textContent = s.firmName;
    $('ftrAddress').textContent = s.address;
    $('ftrDl').textContent = s.retailLicense20;
    $('ftrGrievance').textContent = s.grievanceOfficer;
    $('ftrPhone').textContent = s.phone;
    $('ftrEmail').textContent = s.email;

    if (window.PharmaQR) {
      $('heroQrMount').innerHTML = window.PharmaQR.toSVG(s.portalUrl, { size: 62, margin: 1, color: '#0b6e68' });
      $('standeeQrMount').innerHTML = window.PharmaQR.toSVG(s.portalUrl, { size: 138, margin: 2, color: '#0f2422' });
      $('pvpiQrMount').innerHTML = window.PharmaQR.toSVG('tel:18001803024', { size: 112, margin: 2, color: '#0b3c49' });
    }

    if ($('leadsCount')) $('leadsCount').textContent = String(state.mrRequests.length + state.rxRequests.length);
  }

  function renderFiltersAndMR() {
    const cats = Array.from(new Set(state.medicines.map((m) => m.category))).sort();
    const sel = $('filterCategory');
    const prev = sel.value;
    sel.innerHTML = `<option value="">All Categories</option>` + cats.map((c) => `<option value="${esc(c)}">${esc(c)}</option>`).join('');
    sel.value = prev;

    const zones = ['Rack A', 'Rack B', 'Rack C', 'Rack D', 'Rack E', 'Rack F', 'Cold Unit'];
    $('slotBar').innerHTML =
      `<button type="button" class="chip ${activeSlot === '' ? 'active' : ''}" data-slot="">All Slots</button>` +
      zones
        .map(
          (z) => `<button type="button" class="chip ${activeSlot === z ? 'active' : ''}" data-slot="${esc(z)}">${esc(z)}</button>`
        )
        .join('');

    $('slotBar').querySelectorAll('[data-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeSlot = btn.getAttribute('data-slot');
        renderFiltersAndMR();
        renderInventory();
      });
    });

    $('mrSlotsMount').innerHTML = state.mrSlots
      .map(
        (sl) => `
      <div class="mr-slot-row">
        <div>
          <strong>${esc(sl.day)} • ${esc(sl.time)}</strong>
          <span>${esc(sl.purpose)}</span>
        </div>
        <button type="button" class="btn btn-soft btn-sm" data-pick-slot="${esc(sl.day)} • ${esc(sl.time)}">Select</button>
      </div>`
      )
      .join('');

    $('mrSlot').innerHTML = state.mrSlots
      .map((sl) => `<option value="${esc(sl.day)} • ${esc(sl.time)}">${esc(sl.day)} • ${esc(sl.time)}</option>`)
      .join('');

    document.querySelectorAll('[data-pick-slot]').forEach((btn) => {
      btn.addEventListener('click', () => {
        $('mrSlot').value = btn.getAttribute('data-pick-slot');
        $('mrName').focus();
      });
    });
  }

  function scheduleBadge(sch) {
    if (sch === 'OTC') return `<span class="badge badge-otc">OTC</span>`;
    if (sch === 'H1') return `<span class="badge badge-h1">Sch. H1</span>`;
    return `<span class="badge badge-h">Rx</span>`;
  }

  function statusPill(st, qty) {
    if (st === 'In Stock') return `<span class="status-pill status-in">In Stock (${qty})</span>`;
    if (st === 'Low Stock') return `<span class="status-pill status-low">Low (${qty})</span>`;
    return `<span class="status-pill status-out">Out of Stock</span>`;
  }

  function getFiltered() {
    const q = $('stockSearch').value.trim().toLowerCase();
    const cat = $('filterCategory').value;
    const sch = $('filterSchedule').value;
    const st = $('filterStatus').value;

    return state.medicines.filter((m) => {
      if (cat && m.category !== cat) return false;
      if (sch && m.schedule !== sch) return false;
      if (st && m.status !== st) return false;
      if (activeSlot && !m.slot.startsWith(activeSlot)) return false;
      if (q) {
        const hay = `${m.brand} ${m.generic} ${m.manufacturer} ${m.slot} ${m.batch}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderInventory() {
    const list = getFiltered();
    const isHosp = state.mode === 'hospital';
    $('resultsMeta').textContent = `Showing ${list.length} of ${state.medicines.length} medicines`;

    const mount = $('inventoryMount');
    if (!list.length) {
      mount.innerHTML = `<div style="padding:40px 18px; text-align:center; color:var(--ink-muted);">No matching medicines found. Try another search or clear filters.</div>`;
      return;
    }

    if (viewMode === 'table') {
      mount.innerHTML = `<div class="table-wrap">
        <table class="stock-table">
          <thead>
            <tr>
              <th>Medicine</th>
              <th>Slot</th>
              <th>Availability</th>
              <th>Expiry</th>
              ${isHosp ? '<th>PTR</th><th>PTC</th>' : '<th>Price</th>'}
              <th>MRP</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            ${list
              .map(
                (m) => `<tr>
                <td>
                  <div class="med-name">${esc(m.brand)}</div>
                  <div class="med-salt">${esc(m.generic)} • ${esc(m.form)}</div>
                  <div class="med-meta">
                    ${scheduleBadge(m.schedule)}
                    ${m.coldChain ? '<span class="badge badge-cold">2–8°C</span>' : ''}
                    <span style="font-size:11px; color:var(--ink-subtle);">${esc(m.manufacturer)}</span>
                  </div>
                </td>
                <td><span class="slot-tag">${esc(m.slot)}</span></td>
                <td>${statusPill(m.status, m.qty)}</td>
                <td class="mono" style="font-size:12px; color:var(--ink-muted);">${esc(m.expiry)}</td>
                ${isHosp ? `<td class="price-ptr">${inr(m.ptr)}</td><td class="price-ptc">${inr(m.ptc)}</td>` : `<td class="price-ptc">${inr(m.ptc)}</td>`}
                <td class="price-mrp">${inr(m.mrp)}</td>
                <td style="text-align:right;">
                  <button type="button" class="btn btn-soft btn-sm" data-enq="${esc(m.brand)} (${esc(m.slot)})">
                    ${m.status === 'Out of Stock' ? 'Notify' : 'Enquire'}
                  </button>
                </td>
              </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`;
    } else {
      mount.innerHTML = `<div class="card-grid">
        ${list
          .map(
            (m) => `<div class="med-card">
            <div class="med-card-top">
              <div>
                <div class="med-name">${esc(m.brand)}</div>
                <div class="med-salt">${esc(m.generic)}</div>
              </div>
              <span class="slot-tag">${esc(m.slot)}</span>
            </div>
            <div class="med-meta">
              ${scheduleBadge(m.schedule)}
              ${m.coldChain ? '<span class="badge badge-cold">2–8°C</span>' : ''}
            </div>
            <div class="med-card-prices">
              ${isHosp ? `<div><small>PTR</small><span class="price-ptr">${inr(m.ptr)}</span></div>` : ''}
              <div><small>PTC</small><span class="price-ptc">${inr(m.ptc)}</span></div>
              <div><small>MRP</small><span class="price-mrp">${inr(m.mrp)}</span></div>
            </div>
            <div class="med-card-foot">
              ${statusPill(m.status, m.qty)}
              <button type="button" class="btn btn-soft btn-sm" data-enq="${esc(m.brand)} (${esc(m.slot)})">Enquire</button>
            </div>
          </div>`
          )
          .join('')}
      </div>`;
    }

    mount.querySelectorAll('[data-enq]').forEach((b) => {
      b.addEventListener('click', () => {
        $('rxMedicine').value = b.getAttribute('data-enq');
        openModal('rxModal');
      });
    });
  }

  // ---------- CSV Export / Import ----------
  function exportCSV() {
    const hdr = ['ID', 'Brand', 'Generic', 'Manufacturer', 'Category', 'Form', 'Schedule', 'Slot', 'Qty', 'Status', 'Batch', 'Expiry', 'PTR', 'PTC', 'MRP', 'ColdChain'];
    const e = (v) => `"${String(v == null ? '' : v).replace(/"/g, '""')}"`;
    const rows = state.medicines.map((m) =>
      [m.id, m.brand, m.generic, m.manufacturer, m.category, m.form, m.schedule, m.slot, m.qty, m.status, m.batch, m.expiry, m.ptr, m.ptc, m.mrp, m.coldChain].map(e).join(',')
    );
    const blob = new Blob([[hdr.join(','), ...rows].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `zyrohealthcare-stock-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('Stock CSV exported.');
  }

  function importCSV(file) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const lines = String(ev.target.result || '').split(/\r?\n/).filter((l) => l.trim());
      if (lines.length < 2) return showToast('CSV file is empty.');
      const parseLine = (line) => {
        const out = [];
        let cur = '';
        let q = false;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (q) {
            if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
            else if (ch === '"') q = false;
            else cur += ch;
          } else {
            if (ch === '"') q = true;
            else if (ch === ',') { out.push(cur); cur = ''; }
            else cur += ch;
          }
        }
        out.push(cur);
        return out;
      };
      const items = [];
      for (let i = 1; i < lines.length; i++) {
        const c = parseLine(lines[i]);
        if (!c[1]) continue;
        const qty = Number(c[8]) || 0;
        items.push({
          id: c[0] || `MED-${Date.now()}-${i}`,
          brand: c[1],
          generic: c[2] || '',
          manufacturer: c[3] || '',
          category: c[4] || 'General',
          form: c[5] || 'Pack',
          schedule: ['OTC', 'H', 'H1'].includes(c[6]) ? c[6] : 'H',
          slot: c[7] || 'Rack A-01',
          qty,
          status: c[9] || (qty === 0 ? 'Out of Stock' : qty <= 12 ? 'Low Stock' : 'In Stock'),
          batch: c[10] || '',
          expiry: c[11] || '2028-12',
          ptr: Number(c[12]) || 0,
          ptc: Number(c[13]) || 0,
          mrp: Number(c[14]) || 0,
          coldChain: String(c[15]).toLowerCase() === 'true',
        });
      }
      if (items.length) {
        state.medicines = items;
        state.store.lastStockSync = nowIST();
        saveState();
        renderStoreInfo();
        renderFiltersAndMR();
        renderInventory();
        renderAdmin();
        showToast(`Imported ${items.length} medicines.`);
      }
    };
    reader.readAsText(file);
  }

  // ---------- Modals & Drawer ----------
  const openModal = (id) => { $(id).classList.add('open'); document.body.style.overflow = 'hidden'; };
  const closeModal = (id) => { $(id).classList.remove('open'); document.body.style.overflow = ''; };
  const openAdmin = (tab) => { if (!$('adminDrawer')) return; if (tab) adminTab = tab; $('adminDrawer').classList.add('open'); document.body.style.overflow = 'hidden'; renderAdmin(); };
  const closeAdmin = () => { if (!$('adminDrawer')) return; $('adminDrawer').classList.remove('open'); document.body.style.overflow = ''; };

  function renderAdmin() {
    if (!$('adminDrawerBody')) return;
    document.querySelectorAll('.drawer-tab').forEach((t) => t.classList.toggle('active', t.getAttribute('data-tab') === adminTab));
    const body = $('adminDrawerBody');

    if (adminTab === 'stock') {
      body.innerHTML = `
        <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:14px;">
          <button type="button" class="btn btn-secondary btn-sm" id="admExport">Export CSV</button>
          <label class="btn btn-soft btn-sm" style="cursor:pointer;">Import CSV<input type="file" id="admImport" accept=".csv" hidden /></label>
          <button type="button" class="btn btn-danger-soft btn-sm" id="admReset" style="margin-left:auto;">Reset Defaults</button>
        </div>
        ${state.medicines
          .map(
            (m, i) => `<div class="admin-row">
            <div><strong style="font-size:13px; display:block;">${esc(m.brand)}</strong><span style="font-size:11px; color:var(--ink-muted);">PTR ₹${m.ptr} • PTC ₹${m.ptc}</span></div>
            <input type="text" value="${esc(m.slot)}" data-s="${i}" style="padding:6px 8px; border:1px solid var(--border-strong); border-radius:7px; font-family:var(--font-mono); font-size:12px;" />
            <input type="number" min="0" value="${m.qty}" data-q="${i}" style="padding:6px 8px; border:1px solid var(--border-strong); border-radius:7px; font-size:12.5px;" />
            <button type="button" class="btn btn-primary btn-sm" data-save="${i}">Save</button>
          </div>`
          )
          .join('')}`;

      $('admExport').addEventListener('click', exportCSV);
      $('admImport').addEventListener('change', (e) => e.target.files[0] && importCSV(e.target.files[0]));
      $('admReset').addEventListener('click', () => {
        localStorage.removeItem(STORAGE_KEY);
        state = loadState();
        renderStoreInfo();
        renderFiltersAndMR();
        renderInventory();
        renderAdmin();
        showToast('Store data reset.');
      });
      body.querySelectorAll('[data-save]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const i = Number(btn.getAttribute('data-save'));
          const qty = Math.max(0, Number(body.querySelector(`[data-q="${i}"]`).value) || 0);
          state.medicines[i].slot = body.querySelector(`[data-s="${i}"]`).value.trim() || state.medicines[i].slot;
          state.medicines[i].qty = qty;
          state.medicines[i].status = qty === 0 ? 'Out of Stock' : qty <= 12 ? 'Low Stock' : 'In Stock';
          state.store.lastStockSync = nowIST();
          saveState();
          renderStoreInfo();
          renderInventory();
          showToast(`Saved ${state.medicines[i].brand}.`);
        });
      });
    } else if (adminTab === 'add') {
      body.innerHTML = `<form id="addForm" class="form-grid">
        <div class="form-field"><label>Brand Name *</label><input id="nmBrand" required /></div>
        <div class="form-field"><label>Generic Salt *</label><input id="nmGeneric" required /></div>
        <div class="form-field"><label>Manufacturer</label><input id="nmMfr" value="Indian Pharma" /></div>
        <div class="form-field"><label>Category</label><input id="nmCat" value="General" /></div>
        <div class="form-field"><label>Pack Form</label><input id="nmForm" value="10 Tablets" /></div>
        <div class="form-field"><label>Schedule</label><select id="nmSch"><option value="OTC">OTC</option><option value="H">H (Rx)</option><option value="H1">H1</option></select></div>
        <div class="form-field"><label>Slot / Rack *</label><input id="nmSlot" required placeholder="Rack A-05" /></div>
        <div class="form-field"><label>Quantity *</label><input id="nmQty" type="number" min="0" value="40" required /></div>
        <div class="form-field"><label>Expiry (YYYY-MM)</label><input id="nmExp" value="2028-12" /></div>
        <div class="form-field"><label>PTR (₹)</label><input id="nmPtr" type="number" step="0.01" value="20" /></div>
        <div class="form-field"><label>PTC (₹)</label><input id="nmPtc" type="number" step="0.01" value="28" /></div>
        <div class="form-field"><label>MRP (₹)</label><input id="nmMrp" type="number" step="0.01" value="30" /></div>
        <div class="form-field full"><label style="display:flex; gap:6px; align-items:center;"><input type="checkbox" id="nmCold" /> Cold Chain (2°C–8°C)</label></div>
        <div class="form-field full"><button type="submit" class="btn btn-primary btn-lg" style="width:100%;">Add Medicine</button></div>
      </form>`;

      $('addForm').addEventListener('submit', (e) => {
        e.preventDefault();
        const qty = Number($('nmQty').value) || 0;
        state.medicines.unshift({
          id: `MED-${Date.now()}`,
          brand: $('nmBrand').value.trim(),
          generic: $('nmGeneric').value.trim(),
          manufacturer: $('nmMfr').value.trim(),
          category: $('nmCat').value.trim(),
          form: $('nmForm').value.trim(),
          schedule: $('nmSch').value,
          slot: $('nmSlot').value.trim(),
          qty,
          status: qty === 0 ? 'Out of Stock' : qty <= 12 ? 'Low Stock' : 'In Stock',
          batch: 'NEW01',
          expiry: $('nmExp').value.trim(),
          ptr: Number($('nmPtr').value) || 0,
          ptc: Number($('nmPtc').value) || 0,
          mrp: Number($('nmMrp').value) || 0,
          coldChain: $('nmCold').checked,
        });
        state.store.lastStockSync = nowIST();
        saveState();
        renderStoreInfo();
        renderFiltersAndMR();
        renderInventory();
        adminTab = 'stock';
        renderAdmin();
        showToast('Medicine added to live list.');
      });
    } else if (adminTab === 'store') {
      const s = state.store;
      body.innerHTML = `<form id="storeForm" class="form-grid">
        <div class="form-field full"><label>Store / License Name</label><input id="stFirm" value="${esc(s.firmName)}" /></div>
        <div class="form-field"><label>Form 20 (Retail)</label><input id="st20" value="${esc(s.retailLicense20)}" /></div>
        <div class="form-field"><label>Form 21 (Retail)</label><input id="st21" value="${esc(s.retailLicense21)}" /></div>
        <div class="form-field"><label>Form 20B (Wholesale)</label><input id="st20b" value="${esc(s.wholesaleLicense20B)}" /></div>
        <div class="form-field"><label>GSTIN</label><input id="stGst" value="${esc(s.gstNumber)}" /></div>
        <div class="form-field"><label>Pharmacist Name</label><input id="stPName" value="${esc(s.pharmacist.name)}" /></div>
        <div class="form-field"><label>Council Reg. No.</label><input id="stPReg" value="${esc(s.pharmacist.regNo)}" /></div>
        <div class="form-field full"><label>Website URL (QR Target)</label><input id="stUrl" value="${esc(s.portalUrl)}" /></div>
        <div class="form-field full"><label>Address</label><textarea id="stAddr" rows="2">${esc(s.address)}</textarea></div>
        <div class="form-field full"><button type="submit" class="btn btn-primary btn-lg" style="width:100%;">Save Store Details</button></div>
      </form>`;

      $('storeForm').addEventListener('submit', (e) => {
        e.preventDefault();
        state.store.firmName = $('stFirm').value.trim() || state.store.firmName;
        state.store.retailLicense20 = $('st20').value.trim();
        state.store.retailLicense21 = $('st21').value.trim();
        state.store.wholesaleLicense20B = $('st20b').value.trim();
        state.store.gstNumber = $('stGst').value.trim();
        state.store.pharmacist.name = $('stPName').value.trim();
        state.store.pharmacist.regNo = $('stPReg').value.trim();
        state.store.portalUrl = $('stUrl').value.trim() || 'https://zyrohealthcare.in';
        state.store.address = $('stAddr').value.trim();
        saveState();
        renderStoreInfo();
        showToast('Store & license details updated.');
      });
    } else {
      const mrHtml = state.mrRequests.length
        ? state.mrRequests.map((r) => `<div class="kv-row" style="flex-direction:column; margin-bottom:8px;"><strong>${esc(r.name)} — ${esc(r.company)}</strong><span>${esc(r.purpose)} • ${esc(r.slot)}</span><span style="color:var(--ink-muted); font-size:12px;">${esc(r.phone)} • ${esc(r.createdAt)}</span></div>`).join('')
        : `<p style="font-size:13px; color:var(--ink-muted);">No MR requests yet.</p>`;
      const rxHtml = state.rxRequests.length
        ? state.rxRequests.map((r) => `<div class="kv-row" style="flex-direction:column; margin-bottom:8px;"><strong>${esc(r.medicine)}</strong><span>${esc(r.patient)} • ${esc(r.phone)}</span><span style="color:var(--ink-muted); font-size:12px;">${esc(r.doctor || 'Verify at counter')} • ${esc(r.createdAt)}</span></div>`).join('')
        : `<p style="font-size:13px; color:var(--ink-muted);">No enquiries yet.</p>`;
      body.innerHTML = `<h4 style="margin:0 0 10px;">MR Requests (${state.mrRequests.length})</h4>${mrHtml}<h4 style="margin:18px 0 10px;">Prescription Enquiries (${state.rxRequests.length})</h4>${rxHtml}`;
    }
  }

  function printEl(el) {
    document.querySelectorAll('.print-target').forEach((n) => n.classList.remove('print-target'));
    el.classList.add('print-target');
    window.print();
    setTimeout(() => el.classList.remove('print-target'), 400);
  }

  function wire() {
    window.addEventListener('scroll', () => $('siteHeader').classList.toggle('scrolled', window.scrollY > 10));
    const setMenuOpen = (open) => {
      $('mobileNavDrawer').classList.toggle('open', open);
      $('navPopoverBackdrop').classList.toggle('open', open);
      $('mobileMenuBtn').setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    const toggleMenu = () => setMenuOpen(!$('mobileNavDrawer').classList.contains('open'));
    $('mobileMenuBtn').addEventListener('click', toggleMenu);
    $('navPopoverBackdrop').addEventListener('click', () => setMenuOpen(false));
    document.querySelectorAll('#mobileNavDrawer a').forEach((a) => a.addEventListener('click', () => setMenuOpen(false)));
    $('popoverRxBtn').addEventListener('click', () => { setMenuOpen(false); $('rxMedicine').value = ''; openModal('rxModal'); });
    if ($('popoverManageBtn')) $('popoverManageBtn').addEventListener('click', () => { setMenuOpen(false); openAdmin('stock'); });

    const setMode = (m) => { state.mode = m; saveState(); renderStoreInfo(); renderInventory(); };
    $('modeHospitalBtn').addEventListener('click', () => setMode('hospital'));
    $('modeRetailBtn').addEventListener('click', () => setMode('retail'));

    ['stockSearch', 'filterCategory', 'filterSchedule', 'filterStatus'].forEach((id) =>
      $(id).addEventListener(id === 'stockSearch' ? 'input' : 'change', renderInventory)
    );

    $('viewTableBtn').addEventListener('click', () => {
      viewMode = 'table';
      $('viewTableBtn').classList.add('active');
      $('viewCardsBtn').classList.remove('active');
      renderInventory();
    });
    $('viewCardsBtn').addEventListener('click', () => {
      viewMode = 'cards';
      $('viewCardsBtn').classList.add('active');
      $('viewTableBtn').classList.remove('active');
      renderInventory();
    });

    if ($('exportCsvBtn')) $('exportCsvBtn').addEventListener('click', exportCSV);
    if ($('openAdminBtn')) $('openAdminBtn').addEventListener('click', () => openAdmin('stock'));
    if ($('closeAdminBtn')) $('closeAdminBtn').addEventListener('click', closeAdmin);
    if ($('adminDrawer')) $('adminDrawer').addEventListener('click', (e) => e.target === $('adminDrawer') && closeAdmin());
    document.querySelectorAll('.drawer-tab').forEach((t) =>
      t.addEventListener('click', () => { adminTab = t.getAttribute('data-tab'); renderAdmin(); })
    );

    $('openRxModalBtn').addEventListener('click', () => { $('rxMedicine').value = ''; openModal('rxModal'); });
    $('viewCertBtn').addEventListener('click', () => openModal('certModal'));
    $('heroViewCertBtn').addEventListener('click', () => openModal('certModal'));
    $('heroQrFloat').addEventListener('click', () => $('qr').scrollIntoView({ behavior: 'smooth' }));

    document.querySelectorAll('[data-close-modal]').forEach((b) =>
      b.addEventListener('click', () => closeModal(b.getAttribute('data-close-modal')))
    );
    document.querySelectorAll('.modal-backdrop').forEach((m) =>
      m.addEventListener('click', (e) => e.target === m && closeModal(m.id))
    );

    if ($('printStandeeBtn')) $('printStandeeBtn').addEventListener('click', () => printEl($('standeePrintCard')));
    $('printCertBtn').addEventListener('click', () => printEl($('certSheetPrint')));

    $('downloadQrSvgBtn').addEventListener('click', () => {
      const svg = window.PharmaQR.toSVG(state.store.portalUrl, { size: 512, margin: 4, color: '#0f2422' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
      a.download = 'zyrohealthcare-qr.svg';
      a.click();
      showToast('QR code SVG downloaded.');
    });

    $('copyPortalUrlBtn').addEventListener('click', () => {
      navigator.clipboard && navigator.clipboard.writeText(state.store.portalUrl).catch(() => {});
      showToast(`Copied ${state.store.portalUrl}`);
    });

    $('mrForm').addEventListener('submit', (e) => {
      e.preventDefault();
      state.mrRequests.unshift({
        id: `MR-${Date.now()}`,
        name: $('mrName').value.trim(),
        company: $('mrCompany').value.trim(),
        phone: $('mrPhone').value.trim(),
        purpose: $('mrPurpose').value,
        slot: $('mrSlot').value,
        notes: $('mrNotes').value.trim(),
        createdAt: nowIST(),
      });
      saveState();
      renderStoreInfo();
      e.target.reset();
      showToast('MR visit request submitted.');
    });

    $('rxForm').addEventListener('submit', (e) => {
      e.preventDefault();
      state.rxRequests.unshift({
        id: `RX-${Date.now()}`,
        medicine: $('rxMedicine').value.trim(),
        patient: $('rxPatient').value.trim(),
        phone: $('rxPhone').value.trim(),
        doctor: $('rxDoctor').value.trim(),
        createdAt: nowIST(),
      });
      saveState();
      renderStoreInfo();
      closeModal('rxModal');
      e.target.reset();
      showToast('Enquiry sent to pharmacist desk.');
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') { setMenuOpen(false); closeAdmin(); closeModal('certModal'); closeModal('rxModal'); }
    });
  }

  renderStoreInfo();
  renderFiltersAndMR();
  renderInventory();
  wire();
})();
