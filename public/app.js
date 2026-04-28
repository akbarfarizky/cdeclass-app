const state = {
  user: null,
  view: 'dashboard',
  rescheduleTimer: null,
  theme: 'dark',
  cache: {
    users: [],
    jadwal: [],
    importedJadwal: [],
    importUnmatchedJadwal: [],
    tugas: [],
    materi: [],
    laporanJadwal: []
  }
};

const qs = (selector) => document.querySelector(selector);
const qsa = (selector) => Array.from(document.querySelectorAll(selector));
const typingStates = new WeakMap();
const THEME_STORAGE_KEY = 'kelas-rps-theme';
const SIDEBAR_STORAGE_KEY = 'kelas-rps-sidebar-collapsed';
const MONTH_OPTIONS = [
  { value: '01', label: 'Januari' },
  { value: '02', label: 'Februari' },
  { value: '03', label: 'Maret' },
  { value: '04', label: 'April' },
  { value: '05', label: 'Mei' },
  { value: '06', label: 'Juni' },
  { value: '07', label: 'Juli' },
  { value: '08', label: 'Agustus' },
  { value: '09', label: 'September' },
  { value: '10', label: 'Oktober' },
  { value: '11', label: 'November' },
  { value: '12', label: 'Desember' }
];

function rupiah(value) {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0
  }).format(value || 0);
}

function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function parseDisplayDate(value = '') {
  const raw = String(value || '').trim();
  if (!raw) return '';

  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return raw;
  }

  const match = raw.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!match) return '';
  const [, day, month, year] = match;
  return `${year}-${month}-${day}`;
}

function formatDisplayDate(value = '') {
  const iso = parseDisplayDate(value);
  if (!iso) return '-';
  const [year, month, day] = iso.split('-');
  return `${day}-${month}-${year}`;
}

function getDeadlineInfo(value = '') {
  const iso = parseDisplayDate(value);
  if (!iso) return 'deadline belum valid';

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const deadline = new Date(`${iso}T00:00:00`);
  const diffDays = Math.round((deadline.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));

  if (diffDays > 0) return `deadline ${diffDays} hari lagi`;
  if (diffDays === 0) return 'deadline hari ini';
  return `lewat deadline ${Math.abs(diffDays)} hari`;
}

function getDayNameFromDate(value = '') {
  const iso = parseDisplayDate(value);
  if (!iso) return '';
  const date = new Date(`${iso}T00:00:00`);
  return new Intl.DateTimeFormat('id-ID', { weekday: 'long' }).format(date);
}

function splitTimeRange(value = '') {
  const [start = '', end = ''] = String(value || '')
    .trim()
    .replace(/\s*-\s*/g, '-')
    .split('-');

  return { start, end };
}

function isTime24(value = '') {
  return /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(String(value || '').trim());
}

function normalizeTimeInput(value = '') {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 4);
  if (digits.length <= 3) return digits;
  return `${digits.slice(0, 2)}:${digits.slice(2)}`;
}

function normalizeTimeInputOnBlur(value = '') {
  const digits = String(value || '').replace(/\D/g, '').slice(0, 4);
  if (digits.length === 3) {
    return `0${digits.slice(0, 1)}:${digits.slice(1)}`;
  }
  return normalizeTimeInput(digits);
}

function buildTimeRange(start = '', end = '') {
  if (!isTime24(start) || !isTime24(end)) return '';
  return `${start}-${end}`;
}

async function api(url, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const response = await fetch(url, {
    credentials: 'same-origin',
    headers,
    ...options
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.message || 'Request gagal.');
  }
  return data;
}

function showAlert(message) {
  const alert = qs('#alert');
  alert.textContent = message;
  alert.classList.remove('hidden');
  setTimeout(() => alert.classList.add('hidden'), 4200);
}

function hasRole(...roles) {
  return state.user && roles.includes(state.user.role);
}

