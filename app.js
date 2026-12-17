(function () {
  "use strict";

  const STORAGE_KEY = "ot_sistem_daftar_pesakit_v1";

  const MONTHS_MY = [
    "Januari", "Februari", "Mac", "April", "Mei", "Jun",
    "Julai", "Ogos", "September", "Oktober", "November", "Disember"
  ];
  const MONTHS_SHORT = ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogo", "Sep", "Okt", "Nov", "Dis"];
  const DAYS_MY = ["Ahad", "Isnin", "Selasa", "Rabu", "Khamis", "Jumaat", "Sabtu"];

  const DEFAULT_SETTINGS = {
    globalYear: String(new Date().getFullYear()),
    terapisList: ["Pn. Aisyah", "En. Hafiz", "Pn. Nurul", "En. Daniel", "Pn. Mei Ling"],
    divisionList: [
      "Orthopaedic",
      "Medical",
      "Surgical",
      "Paediatric",
      "Neurology",
      "Psychiatry",
      "Rehab / Geriatric",
      "Klinik Kesihatan",
      "Lain-lain"
    ],
    temujanjiOlehList: ["Kerani Kaunter", "Pn. Aisyah", "En. Hafiz", "Pn. Nurul", "Pegawai Perubatan", "Lain-lain"],
    kpiList: [
      "<= 3 Hari Bekerja (Pesakit Dalam)",
      "<= 5 Hari Bekerja (Pesakit Luar)",
      "Kes Segera / Urgent",
      "Rujukan Biasa",
      "Susulan / TCA",
      "Lain-lain"
    ],
    statusKpi1List: ["Capai", "Tidak Capai", "Menunggu", "-"],
    statusKpi2List: [
      "Dalam Tempoh",
      "Luar Tempoh (Permintaan Pesakit)",
      "Luar Tempoh (Kekangan Slot)",
      "Cuti Umum",
      "-"
    ],
    statusList: ["Kes Baru", "Kes Ulangan", "Aktif", "Selesai / Discaj", "DNA (Tidak Hadir)", "Tangguh"],
    kategoriList: ["Pesakit Luar", "Pesakit Dalam", "Daycare", "Kanak-kanak", "Warga Emas", "OKU", "Kakitangan"]
  };

  /* ---------------------------------------------------------
     Helpers: Date, IC Parsing, Formatting, Escaping
     --------------------------------------------------------- */
  function todayISO() {
    const d = new Date();
    return toISODate(d);
  }

  function addDaysISO(isoDate, delta) {
    const parts = (isoDate || todayISO()).split("-").map(Number);
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    d.setDate(d.getDate() + delta);
    return toISODate(d);
  }

  function toISODate(d) {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function formatDateMY(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || "-";
    const [y, m, d] = iso.split("-");
    return `${d}/${m}/${y}`;
  }

  function getDayNameMY(iso) {
    if (!iso) return "";
    const [y, m, d] = iso.split("-").map(Number);
    const dt = new Date(y, m - 1, d);
    return DAYS_MY[dt.getDay()] || "";
  }

  function generateId(prefix) {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function normalizeIC(ic) {
    return String(ic || "").replace(/[^0-9A-Za-z]/g, "").toUpperCase();
  }

  function formatIC(ic) {
    const norm = normalizeIC(ic);
    if (/^\d{12}$/.test(norm)) {
      return `${norm.slice(0, 6)}-${norm.slice(6, 8)}-${norm.slice(8, 12)}`;
    }
    return String(ic || "").trim().toUpperCase();
  }

  function parseMalaysianIC(ic) {
    const norm = normalizeIC(ic);
    if (!/^\d{12}$/.test(norm)) {
      return { valid: false, norm };
    }
    const yy = parseInt(norm.slice(0, 2), 10);
    const mm = parseInt(norm.slice(2, 4), 10);
    const dd = parseInt(norm.slice(4, 6), 10);

    if (mm < 1 || mm > 12 || dd < 1 || dd > 31) {
      return { valid: false, norm };
    }

    const now = new Date();
    const curYY = now.getFullYear() % 100;
    const fullYear = yy <= curYY ? 2000 + yy : 1900 + yy;
    const dob = new Date(fullYear, mm - 1, dd);
    if (dob.getFullYear() !== fullYear || dob.getMonth() !== mm - 1 || dob.getDate() !== dd) {
      return { valid: false, norm };
    }

    let age = now.getFullYear() - fullYear;
    const monthDiff = now.getMonth() - (mm - 1);
    if (monthDiff < 0 || (monthDiff === 0 && now.getDate() < dd)) {
      age--;
    }

    const lastDigit = parseInt(norm.slice(-1), 10);
    const gender = lastDigit % 2 === 1 ? "Lelaki" : "Perempuan";

    return {
      valid: true,
      norm,
      formatted: formatIC(norm),
      dobISO: toISODate(dob),
      dobDisplay: `${String(dd).padStart(2, "0")}/${String(mm).padStart(2, "0")}/${fullYear}`,
      age: Math.max(0, age),
      gender
    };
  }

  function buildSeedState() {
    const today = todayISO();
    const tomorrow = addDaysISO(today, 1);
    const nextWeek = addDaysISO(today, 5);
    const yesterday = addDaysISO(today, -1);
    const curYear = String(new Date().getFullYear());
    const curMonthShort = MONTHS_SHORT[new Date().getMonth()];

    const patients = {
      "880514105234": {
        ic: "880514-10-5234",
        normIc: "880514105234",
        nama: "AHMAD FAIZAL BIN RAZAK",
        umur: 38,
        noTel: "012-3456789",
        alamat: "No. 14, Jalan Seri Putra 2/3, Kajang",
        diagnosis: "Hand Injury / Tendon Repair",
        division: "Orthopaedic",
        terapis: "Pn. Aisyah",
        kategori: "Pesakit Luar"
      },
      "951102016120": {
        ic: "951102-01-6120",
        normIc: "951102016120",
        nama: "NURUL SYAFIQAH BINTI HASSAN",
        umur: 31,
        noTel: "019-7782311",
        alamat: "Blok B-08-04, Residensi Harmoni, Cheras",
        diagnosis: "Carpal Tunnel Syndrome (CTS)",
        division: "Orthopaedic",
        terapis: "En. Hafiz",
        kategori: "Pesakit Luar"
      },
      "620319085112": {
        ic: "620319-08-5112",
        normIc: "620319085112",
        nama: "SITI HAWA BINTI YUSOF",
        umur: 64,
        noTel: "013-9901142",
        alamat: "Lot 22, Kampung Sungai Ramal Dalam",
        diagnosis: "Cerebrovascular Accident (CVA / Stroke)",
        division: "Neurology",
        terapis: "Pn. Nurul",
        kategori: "Warga Emas"
      },
      "190722100845": {
        ic: "190722-10-0845",
        normIc: "190722100845",
        nama: "MUHAMMAD RAYYAN BIN AZMAN",
        umur: 7,
        noTel: "017-6543210",
        alamat: "No. 9, Jalan Impian Murni 5, Saujana Impian",
        diagnosis: "Autism Spectrum Disorder (ASD)",
        division: "Paediatric",
        terapis: "Pn. Mei Ling",
        kategori: "Kanak-kanak"
      }
    };

    // Update accurate ages from IC
    Object.values(patients).forEach((p) => {
      const parsed = parseMalaysianIC(p.ic);
      if (parsed.valid) p.umur = parsed.age;
    });

    const records = [
      {
        id: "rec_seed_1",
        tarikhTerima: addDaysISO(today, -4),
        tarikhTemujanji: today,
        masaTemujanji: "09:00",
        kpi: "<= 5 Hari Bekerja (Pesakit Luar)",
        statusKpi1: "Capai",
        statusKpi2: "Dalam Tempoh",
        temujanjiOleh: "Kerani Kaunter",
        noResit: "R-0101",
        tarikh: today,
        noDaftar: "OT/2026/001",
        ic: "880514-10-5234",
        normIc: "880514105234",
        umur: patients["880514105234"].umur,
        yearRef: curYear,
        nama: "AHMAD FAIZAL BIN RAZAK",
        diagnosis: "Hand Injury / Tendon Repair",
        alamat: "No. 14, Jalan Seri Putra 2/3, Kajang",
        noTel: "012-3456789",
        division: "Orthopaedic",
        status: "Kes Baru",
        kategori: "Pesakit Luar",
        terapis: "Pn. Aisyah",
        tcaBaru: nextWeek,
        tcaMasa: "10:00",
        catatan: "Latihan ROM jari kanan & semakan splint",
        bulan: curMonthShort,
        tahun: curYear
      },
      {
        id: "rec_seed_2",
        tarikhTerima: addDaysISO(today, -3),
        tarikhTemujanji: today,
        masaTemujanji: "10:30",
        kpi: "Susulan / TCA",
        statusKpi1: "Capai",
        statusKpi2: "Dalam Tempoh",
        temujanjiOleh: "En. Hafiz",
        noResit: "R-0102",
        tarikh: today,
        noDaftar: "OT/2026/002",
        ic: "951102-01-6120",
        normIc: "951102016120",
        umur: patients["951102016120"].umur,
        yearRef: curYear,
        nama: "NURUL SYAFIQAH BINTI HASSAN",
        diagnosis: "Carpal Tunnel Syndrome (CTS)",
        alamat: "Blok B-08-04, Residensi Harmoni, Cheras",
        noTel: "019-7782311",
        division: "Orthopaedic",
        status: "Kes Ulangan",
        kategori: "Pesakit Luar",
        terapis: "En. Hafiz",
        tcaBaru: tomorrow,
        tcaMasa: "11:00",
        catatan: "Cock-up splint & tendon gliding exercise",
        bulan: curMonthShort,
        tahun: curYear
      },
      {
        id: "rec_seed_3",
        tarikhTerima: addDaysISO(yesterday, -2),
        tarikhTemujanji: yesterday,
        masaTemujanji: "14:30",
        kpi: "<= 3 Hari Bekerja (Pesakit Dalam)",
        statusKpi1: "Capai",
        statusKpi2: "Dalam Tempoh",
        temujanjiOleh: "Pn. Nurul",
        noResit: "R-0098",
        tarikh: yesterday,
        noDaftar: "OT/2026/003",
        ic: "620319-08-5112",
        normIc: "620319085112",
        umur: patients["620319085112"].umur,
        yearRef: curYear,
        nama: "SITI HAWA BINTI YUSOF",
        diagnosis: "Cerebrovascular Accident (CVA / Stroke)",
        alamat: "Lot 22, Kampung Sungai Ramal Dalam",
        noTel: "013-9901142",
        division: "Neurology",
        status: "Aktif",
        kategori: "Warga Emas",
        terapis: "Pn. Nurul",
        tcaBaru: today,
        tcaMasa: "11:30",
        catatan: "Latihan ADL & keseimbangan duduk",
        bulan: curMonthShort,
        tahun: curYear
      }
    ];

    const appointments = [
      {
        id: "appt_seed_1",
        ic: "880514-10-5234",
        normIc: "880514105234",
        nama: "AHMAD FAIZAL BIN RAZAK",
        umur: patients["880514105234"].umur,
        noTel: "012-3456789",
        diagnosis: "Hand Injury / Tendon Repair",
        division: "Orthopaedic",
        terapis: "Pn. Aisyah",
        tarikh: today,
        masa: "09:00",
        statusKehadiran: "Hadir",
        catatan: "Latihan ROM jari kanan & semakan splint",
        sumber: "Temujanji Awal",
        recordId: "rec_seed_1"
      },
      {
        id: "appt_seed_2",
        ic: "951102-01-6120",
        normIc: "951102016120",
        nama: "NURUL SYAFIQAH BINTI HASSAN",
        umur: patients["951102016120"].umur,
        noTel: "019-7782311",
        diagnosis: "Carpal Tunnel Syndrome (CTS)",
        division: "Orthopaedic",
        terapis: "En. Hafiz",
        tarikh: today,
        masa: "10:30",
        statusKehadiran: "Menunggu",
        catatan: "Cock-up splint & tendon gliding exercise",
        sumber: "Temujanji Awal",
        recordId: "rec_seed_2"
      },
      {
        id: "appt_seed_3",
        ic: "620319-08-5112",
        normIc: "620319085112",
        nama: "SITI HAWA BINTI YUSOF",
        umur: patients["620319085112"].umur,
        noTel: "013-9901142",
        diagnosis: "Cerebrovascular Accident (CVA / Stroke)",
        division: "Neurology",
        terapis: "Pn. Nurul",
        tarikh: today,
        masa: "11:30",
        statusKehadiran: "Menunggu",
        catatan: "Susulan TCA - Latihan ADL & keseimbangan",
        sumber: "TCA Baru",
        recordId: "rec_seed_3"
      },
      {
        id: "appt_seed_4",
        ic: "190722-10-0845",
        normIc: "190722100845",
        nama: "MUHAMMAD RAYYAN BIN AZMAN",
        umur: patients["190722100845"].umur,
        noTel: "017-6543210",
        diagnosis: "Autism Spectrum Disorder (ASD)",
        division: "Paediatric",
        terapis: "Pn. Mei Ling",
        tarikh: today,
        masa: "14:00",
        statusKehadiran: "Menunggu",
        catatan: "Sensory integration & fine motor play",
        sumber: "Temujanji Terus",
        recordId: ""
      },
      {
        id: "appt_seed_5",
        ic: "951102-01-6120",
        normIc: "951102016120",
        nama: "NURUL SYAFIQAH BINTI HASSAN",
        umur: patients["951102016120"].umur,
        noTel: "019-7782311",
        diagnosis: "Carpal Tunnel Syndrome (CTS)",
        division: "Orthopaedic",
        terapis: "En. Hafiz",
        tarikh: tomorrow,
        masa: "11:00",
        statusKehadiran: "Menunggu",
        catatan: "TCA Baru",
        sumber: "TCA Baru",
        recordId: "rec_seed_2"
      },
      {
        id: "appt_seed_6",
        ic: "880514-10-5234",
        normIc: "880514105234",
        nama: "AHMAD FAIZAL BIN RAZAK",
        umur: patients["880514105234"].umur,
        noTel: "012-3456789",
        diagnosis: "Hand Injury / Tendon Repair",
        division: "Orthopaedic",
        terapis: "Pn. Aisyah",
        tarikh: nextWeek,
        masa: "10:00",
        statusKehadiran: "Menunggu",
        catatan: "Semakan kekuatan genggaman",
        sumber: "TCA Baru",
        recordId: "rec_seed_1"
      }
    ];

    return {
      isSample: true,
      bannerDismissed: false,
      settings: JSON.parse(JSON.stringify(DEFAULT_SETTINGS)),
      patients,
      records,
      appointments
    };
  }

  /* ---------------------------------------------------------
     State Load & Persist
     --------------------------------------------------------- */
  let state = loadState();
  let selectedDate = todayISO();
  let calCursor = new Date(); // month displayed in mini calendar

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          isSample: Boolean(parsed.isSample),
          bannerDismissed: Boolean(parsed.bannerDismissed),
          settings: Object.assign({}, JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), parsed.settings || {}),
          patients: parsed.patients || {},
          records: Array.isArray(parsed.records) ? parsed.records : [],
          appointments: Array.isArray(parsed.appointments) ? parsed.appointments : []
        };
      }
    } catch (err) {
      console.error("Gagal membaca data tempatan:", err);
    }
    const seed = buildSeedState();
    saveStateObj(seed);
    return seed;
  }

  function saveStateObj(obj) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(obj));
    } catch (err) {
      console.error("Gagal menyimpan data:", err);
    }
  }

  function saveState() {
    saveStateObj(state);
    updateGlobalCounters();
  }

  /* ---------------------------------------------------------
     Toast Notifications
     --------------------------------------------------------- */
  function showToast(msg, type = "default") {
    const container = document.getElementById("toastContainer");
    const el = document.createElement("div");
    el.className = `toast ${type !== "default" ? "toast--" + type : ""}`;
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3200);
  }

  /* ---------------------------------------------------------
     Populate Dropdowns from Settings
     --------------------------------------------------------- */
  function populateSelect(el, items, includeBlank = false, blankLabel = "-- Pilih --") {
    if (!el) return;
    const prev = el.value;
    el.innerHTML = "";
    if (includeBlank) {
      const opt = document.createElement("option");
      opt.value = "";
      opt.textContent = blankLabel;
      el.appendChild(opt);
    }
    items.forEach((val) => {
      const opt = document.createElement("option");
      opt.value = val;
      opt.textContent = val;
      el.appendChild(opt);
    });
    if (prev && Array.from(el.options).some((o) => o.value === prev)) {
      el.value = prev;
    }
  }

  function syncAllDropdowns() {
    const s = state.settings;
    // Quick appointment
    populateSelect(document.getElementById("qaTerapis"), s.terapisList, true, "-- Pilih Terapis --");
    populateSelect(document.getElementById("qaDivision"), s.divisionList, true, "-- Pilih Division --");
    populateSelect(document.getElementById("dailyTerapisFilter"), s.terapisList, true, "Semua Terapis");
    populateSelect(document.getElementById("tcaModalTerapis"), s.terapisList, true, "-- Pilih Terapis --");

    // Registration form
    populateSelect(document.getElementById("regKpi"), s.kpiList, true);
    populateSelect(document.getElementById("regStatusKpi1"), s.statusKpi1List, true);
    populateSelect(document.getElementById("regStatusKpi2"), s.statusKpi2List, true);
    populateSelect(document.getElementById("regTemujanjiOleh"), s.temujanjiOlehList, true);
    populateSelect(document.getElementById("regDivision"), s.divisionList, true);
    populateSelect(document.getElementById("regStatus"), s.statusList, true);
    populateSelect(document.getElementById("regKategori"), s.kategoriList, true);
    populateSelect(document.getElementById("regTerapis"), s.terapisList, true);
    populateSelect(document.getElementById("regBulan"), MONTHS_SHORT, true);

    const years = [];
    const baseYear = parseInt(s.globalYear, 10) || new Date().getFullYear();
    for (let y = baseYear - 2; y <= baseYear + 2; y++) {
      years.push(String(y));
    }
    populateSelect(document.getElementById("regTahun"), years, true);

    // Spreadsheet filters
    populateSelect(document.getElementById("sheetBulanFilter"), MONTHS_SHORT, true, "Semua Bulan");
    populateSelect(document.getElementById("sheetTahunFilter"), years, true, "Semua Tahun");
    populateSelect(document.getElementById("sheetTerapisFilter"), s.terapisList, true, "Semua Terapis");
    populateSelect(document.getElementById("sheetDivisionFilter"), s.divisionList, true, "Semua Division");
    populateSelect(document.getElementById("sheetStatusFilter"), s.statusList, true, "Semua Status");

    // Settings form inputs
    document.getElementById("setGlobalYear").value = s.globalYear;
    document.getElementById("setTerapis").value = s.terapisList.join("\n");
    document.getElementById("setDivision").value = s.divisionList.join("\n");
    document.getElementById("setTemujanjiOleh").value = s.temujanjiOlehList.join("\n");
    document.getElementById("setKpi").value = s.kpiList.join("\n");
    document.getElementById("activeGlobalYearBadge").textContent = s.globalYear;
  }

  function updateGlobalCounters() {
    const today = todayISO();
    const todayCount = state.appointments.filter((a) => a.tarikh === today).length;
    document.getElementById("todayApptCountBadge").textContent = todayCount;
    document.getElementById("totalRecordsBadge").textContent = state.records.length;
    document.getElementById("totalPatientsBadge").textContent = Object.keys(state.patients).length;

    const banner = document.getElementById("sampleBanner");
    banner.hidden = !(state.isSample && !state.bannerDismissed);
  }

  /* ---------------------------------------------------------
     Tab Switching
     --------------------------------------------------------- */
  function switchTab(tabName) {
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.tab === tabName);
    });
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `tab-${tabName}`);
    });
    if (tabName === "temujanji") renderDailyView();
    if (tabName === "jadual") renderSpreadsheet();
    if (tabName === "pesakit") renderPatientDirectory();
  }

  /* ---------------------------------------------------------
     Smart IC Auto-Detection Engine
     --------------------------------------------------------- */
  function findPatientByIC(icInput) {
    const norm = normalizeIC(icInput);
    if (!norm) return null;
    return state.patients[norm] || null;
  }

  function searchPatients(query) {
    const q = String(query || "").trim().toLowerCase();
    const qNorm = normalizeIC(query);
    if (!q || q.length < 2) return [];
    return Object.values(state.patients)
      .filter((p) => {
        const nameMatch = (p.nama || "").toLowerCase().includes(q);
        const icMatch = qNorm && (p.normIc || "").includes(qNorm);
        return nameMatch || icMatch;
      })
      .slice(0, 8);
  }

  function upsertPatientMaster(info) {
    const norm = normalizeIC(info.ic);
    if (!norm || !info.nama) return;
    const existing = state.patients[norm] || {};
    const parsed = parseMalaysianIC(norm);
    state.patients[norm] = {
      ic: formatIC(norm),
      normIc: norm,
      nama: info.nama.trim().toUpperCase(),
      umur: info.umur !== "" && info.umur !== undefined && info.umur !== null
        ? Number(info.umur)
        : (parsed.valid ? parsed.age : existing.umur || ""),
      noTel: info.noTel !== undefined && info.noTel !== "" ? info.noTel.trim() : (existing.noTel || ""),
      alamat: info.alamat !== undefined && info.alamat !== "" ? info.alamat.trim() : (existing.alamat || ""),
      diagnosis: info.diagnosis !== undefined && info.diagnosis !== "" ? info.diagnosis.trim() : (existing.diagnosis || ""),
      division: info.division !== undefined && info.division !== "" ? info.division : (existing.division || ""),
      terapis: info.terapis !== undefined && info.terapis !== "" ? info.terapis : (existing.terapis || ""),
      kategori: info.kategori !== undefined && info.kategori !== "" ? info.kategori : (existing.kategori || "")
    };
  }

  function renderSuggestionsDropdown(container, matches, onPick) {
    if (!matches.length) {
      container.hidden = true;
      container.innerHTML = "";
      return;
    }
    container.innerHTML = matches
      .map(
        (p) => `
        <div class="ic-suggestion-item" data-ic="${escapeHtml(p.normIc)}">
          <span><strong>${escapeHtml(p.nama)}</strong></span>
          <span>${escapeHtml(p.ic)}</span>
        </div>`
      )
      .join("");
    container.hidden = false;
    container.querySelectorAll(".ic-suggestion-item").forEach((item) => {
      item.addEventListener("mousedown", (e) => {
        e.preventDefault();
        const p = state.patients[item.dataset.ic];
        if (p) onPick(p);
        container.hidden = true;
      });
    });
  }

  /* IC Detection inside Registration Form */
  function handleRegIcDetection(autoFillFields = true) {
    const icEl = document.getElementById("regIc");
    const panel = document.getElementById("regIcDetectPanel");
    const raw = icEl.value.trim();
    const norm = normalizeIC(raw);
    const parsed = parseMalaysianIC(norm);
    const existing = findPatientByIC(norm);

    if (!norm) {
      panel.className = "ic-detect-panel";
      panel.innerHTML = `
        <div class="detect-placeholder">
          <strong>Pengesan IC Pintar</strong>
          <span>Taip 12 digit No. IC. Sistem akan mengesan nama, umur, alamat, no. telefon, diagnosis &amp; sejarah lawatan terdahulu secara automatik.</span>
        </div>`;
      renderPatientHistorySidebar(null);
      return;
    }

    if (existing) {
      panel.className = "ic-detect-panel is-found";
      const visitCount = state.records.filter((r) => r.normIc === norm).length;
      const apptCount = state.appointments.filter((a) => a.normIc === norm).length;
      panel.innerHTML = `
        <div class="detect-result">
          <span class="detect-badge detect-badge--found">&#10003; PESAKIT SEDIA ADA DIKESAN</span>
          <strong>${escapeHtml(existing.nama)}</strong>
          <span>IC: ${escapeHtml(existing.ic)} &bull; Umur: ${escapeHtml(parsed.valid ? parsed.age : existing.umur)} tahun ${parsed.valid ? "(" + parsed.gender + ")" : ""}</span>
          <span>Rekod terdahulu: ${visitCount} lawatan &bull; ${apptCount} temujanji</span>
        </div>`;

      if (autoFillFields) {
        if (parsed.valid) icEl.value = parsed.formatted;
        document.getElementById("regNama").value = existing.nama || "";
        document.getElementById("regUmur").value = parsed.valid ? parsed.age : (existing.umur ?? "");
        document.getElementById("regTel").value = existing.noTel || "";
        document.getElementById("regAlamat").value = existing.alamat || "";
        if (!document.getElementById("regDiagnosis").value && existing.diagnosis) {
          document.getElementById("regDiagnosis").value = existing.diagnosis;
        }
        if (existing.division) document.getElementById("regDivision").value = existing.division;
        if (existing.terapis) document.getElementById("regTerapis").value = existing.terapis;
        if (existing.kategori) document.getElementById("regKategori").value = existing.kategori;
        if (!document.getElementById("regEditId").value) {
          document.getElementById("regStatus").value = visitCount > 0 ? "Kes Ulangan" : "Kes Baru";
        }
      }
      renderPatientHistorySidebar(norm);
    } else if (parsed.valid) {
      panel.className = "ic-detect-panel is-new";
      panel.innerHTML = `
        <div class="detect-result">
          <span class="detect-badge detect-badge--new">PESAKIT BARU (IC SAH)</span>
          <span>Tarikh Lahir: <strong>${parsed.dobDisplay}</strong> &bull; Umur: <strong>${parsed.age} tahun</strong> &bull; Jantina: <strong>${parsed.gender}</strong></span>
          <span>Sila lengkapkan nama dan maklumat pesakit di bawah. Rekod IC akan disimpan automatik.</span>
        </div>`;
      if (autoFillFields) {
        document.getElementById("regUmur").value = parsed.age;
        if (!document.getElementById("regEditId").value && !document.getElementById("regStatus").value) {
          document.getElementById("regStatus").value = "Kes Baru";
        }
      }
      renderPatientHistorySidebar(norm);
    } else {
      panel.className = "ic-detect-panel";
      panel.innerHTML = `
        <div class="detect-placeholder">
          <strong>Mencari / Menyemak No. IC (${norm.length}/12 digit)...</strong>
          <span>Jika menggunakan No. Pasport / bukan IC 12 digit, teruskan isi Nama &amp; Umur secara manual.</span>
        </div>`;
      renderPatientHistorySidebar(null);
    }
  }

  function renderPatientHistorySidebar(normIc) {
    const box = document.getElementById("regPatientHistory");
    if (!normIc) {
      box.innerHTML = `<p class="empty-muted">Masukkan No. IC di borang sebelah kiri untuk melihat sejarah lawatan dan temujanji terdahulu pesakit.</p>`;
      return;
    }

    const recs = state.records
      .filter((r) => r.normIc === normIc)
      .sort((a, b) => (b.tarikhTemujanji || b.tarikh || "").localeCompare(a.tarikhTemujanji || a.tarikh || ""));
    const appts = state.appointments
      .filter((a) => a.normIc === normIc)
      .sort((a, b) => (b.tarikh || "").localeCompare(a.tarikh || ""));

    if (!recs.length && !appts.length) {
      box.innerHTML = `<p class="empty-muted">Tiada rekod lawatan atau temujanji terdahulu untuk IC ini.</p>`;
      return;
    }

    let html = `<div class="history-list">`;
    if (appts.length) {
      html += `<strong>Temujanji Terkini (${appts.length})</strong>`;
      appts.slice(0, 5).forEach((a) => {
        html += `
          <div class="history-item">
            <div class="history-item-top">
              <span>${formatDateMY(a.tarikh)} (${a.masa || "-"})</span>
              <span>${escapeHtml(a.statusKehadiran)}</span>
            </div>
            <div>Terapis: ${escapeHtml(a.terapis || "-")} &bull; ${escapeHtml(a.sumber || "")}</div>
            ${a.catatan ? `<div class="empty-muted">${escapeHtml(a.catatan)}</div>` : ""}
          </div>`;
      });
    }
    if (recs.length) {
      html += `<strong>Rekod Pendaftaran (${recs.length})</strong>`;
      recs.slice(0, 5).forEach((r) => {
        html += `
          <div class="history-item">
            <div class="history-item-top">
              <span>${formatDateMY(r.tarikhTemujanji || r.tarikh)}</span>
              <span>${escapeHtml(r.status || "-")}</span>
            </div>
            <div>${escapeHtml(r.diagnosis || "-")}</div>
            <div>Terapis: ${escapeHtml(r.terapis || "-")} | TCA: ${formatDateMY(r.tcaBaru)}</div>
          </div>`;
      });
    }
    html += `</div>`;
    box.innerHTML = html;
  }

  /* IC Detection inside Quick Appointment Form */
  function handleQuickApptIcDetection() {
    const icEl = document.getElementById("qaIc");
    const statusEl = document.getElementById("qaIcStatus");
    const norm = normalizeIC(icEl.value);
    const existing = findPatientByIC(norm);
    const parsed = parseMalaysianIC(norm);

    if (!norm) {
      statusEl.textContent = "";
      statusEl.className = "ic-status";
      return;
    }

    if (existing) {
      statusEl.textContent = `Dikesan: ${existing.nama} (${parsed.valid ? parsed.age : existing.umur} thn)`;
      statusEl.className = "ic-status is-found";
      if (parsed.valid) icEl.value = parsed.formatted;
      document.getElementById("qaNama").value = existing.nama || "";
      document.getElementById("qaTel").value = existing.noTel || "";
      document.getElementById("qaUmur").value = parsed.valid ? parsed.age : (existing.umur ?? "");
      if (existing.diagnosis) document.getElementById("qaDiagnosis").value = existing.diagnosis;
      if (existing.terapis) document.getElementById("qaTerapis").value = existing.terapis;
      if (existing.division) document.getElementById("qaDivision").value = existing.division;
    } else if (parsed.valid) {
      statusEl.textContent = `Pesakit baru (${parsed.age} tahun, ${parsed.gender})`;
      statusEl.className = "ic-status is-new";
      document.getElementById("qaUmur").value = parsed.age;
    } else {
      statusEl.textContent = "";
      statusEl.className = "ic-status";
    }
  }

  /* ---------------------------------------------------------
     Daily Appointments View + Calendar
     --------------------------------------------------------- */
  function renderCalendar() {
    const grid = document.getElementById("calendarGrid");
    const year = calCursor.getFullYear();
    const month = calCursor.getMonth();
    document.getElementById("calMonthLabel").textContent = `${MONTHS_MY[month]} ${year}`;

    // Count appointments per ISO date
    const countsByDate = {};
    state.appointments.forEach((a) => {
      if (a.tarikh) countsByDate[a.tarikh] = (countsByDate[a.tarikh] || 0) + 1;
    });

    const firstDay = new Date(year, month, 1);
    const startOffset = (firstDay.getDay() + 6) % 7; // Monday = 0
    const startDate = new Date(year, month, 1 - startOffset);
    const today = todayISO();

    grid.innerHTML = "";
    for (let i = 0; i < 42; i++) {
      const d = new Date(startDate.getFullYear(), startDate.getMonth(), startDate.getDate() + i);
      const iso = toISODate(d);
      const count = countsByDate[iso] || 0;

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "cal-day";
      if (d.getMonth() !== month) btn.classList.add("is-other-month");
      if (iso === today) btn.classList.add("is-today");
      if (iso === selectedDate) btn.classList.add("is-selected");

      btn.innerHTML = `<span>${d.getDate()}</span>${count ? `<span class="cal-count">${count}</span>` : ""}`;
      btn.addEventListener("click", () => {
        setSelectedDate(iso);
      });
      grid.appendChild(btn);
    }
  }

  function setSelectedDate(iso) {
    selectedDate = iso;
    const [y, m] = iso.split("-").map(Number);
    calCursor = new Date(y, m - 1, 1);
    document.getElementById("selectedDateInput").value = iso;
    document.getElementById("qaDate").value = iso;
    renderDailyView();
  }

  function renderDailyView() {
    document.getElementById("selectedDateInput").value = selectedDate;
    document.getElementById("selectedDayText").textContent =
      selectedDate === todayISO() ? `Hari Ini (${getDayNameMY(selectedDate)})` : getDayNameMY(selectedDate);
    document.getElementById("statDayDateLabel").textContent = formatDateMY(selectedDate);
    document.getElementById("printDateSubtitle").textContent =
      `Tarikh: ${formatDateMY(selectedDate)} (${getDayNameMY(selectedDate)})`;

    renderCalendar();

    const dayAppts = state.appointments
      .filter((a) => a.tarikh === selectedDate)
      .sort((a, b) => (a.masa || "99:99").localeCompare(b.masa || "99:99"));

    // Daily stats (unfiltered for that date)
    const doneCount = dayAppts.filter((a) => a.statusKehadiran === "Hadir" || a.statusKehadiran === "Selesai" || a.statusKehadiran === "Sedang Dirawat").length;
    const waitCount = dayAppts.filter((a) => a.statusKehadiran === "Menunggu").length;
    const dnaCount = dayAppts.filter((a) => a.statusKehadiran === "DNA" || a.statusKehadiran === "Tangguh").length;

    document.getElementById("statDayTotal").textContent = dayAppts.length;
    document.getElementById("statDayDone").textContent = doneCount;
    document.getElementById("statDayWaiting").textContent = waitCount;
    document.getElementById("statDayDna").textContent = dnaCount;

    // Apply view filters
    const q = document.getElementById("dailySearchInput").value.trim().toLowerCase();
    const tFilter = document.getElementById("dailyTerapisFilter").value;
    const sFilter = document.getElementById("dailyStatusFilter").value;

    const filtered = dayAppts.filter((a) => {
      if (tFilter && a.terapis !== tFilter) return false;
      if (sFilter && a.statusKehadiran !== sFilter) return false;
      if (q) {
        const hay = `${a.nama} ${a.ic} ${a.diagnosis} ${a.terapis}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // Render Name Strip ("paparkan nama utk temujanji setiap hari")
    const pillsEl = document.getElementById("dailyNamePills");
    if (!filtered.length) {
      pillsEl.innerHTML = `<span class="empty-muted">Tiada nama pesakit dijadualkan pada tarikh ini.</span>`;
    } else {
      pillsEl.innerHTML = filtered
        .map((a, idx) => {
          const stClass = (a.statusKehadiran === "Hadir" || a.statusKehadiran === "Selesai")
            ? "is-done"
            : (a.statusKehadiran === "DNA" || a.statusKehadiran === "Tangguh" ? "is-dna" : "");
          return `
            <span class="name-pill">
              <span class="name-pill-status ${stClass}"></span>
              <span>${idx + 1}. ${escapeHtml(a.nama)}</span>
              ${a.masa ? `<span class="name-pill-time">${escapeHtml(a.masa)}</span>` : ""}
            </span>`;
        })
        .join("");
    }

    // Render Appointment Cards
    const listEl = document.getElementById("dailyAppointmentList");
    if (!filtered.length) {
      listEl.innerHTML = `
        <div class="empty-state">
          <strong>Tiada temujanji untuk ${formatDateMY(selectedDate)}</strong>
          <p>Gunakan borang <em>Tambah Temujanji Pantas</em> di sebelah kiri atau daftar pesakit dengan Tarikh Temujanji / TCA Baru.</p>
        </div>`;
      return;
    }

    const attendanceOptions = ["Menunggu", "Hadir", "Sedang Dirawat", "Selesai", "DNA", "Tangguh"];

    listEl.innerHTML = filtered
      .map((a, idx) => {
        const optionsHtml = attendanceOptions
          .map((opt) => `<option value="${opt}" ${a.statusKehadiran === opt ? "selected" : ""}>${opt === "DNA" ? "Tidak Hadir (DNA)" : opt}</option>`)
          .join("");

        const statusSlug = (a.statusKehadiran || "Menunggu").toLowerCase().replace(/\s+/g, "-");
        return `
          <div class="appt-card" data-id="${escapeHtml(a.id)}">
            <div class="appt-time-box">
              <div class="appt-time-val">${escapeHtml(a.masa || "--:--")}</div>
              <div class="appt-seq">Giliran #${idx + 1}</div>
            </div>

            <div>
              <div class="appt-main-title">
                <span class="appt-patient-name">${escapeHtml(a.nama)}</span>
                <span class="appt-ic-tag">${escapeHtml(a.ic || "-")}</span>
                ${a.umur !== "" && a.umur !== undefined ? `<span class="cell-pill">${escapeHtml(a.umur)} thn</span>` : ""}
                ${a.sumber ? `<span class="cell-pill cell-pill--warn">${escapeHtml(a.sumber)}</span>` : ""}
              </div>
              <div class="appt-meta-row">
                <span><strong>Terapis:</strong> ${escapeHtml(a.terapis || "-")}</span>
                <span><strong>Division:</strong> ${escapeHtml(a.division || "-")}</span>
                <span><strong>Diagnosis:</strong> ${escapeHtml(a.diagnosis || "-")}</span>
                <span><strong>Tel:</strong> ${escapeHtml(a.noTel || "-")}</span>
              </div>
              ${a.catatan ? `<div class="appt-meta-row"><span><strong>Catatan:</strong> ${escapeHtml(a.catatan)}</span></div>` : ""}
            </div>

            <div class="appt-actions">
              <select class="status-select st-${escapeHtml(statusSlug)}" data-action="status" data-id="${escapeHtml(a.id)}" aria-label="Status Kehadiran">
                ${optionsHtml}
              </select>
              <button type="button" class="btn btn-sm btn-outline" data-action="register" data-id="${escapeHtml(a.id)}" title="Buka Borang Daftar Rekod dengan maklumat pesakit ini">Daftar Rekod</button>
              <button type="button" class="btn btn-sm btn-outline" data-action="tca" data-id="${escapeHtml(a.id)}" title="Tetapkan Tarikh Temujanji Seterusnya (TCA)">+ TCA</button>
              <button type="button" class="btn btn-sm btn-ghost" data-action="whatsapp" data-id="${escapeHtml(a.id)}" title="Salin teks peringatan WhatsApp">WA</button>
              <button type="button" class="btn btn-sm btn-danger-outline" data-action="delete" data-id="${escapeHtml(a.id)}" title="Padam temujanji">&times;</button>
            </div>
          </div>`;
      })
      .join("");
  }

  /* ---------------------------------------------------------
     Registration Form Submit & Edit
     --------------------------------------------------------- */
  function fillRegFormDefaults() {
    const today = todayISO();
    document.getElementById("regEditId").value = "";
    document.getElementById("regFormTitle").textContent = "Borang Daftar Pesakit & Rekod Cara Kerja";
    document.getElementById("submitRegBtn").textContent = "Simpan Rekod Pesakit";
    document.getElementById("cancelEditBtn").hidden = true;
    document.getElementById("regYearRef").value = state.settings.globalYear;
    document.getElementById("regTarikh").value = today;
    document.getElementById("regTarikhTemujanji").value = today;
    document.getElementById("regBulan").value = MONTHS_SHORT[new Date().getMonth()];
    document.getElementById("regTahun").value = state.settings.globalYear;
    handleRegIcDetection(false);
  }

  function resetRegistrationForm() {
    document.getElementById("registrationForm").reset();
    document.getElementById("regAutoSyncAppt").checked = true;
    fillRegFormDefaults();
  }

  function syncRecordAppointments(rec) {
    // Sync Tarikh Temujanji (avoid duplicating an existing walk-in appointment on same IC + date)
    if (rec.tarikhTemujanji) {
      const existingInitial = state.appointments.find(
        (a) =>
          (a.recordId === rec.id && a.sumber === "Temujanji Awal") ||
          (!a.recordId && a.normIc === rec.normIc && a.tarikh === rec.tarikhTemujanji)
      );
      const payload = {
        ic: rec.ic,
        normIc: rec.normIc,
        nama: rec.nama,
        umur: rec.umur,
        noTel: rec.noTel,
        diagnosis: rec.diagnosis,
        division: rec.division,
        terapis: rec.terapis,
        tarikh: rec.tarikhTemujanji,
        masa: rec.masaTemujanji || "09:00",
        catatan: rec.catatan,
        sumber: "Temujanji Awal",
        recordId: rec.id
      };
      if (existingInitial) {
        Object.assign(existingInitial, payload);
      } else {
        state.appointments.push(Object.assign({ id: generateId("appt"), statusKehadiran: "Menunggu" }, payload));
      }
    }

    // Sync TCA Baru
    if (rec.tcaBaru) {
      const existingTca = state.appointments.find(
        (a) => a.recordId === rec.id && a.sumber === "TCA Baru"
      );
      const payloadTca = {
        ic: rec.ic,
        normIc: rec.normIc,
        nama: rec.nama,
        umur: rec.umur,
        noTel: rec.noTel,
        diagnosis: rec.diagnosis,
        division: rec.division,
        terapis: rec.terapis,
        tarikh: rec.tcaBaru,
        masa: rec.tcaMasa || "09:00",
        catatan: rec.catatan ? `TCA: ${rec.catatan}` : "Susulan TCA Baru",
        sumber: "TCA Baru",
        recordId: rec.id
      };
      if (existingTca) {
        Object.assign(existingTca, payloadTca);
      } else {
        state.appointments.push(Object.assign({ id: generateId("appt"), statusKehadiran: "Menunggu" }, payloadTca));
      }
    }
  }

  function loadRecordIntoForm(rec, asRepeatVisit = false) {
    resetRegistrationForm();
    if (!asRepeatVisit) {
      document.getElementById("regEditId").value = rec.id;
      document.getElementById("regFormTitle").textContent = `Kemaskini Rekod: ${rec.nama}`;
      document.getElementById("submitRegBtn").textContent = "Kemaskini Rekod";
      document.getElementById("cancelEditBtn").hidden = false;
    }

    document.getElementById("regIc").value = rec.ic || "";
    document.getElementById("regNama").value = rec.nama || "";
    document.getElementById("regUmur").value = rec.umur ?? "";
    document.getElementById("regTel").value = rec.noTel || "";
    document.getElementById("regDiagnosis").value = rec.diagnosis || "";
    document.getElementById("regAlamat").value = rec.alamat || "";
    document.getElementById("regYearRef").value = asRepeatVisit ? state.settings.globalYear : (rec.yearRef || state.settings.globalYear);

    if (!asRepeatVisit) {
      document.getElementById("regTarikhTerima").value = rec.tarikhTerima || "";
      document.getElementById("regTarikhTemujanji").value = rec.tarikhTemujanji || "";
      document.getElementById("regMasaTemujanji").value = rec.masaTemujanji || "09:00";
      document.getElementById("regKpi").value = rec.kpi || "";
      document.getElementById("regStatusKpi1").value = rec.statusKpi1 || "";
      document.getElementById("regStatusKpi2").value = rec.statusKpi2 || "";
      document.getElementById("regTemujanjiOleh").value = rec.temujanjiOleh || "";
      document.getElementById("regNoResit").value = rec.noResit || "";
      document.getElementById("regTarikh").value = rec.tarikh || "";
      document.getElementById("regNoDaftar").value = rec.noDaftar || "";
      document.getElementById("regTcaBaru").value = rec.tcaBaru || "";
      document.getElementById("regTcaMasa").value = rec.tcaMasa || "09:00";
      document.getElementById("regCatatan").value = rec.catatan || "";
      document.getElementById("regBulan").value = rec.bulan || "";
      document.getElementById("regTahun").value = rec.tahun || "";
    }

    document.getElementById("regDivision").value = rec.division || "";
    document.getElementById("regStatus").value = asRepeatVisit ? "Kes Ulangan" : (rec.status || "");
    document.getElementById("regKategori").value = rec.kategori || "";
    document.getElementById("regTerapis").value = rec.terapis || "";

    handleRegIcDetection(false);
    switchTab("daftar");
  }

  /* ---------------------------------------------------------
     Spreadsheet Table View (Cols A - X)
     --------------------------------------------------------- */
  function renderSpreadsheet() {
    const q = document.getElementById("sheetSearchInput").value.trim().toLowerCase();
    const fBulan = document.getElementById("sheetBulanFilter").value;
    const fTahun = document.getElementById("sheetTahunFilter").value;
    const fTerapis = document.getElementById("sheetTerapisFilter").value;
    const fDiv = document.getElementById("sheetDivisionFilter").value;
    const fStatus = document.getElementById("sheetStatusFilter").value;

    const filtered = state.records.filter((r) => {
      if (fBulan && r.bulan !== fBulan) return false;
      if (fTahun && r.tahun !== fTahun) return false;
      if (fTerapis && r.terapis !== fTerapis) return false;
      if (fDiv && r.division !== fDiv) return false;
      if (fStatus && r.status !== fStatus) return false;
      if (q) {
        const hay = `${r.nama} ${r.ic} ${r.normIc} ${r.diagnosis} ${r.noResit} ${r.noDaftar} ${r.catatan}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    document.getElementById("sheetTotalCount").textContent = state.records.length;
    document.getElementById("sheetVisibleCount").textContent = filtered.length;

    const tbody = document.getElementById("spreadsheetBody");
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="26" style="text-align:center; padding: 28px; color: #64748b;">Tiada rekod sepadan dengan tapisan anda.</td></tr>`;
      return;
    }

    tbody.innerHTML = filtered
      .map((r, idx) => {
        const kpiClass = r.statusKpi1 === "Capai" ? "cell-pill--ok" : (r.statusKpi1 === "Tidak Capai" ? "cell-pill--bad" : "cell-pill--warn");
        return `
          <tr>
            <td class="col-sticky-action">
              <div class="btn-group">
                <button type="button" class="btn btn-sm btn-outline" data-sheet-action="edit" data-id="${escapeHtml(r.id)}">Ubah</button>
                <button type="button" class="btn btn-sm btn-outline" data-sheet-action="repeat" data-id="${escapeHtml(r.id)}" title="Daftar lawatan ulangan untuk pesakit ini">Ulangan</button>
                <button type="button" class="btn btn-sm btn-danger-outline" data-sheet-action="delete" data-id="${escapeHtml(r.id)}">&times;</button>
              </div>
            </td>
            <td>${idx + 1}</td>
            <td>${formatDateMY(r.tarikhTerima)}</td>
            <td>${formatDateMY(r.tarikhTemujanji)}</td>
            <td>${escapeHtml(r.kpi || "-")}</td>
            <td><span class="cell-pill ${kpiClass}">${escapeHtml(r.statusKpi1 || "-")}</span></td>
            <td>${escapeHtml(r.statusKpi2 || "-")}</td>
            <td>${escapeHtml(r.temujanjiOleh || "-")}</td>
            <td>${escapeHtml(r.noResit || "-")}</td>
            <td>${formatDateMY(r.tarikh)}</td>
            <td>${escapeHtml(r.noDaftar || "-")}</td>
            <td><strong>${escapeHtml(r.ic || "-")}</strong></td>
            <td>${escapeHtml(r.umur !== "" && r.umur !== undefined ? r.umur : "-")}</td>
            <td>${escapeHtml(r.yearRef || "-")}</td>
            <td><strong>${escapeHtml(r.nama || "-")}</strong></td>
            <td title="${escapeHtml(r.diagnosis)}">${escapeHtml(r.diagnosis || "-")}</td>
            <td title="${escapeHtml(r.alamat)}">${escapeHtml(r.alamat || "-")}</td>
            <td>${escapeHtml(r.noTel || "-")}</td>
            <td>${escapeHtml(r.division || "-")}</td>
            <td><span class="cell-pill">${escapeHtml(r.status || "-")}</span></td>
            <td>${escapeHtml(r.kategori || "-")}</td>
            <td>${escapeHtml(r.terapis || "-")}</td>
            <td>${formatDateMY(r.tcaBaru)}</td>
            <td title="${escapeHtml(r.catatan)}">${escapeHtml(r.catatan || "-")}</td>
            <td>${r.bulan ? `<span class="cell-pill cell-pill--month">${escapeHtml(r.bulan)}</span>` : "-"}</td>
            <td>${escapeHtml(r.tahun || "-")}</td>
          </tr>`;
      })
      .join("");
  }

  /* ---------------------------------------------------------
     Patient Master Directory View
     --------------------------------------------------------- */
  function renderPatientDirectory() {
    const q = document.getElementById("patientDirSearch").value.trim().toLowerCase();
    const list = Object.values(state.patients).filter((p) => {
      if (!q) return true;
      return `${p.nama} ${p.ic} ${p.normIc} ${p.diagnosis} ${p.noTel}`.toLowerCase().includes(q);
    });

    const tbody = document.getElementById("patientDirBody");
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 24px; color:#64748b;">Tiada rekod pesakit disimpan lagi.</td></tr>`;
      return;
    }

    tbody.innerHTML = list
      .map((p) => {
        const visits = state.records.filter((r) => r.normIc === p.normIc).length;
        return `
          <tr>
            <td><code>${escapeHtml(p.ic)}</code></td>
            <td><strong>${escapeHtml(p.nama)}</strong></td>
            <td>${escapeHtml(p.umur ?? "-")}</td>
            <td>${escapeHtml(p.noTel || "-")}</td>
            <td>${escapeHtml(p.diagnosis || "-")}</td>
            <td>${visits}</td>
            <td>
              <div class="btn-group">
                <button type="button" class="btn btn-sm btn-outline" data-dir-action="register" data-ic="${escapeHtml(p.normIc)}">Daftar</button>
                <button type="button" class="btn btn-sm btn-outline" data-dir-action="appt" data-ic="${escapeHtml(p.normIc)}">Temujanji</button>
                <button type="button" class="btn btn-sm btn-danger-outline" data-dir-action="delete" data-ic="${escapeHtml(p.normIc)}">&times;</button>
              </div>
            </td>
          </tr>`;
      })
      .join("");
  }

  /* ---------------------------------------------------------
     CSV Export / Import & JSON Backup
     --------------------------------------------------------- */
  function csvCell(val) {
    const str = String(val === null || val === undefined ? "" : val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function exportRecordsCSV() {
    const headers = [
      "TARIKH TERIMA RUJUKAN",
      "TARIKH TEMUJANJI",
      "KPI",
      "STATUS KPI",
      "JUSTIFIKASI KPI",
      "TEMUJANJI DIBERIKAN OLEH",
      "NO RESIT",
      "TARIKH",
      "NO DAFTAR",
      "NO KAD PENGENALAN",
      "UMUR",
      "TAHUN RUJUKAN",
      "NAMA",
      "DIAGNOSIS",
      "ALAMAT",
      "NO. TEL",
      "DIVISION",
      "STATUS",
      "KATEGORI",
      "TERAPIS",
      "TCA BARU",
      "CATATAN",
      "BULAN",
      "TAHUN"
    ];

    const rows = state.records.map((r) => [
      r.tarikhTerima,
      r.tarikhTemujanji,
      r.kpi,
      r.statusKpi1,
      r.statusKpi2,
      r.temujanjiOleh,
      r.noResit,
      r.tarikh,
      r.noDaftar,
      r.ic,
      r.umur,
      r.yearRef,
      r.nama,
      r.diagnosis,
      r.alamat,
      r.noTel,
      r.division,
      r.status,
      r.kategori,
      r.terapis,
      r.tcaBaru,
      r.catatan,
      r.bulan,
      r.tahun
    ]);

    const csv = "\uFEFF" + [headers, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    downloadBlob(csv, `rekod-pesakit-carakerja-${todayISO()}.csv`, "text/csv;charset=utf-8;");
    showToast("Fail CSV berjaya dieksport!", "success");
  }

  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function parseCSVText(text) {
    const rows = [];
    let row = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inQuotes) {
        if (ch === '"' && text[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          cur += ch;
        }
      } else {
        if (ch === '"') {
          inQuotes = true;
        } else if (ch === ",") {
          row.push(cur);
          cur = "";
        } else if (ch === "\n") {
          row.push(cur);
          rows.push(row);
          row = [];
          cur = "";
        } else if (ch !== "\r") {
          cur += ch;
        }
      }
    }
    if (cur || row.length) {
      row.push(cur);
      rows.push(row);
    }
    return rows;
  }

  function flexDateToISO(str) {
    const s = String(str || "").trim();
    if (!s) return "";
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const m = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (m) {
      return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    }
    return "";
  }

  /* ---------------------------------------------------------
     Event Wiring
     --------------------------------------------------------- */
  function initEvents() {
    // Tab navigation
    document.querySelectorAll(".nav-tab").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    // Topbar buttons
    document.getElementById("quickNewApptBtn").addEventListener("click", () => {
      switchTab("temujanji");
      document.getElementById("qaIc").focus();
    });

    document.getElementById("quickChangeYearBtn").addEventListener("click", () => {
      switchTab("pesakit");
      document.getElementById("setGlobalYear").focus();
    });

    document.getElementById("exportCsvBtn").addEventListener("click", exportRecordsCSV);

    // Sample banner
    document.getElementById("clearSampleDataBtn").addEventListener("click", () => {
      if (!confirm("Kosongkan semua data contoh dan mula dengan senarai bersih?")) return;
      state.isSample = false;
      state.patients = {};
      state.records = [];
      state.appointments = [];
      saveState();
      renderDailyView();
      renderSpreadsheet();
      renderPatientDirectory();
      showToast("Data contoh telah dikosongkan.", "success");
    });

    document.getElementById("dismissBannerBtn").addEventListener("click", () => {
      state.bannerDismissed = true;
      saveState();
    });

    // Calendar & Daily navigation
    document.getElementById("calPrevMonth").addEventListener("click", () => {
      calCursor = new Date(calCursor.getFullYear(), calCursor.getMonth() - 1, 1);
      renderCalendar();
    });

    document.getElementById("calNextMonth").addEventListener("click", () => {
      calCursor = new Date(calCursor.getFullYear(), calCursor.getMonth() + 1, 1);
      renderCalendar();
    });

    document.getElementById("jumpTodayBtn").addEventListener("click", () => setSelectedDate(todayISO()));
    document.getElementById("prevDayBtn").addEventListener("click", () => setSelectedDate(addDaysISO(selectedDate, -1)));
    document.getElementById("nextDayBtn").addEventListener("click", () => setSelectedDate(addDaysISO(selectedDate, 1)));
    document.getElementById("selectedDateInput").addEventListener("change", (e) => {
      if (e.target.value) setSelectedDate(e.target.value);
    });

    document.getElementById("dailySearchInput").addEventListener("input", renderDailyView);
    document.getElementById("dailyTerapisFilter").addEventListener("change", renderDailyView);
    document.getElementById("dailyStatusFilter").addEventListener("change", renderDailyView);
    document.getElementById("printDailyBtn").addEventListener("click", () => window.print());

    // Quick Appointment IC detection + suggestions
    const qaIcEl = document.getElementById("qaIc");
    const qaSugEl = document.getElementById("qaIcSuggestions");
    qaIcEl.addEventListener("input", () => {
      handleQuickApptIcDetection();
      renderSuggestionsDropdown(qaSugEl, searchPatients(qaIcEl.value), (p) => {
        qaIcEl.value = p.ic;
        handleQuickApptIcDetection();
      });
    });
    qaIcEl.addEventListener("blur", () => setTimeout(() => { qaSugEl.hidden = true; }, 150));
    document.getElementById("qaSearchBtn").addEventListener("click", () => {
      handleQuickApptIcDetection();
      if (!findPatientByIC(qaIcEl.value)) {
        showToast("IC belum ada dalam pangkalan data — sila isi nama untuk daftar pesakit baru.");
      }
    });

    // Quick Appointment Submit
    document.getElementById("quickApptForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const rawIc = document.getElementById("qaIc").value.trim();
      const nama = document.getElementById("qaNama").value.trim().toUpperCase();
      const tarikh = document.getElementById("qaDate").value;
      if (!rawIc || !nama || !tarikh) return;

      const normIc = normalizeIC(rawIc);
      const formattedIc = formatIC(normIc);
      const parsed = parseMalaysianIC(normIc);
      const umurInput = document.getElementById("qaUmur").value;
      const umur = umurInput !== "" ? Number(umurInput) : (parsed.valid ? parsed.age : "");

      const appt = {
        id: generateId("appt"),
        ic: formattedIc,
        normIc,
        nama,
        umur,
        noTel: document.getElementById("qaTel").value.trim(),
        diagnosis: document.getElementById("qaDiagnosis").value.trim(),
        division: document.getElementById("qaDivision").value,
        terapis: document.getElementById("qaTerapis").value,
        tarikh,
        masa: document.getElementById("qaTime").value || "09:00",
        statusKehadiran: "Menunggu",
        catatan: document.getElementById("qaCatatan").value.trim(),
        sumber: "Temujanji Terus",
        recordId: ""
      };

      state.appointments.push(appt);
      upsertPatientMaster(appt);
      saveState();

      document.getElementById("quickApptForm").reset();
      document.getElementById("qaIcStatus").textContent = "";
      document.getElementById("qaTime").value = "09:00";
      setSelectedDate(tarikh);
      showToast(`Temujanji untuk ${nama} pada ${formatDateMY(tarikh)} disimpan!`, "success");
    });

    // Daily Appointment Card Actions (event delegation)
    document.getElementById("dailyAppointmentList").addEventListener("change", (e) => {
      const target = e.target;
      if (target.dataset.action === "status") {
        const appt = state.appointments.find((a) => a.id === target.dataset.id);
        if (appt) {
          appt.statusKehadiran = target.value;
          saveState();
          renderDailyView();
          showToast(`Status ${appt.nama} dikemaskini ke ${target.value}.`);
        }
      }
    });

    document.getElementById("dailyAppointmentList").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const action = btn.dataset.action;
      const appt = state.appointments.find((a) => a.id === btn.dataset.id);
      if (!appt) return;

      if (action === "delete") {
        if (!confirm(`Padam temujanji untuk ${appt.nama}?`)) return;
        state.appointments = state.appointments.filter((a) => a.id !== appt.id);
        saveState();
        renderDailyView();
        showToast("Temujanji dipadam.");
      } else if (action === "register") {
        resetRegistrationForm();
        document.getElementById("regIc").value = appt.ic;
        handleRegIcDetection(true);
        document.getElementById("regNama").value = appt.nama || "";
        document.getElementById("regTarikhTemujanji").value = appt.tarikh || todayISO();
        document.getElementById("regMasaTemujanji").value = appt.masa || "09:00";
        if (appt.terapis) document.getElementById("regTerapis").value = appt.terapis;
        if (appt.division) document.getElementById("regDivision").value = appt.division;
        if (appt.diagnosis) document.getElementById("regDiagnosis").value = appt.diagnosis;
        if (appt.noTel) document.getElementById("regTel").value = appt.noTel;
        switchTab("daftar");
      } else if (action === "tca") {
        openTcaModal(appt);
      } else if (action === "whatsapp") {
        const msg = `Assalamualaikum / Salam Sejahtera ${appt.nama}, ini adalah peringatan temujanji Unit Pemulihan Carakerja anda pada ${formatDateMY(appt.tarikh)} (${getDayNameMY(appt.tarikh)}) jam ${appt.masa || "waktu pejabat"} bersama ${appt.terapis || "terapis bertugas"}. Terima kasih.`;
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(msg).then(() => {
            showToast("Mesej peringatan WhatsApp telah disalin!", "success");
          });
        } else {
          prompt("Salin mesej peringatan ini:", msg);
        }
      }
    });

    // Registration Form IC Auto-Detection
    const regIcEl = document.getElementById("regIc");
    const regSugEl = document.getElementById("regIcSuggestions");
    regIcEl.addEventListener("input", () => {
      handleRegIcDetection(true);
      renderSuggestionsDropdown(regSugEl, searchPatients(regIcEl.value), (p) => {
        regIcEl.value = p.ic;
        handleRegIcDetection(true);
      });
    });
    regIcEl.addEventListener("blur", () => setTimeout(() => { regSugEl.hidden = true; }, 150));
    document.getElementById("regCheckIcBtn").addEventListener("click", () => {
      handleRegIcDetection(true);
      const found = findPatientByIC(regIcEl.value);
      if (found) {
        showToast(`Maklumat ${found.nama} berjaya dikesan!`, "success");
      } else {
        showToast("IC belum tersenarai. Lengkapkan borang untuk daftar baru.");
      }
    });

    // Auto-derive Bulan & Tahun from Tarikh Temujanji
    document.getElementById("regTarikhTemujanji").addEventListener("change", (e) => {
      const val = e.target.value;
      if (val && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
        const [y, m] = val.split("-").map(Number);
        document.getElementById("regBulan").value = MONTHS_SHORT[m - 1] || "";
        const yearSel = document.getElementById("regTahun");
        if (Array.from(yearSel.options).some((o) => o.value === String(y))) {
          yearSel.value = String(y);
        }
      }
      autoEvaluateKPI();
    });
    document.getElementById("regTarikhTerima").addEventListener("change", autoEvaluateKPI);

    document.getElementById("resetRegFormBtn").addEventListener("click", resetRegistrationForm);
    document.getElementById("cancelEditBtn").addEventListener("click", resetRegistrationForm);

    // Registration Form Submit
    document.getElementById("registrationForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const rawIc = document.getElementById("regIc").value.trim();
      const nama = document.getElementById("regNama").value.trim().toUpperCase();
      if (!rawIc || !nama) return;

      const normIc = normalizeIC(rawIc);
      const formattedIc = formatIC(normIc);
      const parsed = parseMalaysianIC(normIc);
      const umurVal = document.getElementById("regUmur").value;
      const editId = document.getElementById("regEditId").value;

      const rec = {
        id: editId || generateId("rec"),
        tarikhTerima: document.getElementById("regTarikhTerima").value,
        tarikhTemujanji: document.getElementById("regTarikhTemujanji").value,
        masaTemujanji: document.getElementById("regMasaTemujanji").value || "09:00",
        kpi: document.getElementById("regKpi").value,
        statusKpi1: document.getElementById("regStatusKpi1").value,
        statusKpi2: document.getElementById("regStatusKpi2").value,
        temujanjiOleh: document.getElementById("regTemujanjiOleh").value,
        noResit: document.getElementById("regNoResit").value.trim(),
        tarikh: document.getElementById("regTarikh").value,
        noDaftar: document.getElementById("regNoDaftar").value.trim(),
        ic: formattedIc,
        normIc,
        umur: umurVal !== "" ? Number(umurVal) : (parsed.valid ? parsed.age : ""),
        yearRef: document.getElementById("regYearRef").value.trim() || state.settings.globalYear,
        nama,
        diagnosis: document.getElementById("regDiagnosis").value.trim(),
        alamat: document.getElementById("regAlamat").value.trim(),
        noTel: document.getElementById("regTel").value.trim(),
        division: document.getElementById("regDivision").value,
        status: document.getElementById("regStatus").value,
        kategori: document.getElementById("regKategori").value,
        terapis: document.getElementById("regTerapis").value,
        tcaBaru: document.getElementById("regTcaBaru").value,
        tcaMasa: document.getElementById("regTcaMasa").value || "09:00",
        catatan: document.getElementById("regCatatan").value.trim(),
        bulan: document.getElementById("regBulan").value,
        tahun: document.getElementById("regTahun").value
      };

      if (editId) {
        const idx = state.records.findIndex((r) => r.id === editId);
        if (idx >= 0) state.records[idx] = rec;
      } else {
        state.records.unshift(rec);
      }

      upsertPatientMaster(rec);

      if (document.getElementById("regAutoSyncAppt").checked) {
        syncRecordAppointments(rec);
      }

      saveState();
      resetRegistrationForm();
      renderSpreadsheet();
      renderDailyView();
      showToast(editId ? `Rekod ${nama} dikemaskini!` : `Rekod ${nama} berjaya didaftarkan!`, "success");
    });

    // Spreadsheet Filters & Actions
    ["sheetSearchInput", "sheetBulanFilter", "sheetTahunFilter", "sheetTerapisFilter", "sheetDivisionFilter", "sheetStatusFilter"]
      .forEach((id) => {
        const el = document.getElementById(id);
        el.addEventListener(el.tagName === "INPUT" ? "input" : "change", renderSpreadsheet);
      });

    document.getElementById("sheetResetFilterBtn").addEventListener("click", () => {
      document.getElementById("sheetSearchInput").value = "";
      document.getElementById("sheetBulanFilter").value = "";
      document.getElementById("sheetTahunFilter").value = "";
      document.getElementById("sheetTerapisFilter").value = "";
      document.getElementById("sheetDivisionFilter").value = "";
      document.getElementById("sheetStatusFilter").value = "";
      renderSpreadsheet();
    });

    document.getElementById("sheetAddRowBtn").addEventListener("click", () => {
      resetRegistrationForm();
      switchTab("daftar");
    });

    document.getElementById("spreadsheetBody").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-sheet-action]");
      if (!btn) return;
      const rec = state.records.find((r) => r.id === btn.dataset.id);
      if (!rec) return;

      if (btn.dataset.sheetAction === "edit") {
        loadRecordIntoForm(rec, false);
      } else if (btn.dataset.sheetAction === "repeat") {
        loadRecordIntoForm(rec, true);
      } else if (btn.dataset.sheetAction === "delete") {
        if (!confirm(`Padam rekod ${rec.nama} (${formatDateMY(rec.tarikhTemujanji || rec.tarikh)})?`)) return;
        state.records = state.records.filter((r) => r.id !== rec.id);
        saveState();
        renderSpreadsheet();
        showToast("Rekod dipadam.");
      }
    });

    // Patient Directory Search & Actions
    document.getElementById("patientDirSearch").addEventListener("input", renderPatientDirectory);
    document.getElementById("patientDirBody").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-dir-action]");
      if (!btn) return;
      const normIc = btn.dataset.ic;
      const p = state.patients[normIc];
      if (!p) return;

      if (btn.dataset.dirAction === "register") {
        resetRegistrationForm();
        document.getElementById("regIc").value = p.ic;
        handleRegIcDetection(true);
        switchTab("daftar");
      } else if (btn.dataset.dirAction === "appt") {
        switchTab("temujanji");
        document.getElementById("qaIc").value = p.ic;
        handleQuickApptIcDetection();
        document.getElementById("qaDate").focus();
      } else if (btn.dataset.dirAction === "delete") {
        if (!confirm(`Padam ${p.nama} daripada Direktori IC? Rekod sejarah sedia ada tidak dipadam.`)) return;
        delete state.patients[normIc];
        saveState();
        renderPatientDirectory();
        showToast("Pesakit dipadam dari direktori IC.");
      }
    });

    // Settings Form
    document.getElementById("settingsForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const splitLines = (id) =>
        document.getElementById(id).value
          .split(/\r?\n/)
          .map((s) => s.trim())
          .filter(Boolean);

      state.settings.globalYear = document.getElementById("setGlobalYear").value.trim() || String(new Date().getFullYear());
      const tList = splitLines("setTerapis");
      const dList = splitLines("setDivision");
      const oList = splitLines("setTemujanjiOleh");
      const kList = splitLines("setKpi");
      if (tList.length) state.settings.terapisList = tList;
      if (dList.length) state.settings.divisionList = dList;
      if (oList.length) state.settings.temujanjiOlehList = oList;
      if (kList.length) state.settings.kpiList = kList;

      saveState();
      syncAllDropdowns();
      document.getElementById("regYearRef").value = state.settings.globalYear;
      showToast("Tetapan sistem disimpan!", "success");
    });

    // Backup & Restore JSON + CSV Import
    document.getElementById("backupJsonBtn").addEventListener("click", () => {
      downloadBlob(JSON.stringify(state, null, 2), `sandaran-daftar-pesakit-${todayISO()}.json`, "application/json");
      showToast("Sandaran JSON dimuat turun.", "success");
    });

    document.getElementById("restoreJsonInput").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed || typeof parsed !== "object") throw new Error("Format tidak sah");
          state = {
            isSample: false,
            bannerDismissed: true,
            settings: Object.assign({}, JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), parsed.settings || {}),
            patients: parsed.patients || {},
            records: Array.isArray(parsed.records) ? parsed.records : [],
            appointments: Array.isArray(parsed.appointments) ? parsed.appointments : []
          };
          saveState();
          syncAllDropdowns();
          renderDailyView();
          renderSpreadsheet();
          renderPatientDirectory();
          showToast("Sandaran berjaya dipulihkan!", "success");
        } catch (err) {
          showToast("Gagal membaca fail JSON: " + err.message, "error");
        }
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    document.getElementById("importCsvInput").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const rows = parseCSVText(String(reader.result || "").replace(/^\uFEFF/, ""));
        if (rows.length < 2) {
          showToast("Fail CSV kosong atau tiada baris data.", "error");
          return;
        }
        const headers = rows[0].map((h) => h.trim().toUpperCase());
        const idxOf = (keywords) => headers.findIndex((h) => keywords.some((k) => h.includes(k)));

        const iTerima = idxOf(["TERIMA RUJUKAN"]);
        const iTemujanji = idxOf(["TARIKH TEMUJANJI"]);
        const iKpi = headers.findIndex((h) => h === "KPI");
        const iStatusKpi1 = idxOf(["STATUS KPI"]);
        const iOleh = idxOf(["DIBERIKAN OLEH"]);
        const iResit = idxOf(["NO RESIT", "RESIT"]);
        const iTarikh = headers.findIndex((h) => h === "TARIKH");
        const iDaftar = idxOf(["NO. DAFTAR", "NO DAFTAR"]);
        const iIc = idxOf(["KAD PENGENALAN", "NO IC", "IC"]);
        const iUmur = idxOf(["UMUR"]);
        const iYearRef = idxOf(["SETIAP TAHUN", "TAHUN RUJUKAN"]);
        const iNama = idxOf(["NAMA"]);
        const iDiag = idxOf(["DIAGNOSIS"]);
        const iAlamat = idxOf(["ALAMAT"]);
        const iTel = idxOf(["TEL"]);
        const iDiv = idxOf(["DIVISION"]);
        const iStatus = headers.findIndex((h) => h === "STATUS");
        const iKat = idxOf(["KATEGORI"]);
        const iTerapis = idxOf(["TERAPIS"]);
        const iTca = idxOf(["TCA"]);
        const iCatatan = idxOf(["CATATAN"]);
        const iBulan = idxOf(["BULAN"]);
        const iTahun = headers.findIndex((h) => h === "TAHUN");

        let imported = 0;
        for (let r = 1; r < rows.length; r++) {
          const cols = rows[r];
          const nama = iNama >= 0 ? (cols[iNama] || "").trim().toUpperCase() : "";
          const rawIc = iIc >= 0 ? (cols[iIc] || "").trim() : "";
          if (!nama && !rawIc) continue;

          const normIc = normalizeIC(rawIc || nama);
          const parsed = parseMalaysianIC(normIc);
          const rec = {
            id: generateId("rec"),
            tarikhTerima: iTerima >= 0 ? flexDateToISO(cols[iTerima]) : "",
            tarikhTemujanji: iTemujanji >= 0 ? flexDateToISO(cols[iTemujanji]) : "",
            masaTemujanji: "09:00",
            kpi: iKpi >= 0 ? (cols[iKpi] || "").trim() : "",
            statusKpi1: iStatusKpi1 >= 0 ? (cols[iStatusKpi1] || "").trim() : "",
            statusKpi2: "",
            temujanjiOleh: iOleh >= 0 ? (cols[iOleh] || "").trim() : "",
            noResit: iResit >= 0 ? (cols[iResit] || "").trim() : "",
            tarikh: iTarikh >= 0 ? flexDateToISO(cols[iTarikh]) : "",
            noDaftar: iDaftar >= 0 ? (cols[iDaftar] || "").trim() : "",
            ic: formatIC(normIc),
            normIc,
            umur: iUmur >= 0 && cols[iUmur] ? cols[iUmur].trim() : (parsed.valid ? parsed.age : ""),
            yearRef: iYearRef >= 0 ? (cols[iYearRef] || "").trim() : state.settings.globalYear,
            nama: nama || "TANPA NAMA",
            diagnosis: iDiag >= 0 ? (cols[iDiag] || "").trim() : "",
            alamat: iAlamat >= 0 ? (cols[iAlamat] || "").trim() : "",
            noTel: iTel >= 0 ? (cols[iTel] || "").trim() : "",
            division: iDiv >= 0 ? (cols[iDiv] || "").trim() : "",
            status: iStatus >= 0 ? (cols[iStatus] || "").trim() : "",
            kategori: iKat >= 0 ? (cols[iKat] || "").trim() : "",
            terapis: iTerapis >= 0 ? (cols[iTerapis] || "").trim() : "",
            tcaBaru: iTca >= 0 ? flexDateToISO(cols[iTca]) : "",
            tcaMasa: "09:00",
            catatan: iCatatan >= 0 ? (cols[iCatatan] || "").trim() : "",
            bulan: iBulan >= 0 ? (cols[iBulan] || "").trim() : "",
            tahun: iTahun >= 0 ? (cols[iTahun] || "").trim() : state.settings.globalYear
          };
          state.records.push(rec);
          upsertPatientMaster(rec);
          syncRecordAppointments(rec);
          imported++;
        }

        saveState();
        renderSpreadsheet();
        renderDailyView();
        renderPatientDirectory();
        showToast(`${imported} rekod berjaya diimport dari CSV!`, "success");
      };
      reader.readAsText(file);
      e.target.value = "";
    });

    document.getElementById("resetAllDataBtn").addEventListener("click", () => {
      if (!confirm("AMARAN: Semua rekod pesakit, temujanji dan direktori IC akan dipadam. Teruskan?")) return;
      state.isSample = false;
      state.patients = {};
      state.records = [];
      state.appointments = [];
      saveState();
      renderDailyView();
      renderSpreadsheet();
      renderPatientDirectory();
      showToast("Semua data telah dipadam.", "success");
    });

    // TCA Modal Events
    document.getElementById("closeTcaModal").addEventListener("click", closeTcaModal);
    document.getElementById("cancelTcaModal").addEventListener("click", closeTcaModal);
    document.getElementById("tcaModalForm").addEventListener("submit", (e) => {
      e.preventDefault();
      const sourceId = document.getElementById("tcaSourceApptId").value;
      const src = state.appointments.find((a) => a.id === sourceId);
      if (!src) return;
      const newDate = document.getElementById("tcaModalDate").value;
      const newTime = document.getElementById("tcaModalTime").value || "09:00";
      const newTerapis = document.getElementById("tcaModalTerapis").value || src.terapis;
      const newCatatan = document.getElementById("tcaModalCatatan").value.trim();

      state.appointments.push({
        id: generateId("appt"),
        ic: src.ic,
        normIc: src.normIc,
        nama: src.nama,
        umur: src.umur,
        noTel: src.noTel,
        diagnosis: src.diagnosis,
        division: src.division,
        terapis: newTerapis,
        tarikh: newDate,
        masa: newTime,
        statusKehadiran: "Menunggu",
        catatan: newCatatan || "Susulan TCA Baru",
        sumber: "TCA Baru",
        recordId: src.recordId || ""
      });

      saveState();
      closeTcaModal();
      renderDailyView();
      showToast(`TCA Baru untuk ${src.nama} ditetapkan pada ${formatDateMY(newDate)}.`, "success");
    });
  }

  function autoEvaluateKPI() {
    const terima = document.getElementById("regTarikhTerima").value;
    const temujanji = document.getElementById("regTarikhTemujanji").value;
    if (!terima || !temujanji) return;

    const d1 = new Date(terima);
    const d2 = new Date(temujanji);
    const diffDays = Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
    const statusKpi1 = document.getElementById("regStatusKpi1");
    const statusKpi2 = document.getElementById("regStatusKpi2");
    if (!statusKpi1.value && diffDays >= 0) {
      if (diffDays <= 5) {
        statusKpi1.value = "Capai";
        if (!statusKpi2.value) statusKpi2.value = "Dalam Tempoh";
      } else {
        statusKpi1.value = "Tidak Capai";
      }
    }
  }

  function openTcaModal(appt) {
    document.getElementById("tcaSourceApptId").value = appt.id;
    document.getElementById("tcaPatientBanner").innerHTML =
      `<strong>${escapeHtml(appt.nama)}</strong> &bull; IC: <code>${escapeHtml(appt.ic)}</code>`;
    document.getElementById("tcaModalDate").value = addDaysISO(appt.tarikh || todayISO(), 7);
    document.getElementById("tcaModalTime").value = appt.masa || "09:00";
    document.getElementById("tcaModalTerapis").value = appt.terapis || "";
    document.getElementById("tcaModalCatatan").value = "";
    document.getElementById("tcaModal").hidden = false;
  }

  function closeTcaModal() {
    document.getElementById("tcaModal").hidden = true;
  }

  /* ---------------------------------------------------------
     Bootstrap
     --------------------------------------------------------- */
  function init() {
    syncAllDropdowns();
    updateGlobalCounters();
    fillRegFormDefaults();
    initEvents();
    setSelectedDate(todayISO());
    renderSpreadsheet();
    renderPatientDirectory();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