function formatTitle(value = '') {
  return String(value || '')
    .replaceAll('_', ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

function getPrivilegeTone(privilege = '') {
  if (privilege === 'admin') return 'ok';
  if (privilege === 'pengurus') return 'warn';
  return '';
}

function derivePrivilegeFromRole(role = '') {
  if (role === 'ketua') return 'admin';
  if (role === 'pendidikan' || role === 'bendahara') return 'pengurus';
  return 'member';
}

function applyTheme(theme = 'dark') {
  state.theme = theme === 'light' ? 'light' : 'dark';
  document.documentElement.dataset.theme = state.theme;
  localStorage.setItem(THEME_STORAGE_KEY, state.theme);

  qsa('.theme-toggle').forEach((button) => {
    button.textContent = state.theme === 'dark' ? 'Light Mode' : 'Dark Mode';
  });
}

function toggleTheme() {
  applyTheme(state.theme === 'dark' ? 'light' : 'dark');
}

function initTheme() {
  const storedTheme = localStorage.getItem(THEME_STORAGE_KEY) || 'dark';
  applyTheme(storedTheme);
}

function applySidebarState(collapsed) {
  const app = qs('#appView');
  const sidebar = qs('#appSidebar');
  if (!sidebar || !app) return;

  app.classList.toggle('sidebar-collapsed', Boolean(collapsed));
  sidebar.classList.toggle('sidebar-collapsed', Boolean(collapsed));
  localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? '1' : '0');

  const label = collapsed ? 'Tampilkan panel' : 'Sembunyikan panel';
  [qs('#sidebarToggle'), qs('#sidebarLogoToggle')].forEach((toggle) => {
    if (toggle) {
      toggle.setAttribute('aria-label', label);
      toggle.setAttribute('title', label);
    }
  });
}

function toggleSidebar() {
  const sidebar = qs('#appSidebar');
  if (!sidebar) return;
  applySidebarState(!sidebar.classList.contains('sidebar-collapsed'));
}

function initSidebarState() {
  const stored = localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  applySidebarState(stored);
}

function setRoleVisibility() {
  qsa('.admin-jadwal, .admin-tugas').forEach((el) => {
    el.classList.toggle('hidden', !hasRole('ketua', 'pendidikan'));
  });
  qsa('.admin-materi, .admin-broadcast').forEach((el) => {
    el.classList.toggle('hidden', !hasRole('ketua'));
  });
  qsa('.admin-kas').forEach((el) => {
    el.classList.toggle('hidden', !hasRole('ketua', 'bendahara'));
  });
}

function itemOrEmpty(items, emptyText) {
  if (!items || items.length === 0) return `<p class="muted">${emptyText}</p>`;
  return items.join('');
}

function stopTypingAnimation(element) {
  if (!element) return;
  const previousState = typingStates.get(element);
  if (previousState?.timer) {
    clearTimeout(previousState.timer);
  }
  typingStates.delete(element);
}

function animateTypingList(element, items) {
  if (!element) return;
  stopTypingAnimation(element);

  const names = (items || []).filter(Boolean);
  if (!names.length) {
    element.textContent = '-';
    return;
  }

  const stateRef = {
    timer: null,
    nameIndex: 0,
    charIndex: 0,
    deleting: false
  };

  const tick = () => {
    const currentName = names[stateRef.nameIndex] || '';

    if (!stateRef.deleting) {
      stateRef.charIndex += 1;
      element.textContent = currentName.slice(0, stateRef.charIndex);

      if (stateRef.charIndex >= currentName.length) {
        stateRef.deleting = true;
        stateRef.timer = setTimeout(tick, 1200);
        typingStates.set(element, stateRef);
        return;
      }

      stateRef.timer = setTimeout(tick, 45);
      typingStates.set(element, stateRef);
      return;
    }

    stateRef.charIndex -= 1;
    element.textContent = currentName.slice(0, Math.max(0, stateRef.charIndex));

    if (stateRef.charIndex <= 0) {
      stateRef.deleting = false;
      stateRef.nameIndex = (stateRef.nameIndex + 1) % names.length;
      stateRef.timer = setTimeout(tick, 280);
      typingStates.set(element, stateRef);
      return;
    }

    stateRef.timer = setTimeout(tick, 22);
    typingStates.set(element, stateRef);
  };

  tick();
}

function setAnnouncementTicker(message) {
  const track = qs('#dashAnnouncementTrack');
  if (!track) return;

  const text = (message || 'Belum ada pengumuman kelas.').trim();
  const safeText = escapeHtml(text);
  track.innerHTML = Array.from({ length: 3 }, () => `
    <span class="announcement-segment">${safeText}</span>
  `).join('');
}

function stopRescheduleCarousel() {
  if (state.rescheduleTimer) {
    clearInterval(state.rescheduleTimer);
    state.rescheduleTimer = null;
  }
}

function setRescheduleCarousel(items) {
  const panel = qs('#dashReschedulePanel');
  const container = qs('#dashRescheduleCarousel');
  const counter = qs('#dashRescheduleCounter');

  stopRescheduleCarousel();

  if (!panel || !container || !counter) return;

  if (!items || !items.length) {
    panel.classList.add('hidden');
    container.innerHTML = '';
    counter.textContent = '';
    return;
  }

  panel.classList.remove('hidden');
  let index = 0;

  const renderSlide = () => {
    const item = items[index];
    counter.textContent = `${index + 1}/${items.length}`;
    container.innerHTML = `
      <article class="reschedule-slide">
        <div class="reschedule-title-row">
          <strong>${escapeHtml(item.mata_kuliah)}</strong>
          <span class="pill warn">${escapeHtml(item.hari || getDayNameFromDate(item.tanggal))}</span>
        </div>
        <div class="reschedule-path">
          <div class="reschedule-point">
            <span class="reschedule-label">Dari</span>
            <strong>${escapeHtml(formatAgendaDate(item.previous_tanggal || item.tanggal))}</strong>
            <p class="muted">${escapeHtml(item.previous_jam || '-')} | ${escapeHtml(item.previous_tempat || 'Tempat lama tidak tercatat')}</p>
          </div>
          <div class="reschedule-arrow">></div>
          <div class="reschedule-point active">
            <span class="reschedule-label">Menjadi</span>
            <strong>${escapeHtml(formatAgendaDate(item.tanggal))}</strong>
            <p class="muted">${escapeHtml(item.jam || '-')} | ${escapeHtml(item.tempat || 'Tempat menyusul')}</p>
          </div>
        </div>
        <p class="muted">Dosen: ${escapeHtml(item.dosen || 'Belum diisi')} | SKS: ${escapeHtml(item.sks || '-')}</p>
      </article>
    `;
  };

  renderSlide();
  if (items.length > 1) {
    state.rescheduleTimer = setInterval(() => {
      index = (index + 1) % items.length;
      renderSlide();
    }, 3600);
  }
}

function getKasPeriod() {
  const month = qs('#kasMonth').value;
  const year = qs('#kasYear').value;
  return `${year}-${month}`;
}

function formatAgendaDate(dateValue) {
  return formatDisplayDate(dateValue);
}

function getScheduleFilterDay(row) {
  if (!row) return '';
  return row.hari || getDayNameFromDate(row.tanggal) || '';
}

function populateJadwalDayFilter(rows) {
  const select = qs('#jadwalDayFilter');
  const currentValue = select.value;
  const uniqueDays = [...new Set(rows.map((row) => getScheduleFilterDay(row)).filter(Boolean))];

  select.innerHTML = `
    <option value="">Semua Hari</option>
    ${uniqueDays.map((day) => `<option value="${escapeHtml(day)}">${escapeHtml(day)}</option>`).join('')}
  `;

  if (uniqueDays.includes(currentValue)) {
    select.value = currentValue;
  }
}

function renderJadwalAgenda() {
  const quickFilter = qs('#jadwalQuickFilter').value;
  const dayFilter = qs('#jadwalDayFilter').value;
  const today = new Date();
  const todayValue = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  const tomorrowDate = new Date(today);
  tomorrowDate.setDate(today.getDate() + 1);
  const tomorrowValue = `${tomorrowDate.getFullYear()}-${String(tomorrowDate.getMonth() + 1).padStart(2, '0')}-${String(tomorrowDate.getDate()).padStart(2, '0')}`;

  let rows = [...state.cache.jadwal].sort((a, b) => {
    const dateCompare = (a.tanggal || '').localeCompare(b.tanggal || '');
    if (dateCompare !== 0) return dateCompare;
    return (a.jam || '').localeCompare(b.jam || '');
  });

  if (quickFilter === 'hari-ini') {
    rows = rows.filter((row) => row.tanggal === todayValue);
  }

  if (quickFilter === 'besok') {
    rows = rows.filter((row) => row.tanggal === tomorrowValue);
  }

  if (dayFilter) {
    rows = rows.filter((row) => getScheduleFilterDay(row) === dayFilter);
  }

  const groups = rows.reduce((accumulator, row) => {
    const key = `${row.tanggal}__${getScheduleFilterDay(row)}`;
    if (!accumulator[key]) {
      accumulator[key] = {
        tanggal: row.tanggal,
        hari: getScheduleFilterDay(row),
        items: []
      };
    }
    accumulator[key].items.push(row);
    return accumulator;
  }, {});

  const groupCards = Object.values(groups).map((group) => `
    <section class="agenda-group panel">
      <div class="agenda-group-head">
        <div>
          <span class="pill">${escapeHtml(group.hari || '-')}</span>
          <h3>${escapeHtml(formatAgendaDate(group.tanggal))}</h3>
        </div>
        <span class="agenda-count">${group.items.length} jadwal</span>
      </div>
      <div class="agenda-items">
        ${group.items.map((row) => `
          <article class="agenda-item">
            <div class="agenda-time">${escapeHtml(row.jam || '-')}</div>
            <div class="agenda-content">
              <div class="agenda-title-row">
                <strong>${escapeHtml(row.mata_kuliah)}</strong>
                ${row.is_rescheduled ? '<span class="pill warn">Reschedule</span>' : ''}
              </div>
              <div class="agenda-meta">
                <span>${escapeHtml(row.dosen || 'Dosen belum diisi')}</span>
                <span>${escapeHtml(row.sks || '-')} SKS</span>
                <span>${escapeHtml(row.tempat || row.ruangan || 'Tempat menyusul')}</span>
              </div>
              ${row.is_rescheduled ? `
              <p class="muted">Perubahan terakhir: ${escapeHtml(formatDisplayDate(row.previous_tanggal || row.tanggal))} ${escapeHtml(row.previous_jam || '')} -> ${escapeHtml(formatDisplayDate(row.tanggal))} ${escapeHtml(row.jam || '')}</p>
              ` : ''}
              ${hasRole('ketua', 'pendidikan') ? `
              <div class="actions">
                <button onclick="editJadwal(${row.id})">Edit</button>
                <button class="danger" onclick="deleteJadwal(${row.id})">Hapus</button>
              </div>` : ''}
            </div>
          </article>
        `).join('')}
      </div>
    </section>
  `);

  qs('#jadwalList').innerHTML = itemOrEmpty(groupCards, 'Jadwal belum ada untuk filter ini.');
}

function initKasFilters() {
  const monthSelect = qs('#kasMonth');
  const yearSelect = qs('#kasYear');
  const now = new Date();
  const currentMonth = String(now.getMonth() + 1).padStart(2, '0');
  const currentYear = String(now.getFullYear());

  monthSelect.innerHTML = MONTH_OPTIONS.map((option) => `
    <option value="${option.value}">${option.label}</option>
  `).join('');

  const years = [];
  for (let year = now.getFullYear() - 2; year <= now.getFullYear() + 3; year += 1) {
    years.push(String(year));
  }
  yearSelect.innerHTML = years.map((year) => `<option value="${year}">${year}</option>`).join('');

  monthSelect.value = currentMonth;
  yearSelect.value = currentYear;
}

function setView(view) {
  state.view = view;
  qsa('.view').forEach((el) => el.classList.toggle('hidden', el.id !== view));
  qsa('.sidebar nav button').forEach((btn) => btn.classList.toggle('active', btn.dataset.view === view));
  loadView();
}

async function loadMe() {
  const { user } = await api('/auth/me');
  state.user = user;
  qs('#loginView').classList.toggle('hidden', Boolean(user));
  qs('#appView').classList.toggle('hidden', !user);

  if (user) {
    qs('#userBadge').textContent = `${user.nama} - ${String(user.role || '').toUpperCase()} - ${String(user.privilege || '').toUpperCase()}`;
    setRoleVisibility();
    await loadView();
  }
}

async function loadAccounts() {
  const users = await api('/auth/users');
  state.cache.users = users;
  const canManagePrivilege = hasRole('ketua');

  const summary = users.reduce((accumulator, user) => {
    const role = user.role || 'anggota';
    accumulator[role] = (accumulator[role] || 0) + 1;
    return accumulator;
  }, {});

  qs('#accountSummary').innerHTML = ['ketua', 'pendidikan', 'bendahara', 'anggota'].map((role) => `
    <article class="stat">
      <span>${formatTitle(role)}</span>
      <strong>${summary[role] || 0}</strong>
    </article>
  `).join('');

  qs('#accountList').innerHTML = itemOrEmpty(users.map((user) => `
    <article class="card account-card">
      <div class="account-head">
        <div>
          <h3>${escapeHtml(user.nama)}</h3>
          <p class="muted">Username ${escapeHtml(user.username)} | ${escapeHtml(user.phone)}</p>
        </div>
        <span class="pill ${getPrivilegeTone(user.privilege)}">${escapeHtml(formatTitle(user.privilege || derivePrivilegeFromRole(user.role)))}</span>
      </div>
      <div class="account-meta">
        <span>Role aktif: ${escapeHtml(formatTitle(user.role))}</span>
        <span>Privilege UI: ${escapeHtml(formatTitle(user.role))}</span>
        <span>ID: ${escapeHtml(String(user.id))}</span>
      </div>
      ${canManagePrivilege ? `
      <form class="account-privilege-form" data-user-id="${user.id}">
        <label>
          Edit privilege
          <select name="privilege" ${user.role === 'ketua' ? 'disabled' : ''}>
            <option value="anggota" ${user.role === 'anggota' ? 'selected' : ''}>Anggota</option>
            <option value="pendidikan" ${user.role === 'pendidikan' ? 'selected' : ''}>Pendidikan</option>
            <option value="bendahara" ${user.role === 'bendahara' ? 'selected' : ''}>Bendahara</option>
          </select>
        </label>
        <button type="submit" ${user.role === 'ketua' ? 'disabled' : ''}>Simpan</button>
      </form>
      ${user.role === 'ketua' ? '<p class="muted">Akun ketua dikunci agar hak akses utama tidak berubah dari halaman ini.</p>' : ''}
      ` : '<p class="muted">Hanya ketua yang bisa mengubah privilege account.</p>'}
    </article>
  `), 'Belum ada data account.');
}

async function loadDashboard() {
  const data = await api('/dashboard');
  setAnnouncementTicker(data.announcement?.message);
  setRescheduleCarousel(data.rescheduled || []);
  qs('#dashSaldo').textContent = rupiah(data.kas.total_keseluruhan_kas);
  qs('#dashLunas').textContent = data.kas.lunas;
  qs('#dashBelum').textContent = data.kas.belum;
  animateTypingList(qs('#dashLunasNames'), data.kas.nama_lunas || []);
  animateTypingList(qs('#dashBelumNames'), data.kas.nama_belum || []);

  const renderDashboardJadwal = (items, emptyText) => itemOrEmpty(items.map((row) => `
    <div class="row">
      <div>
        <strong>${escapeHtml(row.mata_kuliah)}</strong>
        <p class="muted">${escapeHtml(row.jam)} | ${escapeHtml(row.dosen || '-')} | ${escapeHtml(row.sks || '-')} SKS</p>
      </div>
    </div>
  `), emptyText);

  qs('#dashJadwalHariIni').innerHTML = renderDashboardJadwal(
    data.jadwal_hari_ini,
    'Tidak ada jadwal hari ini.'
  );
  qs('#dashJadwalBesok').innerHTML = renderDashboardJadwal(
    data.jadwal_besok,
    'Tidak ada jadwal besok.'
  );

  qs('#dashTugas').innerHTML = itemOrEmpty(data.tugas_deadline.map((row) => `
    <div class="row">
      <div>
        <strong>${escapeHtml(row.judul)}</strong>
        <p class="muted">Deadline: ${escapeHtml(formatDisplayDate(row.deadline))} | ${escapeHtml(getDeadlineInfo(row.deadline))}</p>
        ${row.link_drive
          ? `<a href="${escapeHtml(row.link_drive)}" target="_blank" rel="noreferrer">Link Drive</a>`
          : '<p class="muted">Link Drive belum diisi.</p>'}
      </div>
    </div>
  `), 'Tidak ada deadline tugas dekat.');
}

async function loadJadwal() {
  const rows = await api('/jadwal');
  state.cache.jadwal = rows;
  populateJadwalDayFilter(rows);
  renderJadwalAgenda();
}

function getLaporanJadwalLabel(row) {
  const hari = row.hari || getDayNameFromDate(row.tanggal) || '-';
  const tanggal = formatDisplayDate(row.tanggal);
  const jam = row.jam || '-';
  return `${hari}, ${tanggal} ${jam} - ${row.mata_kuliah}`;
}

function renderLaporanSelect(rows) {
  const select = qs('#laporanJadwalSelect');
  const currentValue = select.value;
  select.innerHTML = rows.length
    ? rows.map((row) => `<option value="${row.id}">${escapeHtml(getLaporanJadwalLabel(row))}</option>`).join('')
    : '<option value="">Jadwal belum ada</option>';

  if (rows.some((row) => String(row.id) === currentValue)) {
    select.value = currentValue;
  }
}

function getSelectedLaporanJadwal() {
  const selectedId = Number(qs('#laporanJadwalSelect').value);
  return state.cache.laporanJadwal.find((row) => row.id === selectedId);
}

function buildLaporanText(form) {
  const payload = formData(form);
  const jadwal = getSelectedLaporanJadwal();
  if (!jadwal) {
    throw new Error('Pilih jadwal mata kuliah terlebih dahulu.');
  }

  const hari = jadwal.hari || getDayNameFromDate(jadwal.tanggal) || '-';
  const tanggal = formatDisplayDate(jadwal.tanggal);
  const bapak = payload.tujuan_bapak || '@';
  const ibu = payload.tujuan_ibu || '@';
  const mbak = payload.tujuan_mbak || '@';
  const jumlahKehadiran = payload.kehadiran_jumlah || '-';
  const modeKehadiran = payload.kehadiran_mode || '-';

  return [
    'Mohon Izin.',
    `Lapor Bapak ${bapak}, Ibu ${ibu}, dan Mbak ${mbak},`,
    'Berikut kami Laporkan :',
    '',
    `Mata kuliah : ${jadwal.mata_kuliah || '-'}`,
    `Dosen : ${jadwal.dosen || '-'}`,
    `Hari dan Tanggal : ${hari}, ${tanggal}, ${jadwal.jam || '-'}`,
    `Kehadiran : ${jumlahKehadiran} orang (${modeKehadiran})`,
    `Keterangan : ${payload.keterangan || '-'}`,
    '',
    'Laporan Selesai, Terima Kasih'
  ].join('\n');
}

function generateLaporanText() {
  const form = qs('#laporanForm');
  qs('#laporanOutput').value = buildLaporanText(form);
}

async function copyLaporanText() {
  const output = qs('#laporanOutput');
  generateLaporanText();

  output.focus();
  output.select();

  try {
    await navigator.clipboard.writeText(output.value);
  } catch (error) {
    document.execCommand('copy');
  }

  showAlert('Teks laporan disalin.');
}

async function loadLaporan() {
  const rows = await api('/jadwal');
  state.cache.laporanJadwal = rows;
  renderLaporanSelect(rows);
  if (rows.length) {
    generateLaporanText();
  } else {
    qs('#laporanOutput').value = '';
  }
}

function renderImportedJadwal() {
  const preview = qs('#jadwalImportPreview');
  const rows = state.cache.importedJadwal;
  const unmatched = state.cache.importUnmatchedJadwal;
  preview.classList.toggle('hidden', rows.length === 0 && unmatched.length === 0);
  if (!rows.length && !unmatched.length) {
    qs('#jadwalImportRows').innerHTML = '';
    qs('#jadwalImportUnmatched').innerHTML = '';
    qs('#jadwalImportMeta').textContent = '';
    return;
  }

  qs('#jadwalImportRows').innerHTML = rows.map((row, index) => `
    <article class="card import-card">
      <div class="section-head">
        <span class="pill">Baris ${index + 1}</span>
        <button type="button" class="ghost danger" onclick="removeImportedJadwal(${index})">Hapus</button>
      </div>
      <div class="import-grid">
        <label>Hari<input value="${escapeHtml(getDayNameFromDate(row.tanggal) || row.hari || '')}" data-import-day="${index}" disabled></label>
        <label>Tanggal<input value="${escapeHtml(formatDisplayDate(row.tanggal || ''))}" placeholder="dd-mm-yyyy" data-import-index="${index}" data-import-field="tanggal_display"></label>
        <label>Jam Mulai<input class="time24-input" inputmode="numeric" maxlength="5" pattern="(?:[01]\\d|2[0-3]):[0-5]\\d" placeholder="08:00" value="${escapeHtml(splitTimeRange(row.jam).start)}" data-import-index="${index}" data-import-field="jam_start"></label>
        <label>Jam Selesai<input class="time24-input" inputmode="numeric" maxlength="5" pattern="(?:[01]\\d|2[0-3]):[0-5]\\d" placeholder="10:30" value="${escapeHtml(splitTimeRange(row.jam).end)}" data-import-index="${index}" data-import-field="jam_end"></label>
        <label>Mata Kuliah<input value="${escapeHtml(row.mata_kuliah || '')}" data-import-index="${index}" data-import-field="mata_kuliah"></label>
        <label>SKS<input value="${escapeHtml(row.sks || '')}" data-import-index="${index}" data-import-field="sks"></label>
        <label>Dosen<input value="${escapeHtml(row.dosen || '')}" data-import-index="${index}" data-import-field="dosen"></label>
        <label>Tempat<input value="${escapeHtml(row.tempat || '')}" data-import-index="${index}" data-import-field="tempat"></label>
      </div>
      <p class="muted">Sumber: ${escapeHtml(row.raw_line || '-')}</p>
    </article>
  `).join('');
  qs('#jadwalImportUnmatched').innerHTML = unmatched.length
    ? `
    <article class="row">
      <div>
        <strong>Baris yang belum terbaca rapi</strong>
        <p class="muted">${unmatched.map(escapeHtml).join(' | ')}</p>
      </div>
    </article>`
    : '';
}

async function loadTugas() {
  const filter = qs('#tugasFilter').value;
  const rows = await api(`/tugas${filter ? `?status=${filter}` : ''}`);
  state.cache.tugas = rows;
  qs('#tugasList').innerHTML = itemOrEmpty(rows.map((row) => `
    <article class="card">
      <span class="pill ${row.status_user ? 'ok' : 'warn'}">${row.status_user ? 'selesai' : 'belum selesai'}</span>
      <h3>${escapeHtml(row.judul)}</h3>
      <p class="muted">Deadline: ${escapeHtml(formatDisplayDate(row.deadline))} | ${escapeHtml(getDeadlineInfo(row.deadline))} - progres ${row.selesai_count}/${row.total_user}</p>
      ${row.link_drive ? `<a href="${escapeHtml(row.link_drive)}" target="_blank" rel="noreferrer">Google Drive</a>` : ''}
      <label class="row">
        <span>Status saya</span>
        <input type="checkbox" ${row.status_user ? 'checked' : ''} onchange="submitTugas(${row.id}, this.checked)">
      </label>
      ${hasRole('ketua', 'pendidikan') ? `
      <div class="actions">
        <button onclick="editTugas(${row.id})">Edit</button>
        <button class="danger" onclick="deleteTugas(${row.id})">Hapus</button>
      </div>` : ''}
    </article>
  `), 'Tugas belum ada.');
}

async function loadMateri() {
  const rows = await api('/materi');
  state.cache.materi = rows;
  qs('#materiList').innerHTML = itemOrEmpty(rows.map((row) => `
    <article class="card">
      <span class="pill">${escapeHtml(row.semester || '-')}</span>
      <h3>${escapeHtml(row.materi)}</h3>
      <a class="material-link" href="${escapeHtml(row.link_gdrive)}" target="_blank" rel="noreferrer" title="${escapeHtml(row.link_gdrive)}">Buka GDrive</a>
      ${hasRole('ketua') ? `
      <div class="actions">
        <button onclick="editMateri(${row.id})">Edit</button>
        <button class="danger" onclick="deleteMateri(${row.id})">Hapus</button>
      </div>` : ''}
    </article>
  `), 'Materi belum ada.');
}

async function loadKas() {
  const bulan = getKasPeriod();
  const data = await api(`/kas?bulan=${bulan}`);
  qs('#kasSaldo').textContent = rupiah(data.saldo);
  qs('#kasMasuk').textContent = rupiah(data.total_masuk);
  qs('#kasKeluar').textContent = rupiah(data.total_keluar);
  qs('#kasTotalKeseluruhan').textContent = rupiah(data.total_keseluruhan_kas);
  qs('#kasMonth').value = data.bulan.slice(5, 7);
  qs('#kasYear').value = data.bulan.slice(0, 4);
  qs('#kasUsers').innerHTML = itemOrEmpty(data.anggota.map((row) => `
    <div class="row kas-user-row">
      <div class="kas-user-info"><strong>${escapeHtml(row.nama)}</strong><p class="muted">${escapeHtml(row.role)} | Iuran ${rupiah(data.kas_per_orang)}</p></div>
      <div class="actions">
        <span class="pill ${row.status === 'sudah' ? 'ok' : 'warn'}">${row.status}</span>
        ${hasRole('ketua', 'bendahara') ? `<button onclick="toggleKas(${row.user_id}, '${data.bulan}', '${row.status === 'sudah' ? 'belum' : 'sudah'}')">Ubah</button>` : ''}
      </div>
    </div>
  `), 'Data kas belum ada.');
  qs('#kasTransaksi').innerHTML = itemOrEmpty(data.transaksi.map((row) => `
    <div class="row">
      <div><strong>${escapeHtml(row.deskripsi)}</strong><p class="muted">${escapeHtml(row.created_at)}</p></div>
      <span class="pill warn">pengeluaran ${rupiah(row.jumlah)}</span>
    </div>
  `), 'Pengeluaran belum ada.');
}

async function loadView() {
  if (!state.user) return;
  if (state.view === 'dashboard') await loadDashboard();
  if (state.view === 'jadwal') await loadJadwal();
  if (state.view === 'laporan') await loadLaporan();
  if (state.view === 'tugas') await loadTugas();
  if (state.view === 'materi') await loadMateri();
  if (state.view === 'kas') await loadKas();
  if (state.view === 'account') await loadAccounts();
}

function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function buildTugasPayload(form) {
  const payload = formData(form);
  const deadline = parseDisplayDate(payload.deadline);
  if (!deadline) {
    throw new Error('Deadline wajib memakai format dd-mm-yyyy.');
  }

  return {
    ...payload,
    deadline
  };
}

function updateJadwalDayInfo(value = '') {
  const info = qs('#jadwalHariInfo');
  if (!info) return;
  const iso = parseDisplayDate(value);
  const day = getDayNameFromDate(iso);
  info.textContent = day
    ? `Hari otomatis: ${day}`
    : 'Hari otomatis mengikuti tanggal.';
}

function buildJadwalPayload(form) {
  const payload = formData(form);
  const tanggal = parseDisplayDate(payload.tanggal);
  const jam = buildTimeRange(payload.jam_start, payload.jam_end);

  return {
    id: payload.id,
    mata_kuliah: payload.mata_kuliah,
    tanggal,
    jam,
    jam_start: payload.jam_start,
    jam_end: payload.jam_end,
    sks: payload.sks,
    dosen: payload.dosen,
    tempat: payload.tempat
  };
}

window.editJadwal = (id) => {
  const row = state.cache.jadwal.find((item) => item.id === id);
  const form = qs('#jadwalForm');
  const { start, end } = splitTimeRange(row.jam);
  form.elements.id.value = row.id;
  form.mata_kuliah.value = row.mata_kuliah;
  form.tanggal.value = formatDisplayDate(row.tanggal);
  form.jam_start.value = start;
  form.jam_end.value = end;
  form.sks.value = row.sks || '';
  form.dosen.value = row.dosen || '';
  form.tempat.value = row.tempat || row.ruangan || '';
  updateJadwalDayInfo(row.tanggal);
};

window.deleteJadwal = async (id) => {
  if (!confirm('Hapus jadwal ini?')) return;
  await api(`/jadwal/${id}`, { method: 'DELETE' });
  showAlert('Jadwal dihapus.');
  await loadJadwal();
};

window.removeImportedJadwal = (index) => {
  state.cache.importedJadwal.splice(index, 1);
  renderImportedJadwal();
};

window.editTugas = (id) => {
  const row = state.cache.tugas.find((item) => item.id === id);
  const form = qs('#tugasForm');
  form.elements.id.value = row.id;
  form.judul.value = row.judul;
  form.deadline.value = formatDisplayDate(row.deadline);
  form.link_drive.value = row.link_drive || '';
};

window.deleteTugas = async (id) => {
  if (!confirm('Hapus tugas ini?')) return;
  await api(`/tugas/${id}`, { method: 'DELETE' });
  showAlert('Tugas dihapus.');
  await loadTugas();
};

window.submitTugas = async (id, status) => {
  await api(`/tugas/${id}/submit`, {
    method: 'POST',
    body: JSON.stringify({ status })
  });
  await loadTugas();
  if (state.view === 'dashboard') await loadDashboard();
};

window.editMateri = (id) => {
  const row = state.cache.materi.find((item) => item.id === id);
  const form = qs('#materiForm');
  form.elements.id.value = row.id;
  form.semester.value = row.semester || '';
  form.materi.value = row.materi || '';
  form.link_gdrive.value = row.link_gdrive || '';
};

window.deleteMateri = async (id) => {
  if (!confirm('Hapus materi ini?')) return;
  await api(`/materi/${id}`, { method: 'DELETE' });
  showAlert('Materi dihapus.');
  await loadMateri();
};

window.toggleKas = async (userId, bulan, status) => {
  await api('/kas/status', {
    method: 'POST',
    body: JSON.stringify({ user_id: userId, bulan, status })
  });
  await loadKas();
};

function exportKasExcel() {
  const bulan = encodeURIComponent(getKasPeriod());
  window.location.href = `/kas/export?bulan=${bulan}`;
}

function initLaporanForm() {
  const select = qs('#laporanKehadiranJumlah');
  select.innerHTML = Array.from({ length: 13 }, (_, index) => {
    const value = String(index + 1);
    return `<option value="${value}">${value} orang</option>`;
  }).join('');
  select.value = '13';
}

function bindForms() {
  initTheme();
  initSidebarState();
  initKasFilters();
  initLaporanForm();

  qsa('.theme-toggle').forEach((button) => button.addEventListener('click', toggleTheme));
  qs('#sidebarToggle').addEventListener('click', toggleSidebar);
  qs('#sidebarLogoToggle').addEventListener('click', toggleSidebar);
  document.addEventListener('submit', async (event) => {
    const form = event.target;
    if (!form.matches('.account-privilege-form')) return;

    event.preventDefault();
    try {
      const userId = form.dataset.userId;
      const submitButton = form.querySelector('button[type="submit"]');
      submitButton.disabled = true;
      await api(`/auth/users/${userId}/privilege`, {
        method: 'PUT',
        body: JSON.stringify(formData(form))
      });
      showAlert('Privilege account berhasil diperbarui.');
      await loadAccounts();
      await loadMe();
    } catch (error) {
      showAlert(error.message || 'Gagal memperbarui privilege account.');
    } finally {
      const submitButton = form.querySelector('button[type="submit"]');
      if (submitButton) submitButton.disabled = false;
    }
  });

  qs('#loginForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      await api('/auth/login', { method: 'POST', body: JSON.stringify(formData(event.target)) });
      await loadMe();
    } catch (error) {
      alert(error.message);
    }
  });

  qs('#logoutBtn').addEventListener('click', async () => {
    await api('/auth/logout', { method: 'POST' });
    state.user = null;
    await loadMe();
  });

  qsa('[data-view]').forEach((button) => button.addEventListener('click', () => setView(button.dataset.view)));
  qsa('[data-refresh]').forEach((button) => button.addEventListener('click', () => loadView()));

  qs('#jadwalForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const data = buildJadwalPayload(event.target);
      const id = data.id;
      delete data.id;
      await api(id ? `/jadwal/${id}` : '/jadwal', { method: id ? 'PUT' : 'POST', body: JSON.stringify(data) });
      event.target.reset();
      updateJadwalDayInfo('');
      showAlert('Jadwal tersimpan.');
      await loadJadwal();
    } catch (error) {
      showAlert(error.message || 'Gagal menyimpan jadwal.');
    }
  });
  qs('#resetJadwal').addEventListener('click', () => {
    qs('#jadwalForm').reset();
    updateJadwalDayInfo('');
  });
  qs('#jadwalForm').elements.tanggal.addEventListener('input', (event) => updateJadwalDayInfo(event.target.value));
  qs('#jadwalQuickFilter').addEventListener('change', renderJadwalAgenda);
  qs('#jadwalDayFilter').addEventListener('change', renderJadwalAgenda);

  qs('#laporanForm').addEventListener('submit', (event) => {
    event.preventDefault();
    try {
      generateLaporanText();
      showAlert('Teks laporan berhasil dibuat.');
    } catch (error) {
      showAlert(error.message || 'Gagal membuat laporan.');
    }
  });
  qs('#laporanJadwalSelect').addEventListener('change', () => {
    try {
      generateLaporanText();
    } catch (error) {
      qs('#laporanOutput').value = '';
    }
  });
  qs('#copyLaporanText').addEventListener('click', () => {
    copyLaporanText().catch((error) => showAlert(error.message || 'Gagal menyalin laporan.'));
  });

  qs('#jadwalImportForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const formPayload = new FormData(event.target);
      const result = await api('/jadwal/import/preview', {
        method: 'POST',
        body: formPayload
      });
      state.cache.importedJadwal = result.rows || [];
      state.cache.importUnmatchedJadwal = result.unmatched_lines || [];
      renderImportedJadwal();
      qs('#jadwalImportMeta').textContent = `${result.file_name} - ${result.rows.length} baris terdeteksi`;
      showAlert(`Preview PDF selesai. ${result.rows.length} jadwal siap dicek.`);
    } catch (error) {
      showAlert(error.message || 'Gagal membaca PDF jadwal.');
    }
  });

  document.addEventListener('input', (event) => {
    const target = event.target;
    if (target.classList.contains('time24-input')) {
      target.value = normalizeTimeInput(target.value);
    }
    if (!target.dataset.importIndex) return;
    const index = Number(target.dataset.importIndex);
    const field = target.dataset.importField;
    if (!state.cache.importedJadwal[index]) return;

    if (field === 'tanggal_display') {
      const iso = parseDisplayDate(target.value);
      if (iso) {
        state.cache.importedJadwal[index].tanggal = iso;
        const dayInput = document.querySelector(`[data-import-day="${index}"]`);
        if (dayInput) {
          dayInput.value = getDayNameFromDate(iso);
        }
      }
      return;
    }

    if (field === 'jam_start' || field === 'jam_end') {
      const current = splitTimeRange(state.cache.importedJadwal[index].jam);
      if (field === 'jam_start') current.start = target.value;
      if (field === 'jam_end') current.end = target.value;
      state.cache.importedJadwal[index].jam = buildTimeRange(current.start, current.end);
      return;
    }

    state.cache.importedJadwal[index][field] = target.value;
  });

  document.addEventListener('blur', (event) => {
    const target = event.target;
    if (!target.classList.contains('time24-input')) return;

    target.value = normalizeTimeInputOnBlur(target.value);
    if (!target.dataset.importIndex) return;

    const index = Number(target.dataset.importIndex);
    const field = target.dataset.importField;
    if (!state.cache.importedJadwal[index] || (field !== 'jam_start' && field !== 'jam_end')) return;

    const current = splitTimeRange(state.cache.importedJadwal[index].jam);
    if (field === 'jam_start') current.start = target.value;
    if (field === 'jam_end') current.end = target.value;
    state.cache.importedJadwal[index].jam = buildTimeRange(current.start, current.end);
  }, true);

  qs('#saveImportedJadwal').addEventListener('click', async () => {
    try {
      if (!state.cache.importedJadwal.length) {
        showAlert('Belum ada draft jadwal yang bisa disimpan.');
        return;
      }

      const result = await api('/jadwal/import', {
        method: 'POST',
        body: JSON.stringify({ rows: state.cache.importedJadwal })
      });
      state.cache.importedJadwal = [];
      state.cache.importUnmatchedJadwal = [];
      renderImportedJadwal();
      qs('#jadwalImportMeta').textContent = '';
      qs('#jadwalImportForm').reset();
      showAlert(result.message || 'Jadwal hasil import tersimpan.');
      await loadJadwal();
    } catch (error) {
      showAlert(error.message || 'Gagal menyimpan hasil import jadwal.');
    }
  });

  qs('#clearImportedJadwal').addEventListener('click', () => {
    state.cache.importedJadwal = [];
    state.cache.importUnmatchedJadwal = [];
    renderImportedJadwal();
    qs('#jadwalImportMeta').textContent = '';
  });

  qs('#tugasForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    try {
      const data = buildTugasPayload(event.target);
      const id = data.id;
      delete data.id;
      await api(id ? `/tugas/${id}` : '/tugas', { method: id ? 'PUT' : 'POST', body: JSON.stringify(data) });
      event.target.reset();
      showAlert('Tugas tersimpan.');
      await loadTugas();
    } catch (error) {
      showAlert(error.message || 'Gagal menyimpan tugas.');
    }
  });
  qs('#resetTugas').addEventListener('click', () => qs('#tugasForm').reset());
  qs('#tugasFilter').addEventListener('change', loadTugas);

  qs('#materiForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = formData(event.target);
    const id = data.id;
    delete data.id;
    await api(id ? `/materi/${id}` : '/materi', { method: id ? 'PUT' : 'POST', body: JSON.stringify(data) });
    event.target.reset();
    showAlert('Materi tersimpan.');
    await loadMateri();
  });
  qs('#resetMateri').addEventListener('click', () => qs('#materiForm').reset());

  qs('#kasMonth').addEventListener('change', loadKas);
  qs('#kasYear').addEventListener('change', loadKas);
  qs('#exportKasExcel').addEventListener('click', exportKasExcel);
  qs('#transaksiForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    await api('/kas/transaksi', { method: 'POST', body: JSON.stringify(formData(event.target)) });
    event.target.reset();
    showAlert('Pengeluaran tercatat.');
    await loadKas();
    await loadDashboard();
  });

  qs('#broadcastForm').addEventListener('submit', async (event) => {
    event.preventDefault();
    const result = await api('/broadcast', { method: 'POST', body: JSON.stringify(formData(event.target)) });
    qs('#broadcastResult').innerHTML = `
      <div class="row">
        <div>
          <strong>Pengumuman aktif</strong>
          <p class="muted">${escapeHtml(result.announcement.message)}</p>
        </div>
        <span class="pill ok">tersimpan</span>
      </div>
    `;
    event.target.reset();
    showAlert(result.message || 'Pengumuman tersimpan.');
    await loadDashboard();
  });
}

bindForms();
loadMe().catch((error) => alert(error.message));
