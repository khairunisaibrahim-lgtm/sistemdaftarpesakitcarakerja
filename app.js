(function () {
  "use strict";

  const STORAGE_KEY = "ot_sistem_daftar_delta_v1";
  const LEGACY_STORAGE_KEYS = ["ot_sistem_daftar_pesakit_v2", "ot_sistem_daftar_pesakit_v1"];
  const AUTH_ACCOUNTS_KEY = "ot_auth_accounts_v1";
  const AUTH_SESSION_KEY = "ot_auth_session_v1";
  const PAGE_SIZE = 100;

  const MONTHS_MY = [
    "Januari", "Februari", "Mac", "April", "Mei", "Jun",
    "Julai", "Ogos", "September", "Oktober", "November", "Disember"
  ];
  const MONTHS_SHORT = ["Jan", "Feb", "Mac", "Apr", "Mei", "Jun", "Jul", "Ogo", "Sep", "Okt", "Nov", "Dis"];
  const DAYS_MY = ["Ahad", "Isnin", "Selasa", "Rabu", "Khamis", "Jumaat", "Sabtu"];

  const DEFAULT_GSHEET_URL = "https://docs.google.com/spreadsheets/d/1Z8UenuAr1hcN5Ta0kMqQ2-C9C3RbNaSPzZ5WDcFnXmg/edit?usp=sharing";
  const DEFAULT_GSHEET_ID = "1Z8UenuAr1hcN5Ta0kMqQ2-C9C3RbNaSPzZ5WDcFnXmg";

  const DEFAULT_SETTINGS = {
    globalYear: String(new Date().getFullYear()),
    gsheetUrl: DEFAULT_GSHEET_URL,
    gsheetAutoSync: true,
    appsScriptUrl: "",
    terapisList: [
      "ISMALIANA",
      "HAFIDZOH",
      "SABARINA",
      "AMIRAH",
      "HIDAYAH",
      "SHIFA",
      "NISA"
    ],
    divisionList: [
      "SURGICAL",
      "NEURO",
      "ORTHOPAEDIC",
      "PAEDS - EIP (0-3YEARS) / CHILD PHYSICAL",
      "PAEDS - SCHOOL READINESS (4 YEARS TO 6 YEARS)",
      "PAEDS - LEARNING (FROM 7 YEARS OLD)",
      "PSY MENTARI",
      "KLINIK DIABETIC",
      "RETURN TO WORK",
      "KOMUNITI",
      "PSYCHIATRIC",
      "GYNAE",
      "ORTHO-PAEDS",
      "OBESITY MANAGEMENT",
      "BURN",
      "PROGRAM",
      "PREDRIVING",
      "NEONATE",
      "MEDIKAL",
      "PRE DIABETIC PKD",
      "DFU",
      "CARDIAC",
      "HOME / SCHOOL / WORK VISIT",
      "ONCOLOGY",
      "LAIN-LAIN"
    ],
    temujanjiOlehList: [
      "HOSPITAL BALING",
      "KLINIK KESIHATAN",
      "FASILITI LUAR",
      "KERANI KAUNTER",
      "ISMALIANA",
      "HAFIDZOH",
      "SABARINA",
      "AMIRAH",
      "HIDAYAH",
      "SHIFA",
      "NISA"
    ],
    kpiList: [
      "KPI 2 (PESAKIT DALAM)",
      "KPI 3 (PESAKIT LUAR)",
      "AMBIL TARIKH",
      "PRE DIABETIC PKD"
    ],
    statusKpi1List: ["CAPAI", "TAK CAPAI", "TIDAK BERKENAAN", "-"],
    statusKpi2List: ["INCLUDE", "EXCLUDE", "-"],
    statusList: ["KES BARU", "KES ULANGAN", "AKTIF", "SELESAI / DISCAJ", "DNA (TIDAK HADIR)", "TANGGUH"],
    kategoriList: ["PESAKIT LUAR", "PESAKIT DALAM", "AMBIL TARIKH", "PRE DIABETIC PKD"]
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

  function emptyDelta() {
    return {
      clearedBase: false,
      settings: null,
      upsertedPatients: {},
      deletedPatientIcs: [],
      addedRecords: [],
      editedRecords: {},
      deletedRecordIds: [],
      addedAppointments: [],
      editedAppointments: {},
      deletedAppointmentIds: []
    };
  }

  function unpackTable(cols, rows) {
    if (!Array.isArray(cols) || !Array.isArray(rows)) return [];
    const len = cols.length;
    const out = new Array(rows.length);
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const obj = {};
      for (let j = 0; j < len; j++) {
        obj[cols[j]] = row[j] !== undefined && row[j] !== null ? row[j] : "";
      }
      out[i] = obj;
    }
    return out;
  }

  /* ---------------------------------------------------------
     State Load & Delta Persist (Supports 11,000+ Google Sheet rows without localStorage quota overflow)
     --------------------------------------------------------- */
  let delta = emptyDelta();
  let baseRecordIdSet = new Set();
  let baseApptIdSet = new Set();
  let state = loadState();
  let selectedDate = todayISO();
  let calCursor = new Date(); // month displayed in mini calendar
  let sheetPage = 1;
  let dirPage = 1;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        delta = Object.assign(emptyDelta(), JSON.parse(raw));
      } else {
        // Migrate any user-created records from previous localStorage versions
        for (const oldKey of LEGACY_STORAGE_KEYS) {
          const oldRaw = localStorage.getItem(oldKey);
          if (oldRaw) {
            try {
              const old = JSON.parse(oldRaw);
              const demoNormIcs = new Set(["880514105234", "951102016120", "620319085112", "190722100845"]);
              if (Array.isArray(old.records)) {
                delta.addedRecords = old.records.filter((r) => !String(r.id || "").includes("_seed_"));
              }
              if (Array.isArray(old.appointments)) {
                delta.addedAppointments = old.appointments.filter((a) => !String(a.id || "").includes("_seed_"));
              }
              if (old.patients && typeof old.patients === "object") {
                Object.keys(old.patients).forEach((k) => {
                  if (!old.isSample || !demoNormIcs.has(k)) {
                    delta.upsertedPatients[k] = old.patients[k];
                  }
                });
              }
              if (old.settings) delta.settings = old.settings;
            } catch (_) {}
            localStorage.removeItem(oldKey);
          }
        }
        saveDelta();
      }
    } catch (err) {
      console.error("Gagal membaca storan delta:", err);
      delta = emptyDelta();
    }

    const base = (!delta.clearedBase && window.GSHEET_IMPORT) ? window.GSHEET_IMPORT : null;
    const patients = {};
    if (base && base.patients) {
      Object.assign(patients, base.patients);
    }
    Object.assign(patients, delta.upsertedPatients || {});
    (delta.deletedPatientIcs || []).forEach((ic) => { delete patients[ic]; });

    const delRecSet = new Set(delta.deletedRecordIds || []);
    const editedRecs = delta.editedRecords || {};
    baseRecordIdSet = new Set();
    let records = [];
    if (base && base.recCols && base.recRows) {
      const baseRecs = unpackTable(base.recCols, base.recRows);
      for (let i = 0; i < baseRecs.length; i++) {
        const r = baseRecs[i];
        baseRecordIdSet.add(r.id);
        if (!delRecSet.has(r.id)) {
          records.push(editedRecs[r.id] ? editedRecs[r.id] : r);
        }
      }
    }
    if (Array.isArray(delta.addedRecords) && delta.addedRecords.length) {
      records = [...delta.addedRecords, ...records];
    }

    const delApptSet = new Set(delta.deletedAppointmentIds || []);
    const editedAppts = delta.editedAppointments || {};
    baseApptIdSet = new Set();
    let appointments = [];
    if (base && base.apptCols && base.apptRows) {
      const baseAppts = unpackTable(base.apptCols, base.apptRows);
      for (let i = 0; i < baseAppts.length; i++) {
        const a = baseAppts[i];
        baseApptIdSet.add(a.id);
        if (!delApptSet.has(a.id)) {
          appointments.push(editedAppts[a.id] ? editedAppts[a.id] : a);
        }
      }
    }
    if (Array.isArray(delta.addedAppointments) && delta.addedAppointments.length) {
      appointments = [...appointments, ...delta.addedAppointments];
    }

    let settingsUpgraded = false;
    if (delta.settings && Array.isArray(delta.settings.terapisList)) {
      const legacyTherapists = ["Pn. Aisyah", "En. Hafiz", "Pn. Nurul", "En. Daniel", "Pn. Mei Ling"];
      const hasLegacyNames = delta.settings.terapisList.some((t) => legacyTherapists.includes(t));
      if (hasLegacyNames) {
        delta.settings.terapisList = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.terapisList));
        delta.settings.divisionList = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.divisionList));
        delta.settings.temujanjiOlehList = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.temujanjiOlehList));
        delta.settings.kpiList = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.kpiList));
        delta.settings.statusKpi1List = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.statusKpi1List));
        delta.settings.statusKpi2List = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.statusKpi2List));
        delta.settings.statusList = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.statusList));
        delta.settings.kategoriList = JSON.parse(JSON.stringify(DEFAULT_SETTINGS.kategoriList));
        settingsUpgraded = true;
      }
      if (delta.settings.terapisList.includes("SITI SABARINA")) {
        delta.settings.terapisList = delta.settings.terapisList.map((t) => (t === "SITI SABARINA" ? "SABARINA" : t));
        settingsUpgraded = true;
      }
      if (Array.isArray(delta.settings.temujanjiOlehList) && delta.settings.temujanjiOlehList.includes("SITI SABARINA")) {
        delta.settings.temujanjiOlehList = delta.settings.temujanjiOlehList.map((t) => (t === "SITI SABARINA" ? "SABARINA" : t));
        settingsUpgraded = true;
      }
    }
    if (settingsUpgraded) {
      saveDelta();
    }

    return {
      settings: Object.assign({}, JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), delta.settings || {}),
      patients,
      records,
      appointments
    };
  }

  function saveDelta() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(delta));
    } catch (err) {
      console.error("Gagal menyimpan perubahan tempatan:", err);
      showToast("Amaran: Storan pelayar penuh. Sila muat turun sandaran JSON/CSV.", "error");
    }
  }

  function saveState() {
    delta.settings = state.settings;
    saveDelta();
    updateGlobalCounters();
  }

  function markPatientSaved(patientObj) {
    if (!patientObj || !patientObj.normIc) return;
    delta.upsertedPatients[patientObj.normIc] = patientObj;
    delta.deletedPatientIcs = (delta.deletedPatientIcs || []).filter((x) => x !== patientObj.normIc);
  }

  function markPatientDeleted(normIc) {
    delete delta.upsertedPatients[normIc];
    if (!delta.deletedPatientIcs.includes(normIc)) {
      delta.deletedPatientIcs.push(normIc);
    }
  }

  function markRecordSaved(rec) {
    if (baseRecordIdSet.has(rec.id)) {
      delta.editedRecords[rec.id] = rec;
    } else {
      const idx = delta.addedRecords.findIndex((r) => r.id === rec.id);
      if (idx >= 0) delta.addedRecords[idx] = rec;
      else delta.addedRecords.unshift(rec);
    }
  }

  function markRecordDeleted(id) {
    if (baseRecordIdSet.has(id)) {
      delete delta.editedRecords[id];
      if (!delta.deletedRecordIds.includes(id)) delta.deletedRecordIds.push(id);
    } else {
      delta.addedRecords = delta.addedRecords.filter((r) => r.id !== id);
    }
  }

  function markApptSaved(appt) {
    if (baseApptIdSet.has(appt.id)) {
      delta.editedAppointments[appt.id] = appt;
    } else {
      const idx = delta.addedAppointments.findIndex((a) => a.id === appt.id);
      if (idx >= 0) delta.addedAppointments[idx] = appt;
      else delta.addedAppointments.push(appt);
    }
  }

  function markApptDeleted(id) {
    if (baseApptIdSet.has(id)) {
      delete delta.editedAppointments[id];
      if (!delta.deletedAppointmentIds.includes(id)) delta.deletedAppointmentIds.push(id);
    } else {
      delta.addedAppointments = delta.addedAppointments.filter((a) => a.id !== id);
    }
  }

  /* ---------------------------------------------------------
     Kod Warna Terapis:
     ISMALIANA = hijau, HAFIDZOH = biru, SABARINA = kuning,
     AMIRAH = purple, HIDAYAH = merah
     --------------------------------------------------------- */
  function getTherapistColorKey(name) {
    const u = String(name || "").trim().toUpperCase();
    if (!u) return "";
    if (u.includes("ISMALIANA")) return "hijau";
    if (u.includes("HAFIDZOH")) return "biru";
    if (u.includes("SABARINA")) return "kuning";
    if (u.includes("AMIRAH")) return "purple";
    if (u.includes("HIDAYAH")) return "merah";
    return "";
  }

  function normalizeTerapisDisplay(name) {
    const raw = String(name || "").trim();
    if (!raw) return "";
    if (raw.toUpperCase() === "SITI SABARINA") return "SABARINA";
    return raw;
  }

  function matchesTerapisFilter(recordVal, filterVal) {
    if (!filterVal) return true;
    const a = normalizeTerapisDisplay(recordVal).toUpperCase();
    const b = normalizeTerapisDisplay(filterVal).toUpperCase();
    return a === b;
  }

  function renderTerapisBadge(name) {
    const disp = normalizeTerapisDisplay(name);
    if (!disp) return "-";
    const colorKey = getTherapistColorKey(disp);
    const cls = colorKey ? `terapis-badge terapis--${colorKey}` : "terapis-badge";
    return `<span class="${cls}">${colorKey ? `<i class="terapis-dot"></i>` : ""}${escapeHtml(disp)}</span>`;
  }

  /* ---------------------------------------------------------
     Auth, RBAC & Sensitive Data Masking (PDPA Protection)
     --------------------------------------------------------- */
  let currentSession = null;
  let maskPreviewMode = false;

  function isSuperAdmin() {
    return Boolean(currentSession && currentSession.role === "superadmin");
  }

  function isSuperAdminView() {
    return isSuperAdmin() && !maskPreviewMode;
  }

  function loadAuthAccounts() {
    try {
      const raw = localStorage.getItem(AUTH_ACCOUNTS_KEY);
      if (raw) {
        const list = JSON.parse(raw);
        if (Array.isArray(list)) return list;
      }
    } catch (_) {}
    return [];
  }

  function saveAuthAccounts(list) {
    localStorage.setItem(AUTH_ACCOUNTS_KEY, JSON.stringify(list));
  }

  function loadAuthSession() {
    try {
      const raw = sessionStorage.getItem(AUTH_SESSION_KEY) || localStorage.getItem(AUTH_SESSION_KEY);
      if (raw) return JSON.parse(raw);
    } catch (_) {}
    return null;
  }

  function saveAuthSession(sess) {
    currentSession = sess;
    if (sess) {
      sessionStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(sess));
      localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(sess));
    } else {
      sessionStorage.removeItem(AUTH_SESSION_KEY);
      localStorage.removeItem(AUTH_SESSION_KEY);
    }
  }

  function sha256Fallback(str) {
    // Pure-JS SHA-256 fallback when crypto.subtle is unavailable (e.g. file://)
    function rightRotate(v, amount) { return (v >>> amount) | (v << (32 - amount)); }
    const mathPow = Math.pow;
    const maxWord = mathPow(2, 32);
    let result = "";
    const words = [];
    const asciiBitLength = str.length * 8;
    const hash = [];
    const k = [];
    let primeCounter = 0;
    const isComposite = {};
    for (let candidate = 2; primeCounter < 64; candidate++) {
      if (!isComposite[candidate]) {
        for (let i = 0; i < 313; i += candidate) isComposite[i] = candidate;
        hash[primeCounter] = (mathPow(candidate, 0.5) * maxWord) | 0;
        k[primeCounter++] = (mathPow(candidate, 1 / 3) * maxWord) | 0;
      }
    }
    str += "\x80";
    while ((str.length % 64) - 56) str += "\x00";
    for (let i = 0; i < str.length; i++) {
      const j = str.charCodeAt(i);
      words[i >> 2] |= j << (((3 - i) % 4) * 8);
    }
    words[words.length] = (asciiBitLength / maxWord) | 0;
    words[words.length] = asciiBitLength;
    for (let j = 0; j < words.length;) {
      const w = words.slice(j, (j += 16));
      const oldHash = hash.slice(0);
      for (let i = 0; i < 64; i++) {
        const w15 = w[i - 15];
        const w2 = w[i - 2];
        const a = hash[0];
        const e = hash[4];
        const temp1 =
          hash[7] +
          (rightRotate(e, 6) ^ rightRotate(e, 11) ^ rightRotate(e, 25)) +
          ((e & hash[5]) ^ (~e & hash[6])) +
          k[i] +
          (w[i] = i < 16 ? w[i] : (w[i - 16] + (rightRotate(w15, 7) ^ rightRotate(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rightRotate(w2, 17) ^ rightRotate(w2, 19) ^ (w2 >>> 10))) | 0);
        const temp2 =
          (rightRotate(a, 2) ^ rightRotate(a, 13) ^ rightRotate(a, 22)) +
          ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash.unshift((temp1 + temp2) | 0);
        hash[4] = (hash[4] + temp1) | 0;
        hash.pop();
      }
      for (let i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (let i = 0; i < 8; i++) {
      for (let j = 3; j + 1; j--) {
        const b = (hash[i] >> (j * 8)) & 255;
        result += (b < 16 ? "0" : "") + b.toString(16);
      }
    }
    return result;
  }

  async function hashPassword(password, salt) {
    const input = unescape(encodeURIComponent(`${salt}:${password}`));
    if (window.crypto && window.crypto.subtle && typeof TextEncoder !== "undefined") {
      try {
        const buf = new TextEncoder().encode(`${salt}:${password}`);
        const digest = await window.crypto.subtle.digest("SHA-256", buf);
        return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
      } catch (_) {}
    }
    return sha256Fallback(input);
  }

  /* Masking functions applied whenever !isSuperAdminView() */
  function maskIC(ic) {
    const raw = String(ic || "").trim();
    if (!raw) return "-";
    if (isSuperAdminView()) return raw;
    const norm = normalizeIC(raw);
    if (norm.length >= 6) {
      return `******-**-${norm.slice(-4)}`;
    }
    return "****" + raw.slice(-2);
  }

  function maskName(name) {
    const raw = String(name || "").trim();
    if (!raw) return "-";
    if (isSuperAdminView()) return raw;
    return raw
      .split(/\s+/)
      .map((w) => {
        if (w.length <= 2) return w[0] + "*".repeat(Math.max(1, w.length - 1));
        return w.slice(0, 2) + "*".repeat(Math.min(6, w.length - 2));
      })
      .join(" ");
  }

  function maskPhone(tel) {
    const raw = String(tel || "").trim();
    if (!raw) return "-";
    if (isSuperAdminView()) return raw;
    const digits = raw.replace(/\D/g, "");
    if (digits.length >= 6) {
      return `${digits.slice(0, 3)}-****${digits.slice(-3)}`;
    }
    return "***-****";
  }

  function maskAddress(addr) {
    const raw = String(addr || "").trim();
    if (!raw) return "-";
    if (isSuperAdminView()) return raw;
    return "[ALAMAT DILINDUNGI]";
  }

  function maskClinical(text, label = "DATA KLINIKAL DILINDUNGI") {
    const raw = String(text || "").trim();
    if (!raw) return "-";
    if (isSuperAdminView()) return raw;
    return `[${label}]`;
  }

  function isMaskedPlaceholder(val) {
    const s = String(val || "");
    return s.includes("***") || s.includes("[ALAMAT DILINDUNGI]") || s.includes("[DATA KLINIKAL DILINDUNGI]") || s.includes("[DIAGNOSIS DILINDUNGI]") || s.includes("[CATATAN DILINDUNGI]");
  }

  function applyRolePermissionsUI() {
    const fullAccess = isSuperAdminView();
    const realAdmin = isSuperAdmin();

    const pill = document.getElementById("roleStatusPill");
    const badge = document.getElementById("roleBadgeText");
    const userLbl = document.getElementById("activeUserLabel");
    const previewBtn = document.getElementById("toggleMaskPreviewBtn");
    const exitPreviewBtn = document.getElementById("exitMaskPreviewBtn");
    const maskBanner = document.getElementById("maskingBanner");
    const roleNameEl = document.getElementById("maskingRoleName");

    if (currentSession) {
      userLbl.textContent = currentSession.fullName || currentSession.username;
      if (realAdmin && !maskPreviewMode) {
        badge.textContent = "SUPER ADMIN";
        badge.className = "role-badge role-badge--admin";
        pill.title = "Akses Penuh Super Admin (Tanpa Masking)";
      } else if (realAdmin && maskPreviewMode) {
        badge.textContent = "PRATONTON MASKING";
        badge.className = "role-badge role-badge--staff";
      } else {
        badge.textContent = "AKSES TERHAD (MASKED)";
        badge.className = "role-badge role-badge--staff";
      }
      previewBtn.hidden = !realAdmin;
      previewBtn.textContent = maskPreviewMode ? "Buka Masking" : "Uji Masking";
    }

    maskBanner.hidden = fullAccess;
    if (!fullAccess && currentSession) {
      roleNameEl.textContent = maskPreviewMode ? "Pratonton Masking (Super Admin)" : `${currentSession.fullName || currentSession.username} (Akaun Terhad)`;
      exitPreviewBtn.hidden = !realAdmin;
    }

    // Restrict Super Admin-only controls
    const adminCol = document.getElementById("adminOnlySettingsCol");
    if (adminCol) {
      adminCol.hidden = !fullAccess;
      const grid = adminCol.closest(".settings-grid");
      if (grid) grid.classList.toggle("is-single-col", !fullAccess);
    }

    const exportBtn = document.getElementById("exportCsvBtn");
    if (exportBtn) exportBtn.hidden = !fullAccess;

    const quickYearBtn = document.getElementById("quickChangeYearBtn");
    if (quickYearBtn) quickYearBtn.hidden = !fullAccess;

    const syncBtn = document.getElementById("syncGsheetBtn");
    if (syncBtn) syncBtn.hidden = !fullAccess;

    const gsheetPill = document.getElementById("gsheetStatusPill");
    if (gsheetPill) gsheetPill.hidden = !fullAccess;

    const printBtn = document.getElementById("printDailyBtn");
    if (printBtn) printBtn.hidden = !fullAccess;
  }

  function renderUserAccountsList() {
    const listEl = document.getElementById("userAccountsList");
    if (!listEl) return;
    const accounts = loadAuthAccounts();
    if (!accounts.length) {
      listEl.innerHTML = `<p class="empty-muted">Tiada akaun didaftarkan.</p>`;
      return;
    }
    listEl.innerHTML = accounts
      .map((acc) => {
        const isMe = currentSession && currentSession.username === acc.username;
        const roleCls = acc.role === "superadmin" ? "role-badge--admin" : "role-badge--staff";
        const roleTxt = acc.role === "superadmin" ? "SUPER ADMIN" : "STAF (MASKED)";
        return `
          <div class="user-item">
            <div>
              <strong>${escapeHtml(acc.fullName)}</strong> (<code>${escapeHtml(acc.username)}</code>)
              <div><span class="role-badge ${roleCls}">${roleTxt}</span> ${isMe ? "<small>(Anda)</small>" : ""}</div>
            </div>
            <div class="btn-group">
              ${!isMe ? `<button type="button" class="btn btn-sm btn-outline" data-user-action="toggleRole" data-user="${escapeHtml(acc.username)}">Tukar Peranan</button>` : ""}
              ${!isMe ? `<button type="button" class="btn btn-sm btn-danger-outline" data-user-action="delete" data-user="${escapeHtml(acc.username)}">&times;</button>` : ""}
            </div>
          </div>`;
      })
      .join("");
  }

  function refreshAuthScreenMode(requestedMode) {
    const accounts = loadAuthAccounts();
    const hasSuperAdmin = accounts.some((a) => a.role === "superadmin");
    const modeTabs = document.getElementById("authModeTabs");
    const notice = document.getElementById("authNotice");
    const loginForm = document.getElementById("authLoginForm");
    const regForm = document.getElementById("authRegisterForm");
    const regBtn = document.getElementById("authRegisterSubmitBtn");

    document.getElementById("authLoginError").hidden = true;
    document.getElementById("authRegisterError").hidden = true;

    if (!hasSuperAdmin) {
      modeTabs.hidden = true;
      loginForm.hidden = true;
      regForm.hidden = false;
      notice.innerHTML = `<strong>Persediaan Keselamatan Pertama:</strong> Daftarkan akaun <strong>Super Admin</strong> utama dahulu. Hanya Super Admin dapat melihat data penuh tanpa masking dan mengurus akaun staf lain.`;
      regBtn.textContent = "Daftar Akaun Super Admin";
      return;
    }

    modeTabs.hidden = false;
    const mode = requestedMode || "login";
    modeTabs.querySelectorAll(".auth-tab").forEach((b) => {
      b.classList.toggle("active", b.dataset.authMode === mode);
    });

    if (mode === "register") {
      loginForm.hidden = true;
      regForm.hidden = false;
      notice.innerHTML = `<strong>Daftar Akaun Staf Baharu:</strong> Akaun staf yang didaftarkan di sini akan mendapat akses terhad dengan <strong>masking data sensitif pesakit</strong> secara automatik.`;
      regBtn.textContent = "Daftar Akaun Staf (Data Bertopeng)";
    } else {
      loginForm.hidden = false;
      regForm.hidden = true;
      notice.innerHTML = `Sila log masuk untuk mengakses sistem. Data pesakit dilindungi dengan <strong>masking automatik</strong> bagi semua akaun selain <strong>Super Admin</strong>.`;
    }
  }

  function showAuthGate() {
    document.getElementById("appShell").hidden = true;
    document.getElementById("authOverlay").hidden = false;
    refreshAuthScreenMode("login");
  }

  function enterAppAfterAuth() {
    document.getElementById("authOverlay").hidden = true;
    document.getElementById("appShell").hidden = false;
    applyRolePermissionsUI();
    renderUserAccountsList();
    syncAllDropdowns();
    updateGlobalCounters();
    fillRegFormDefaults();
    setSelectedDate(todayISO());
    renderSpreadsheet();
    renderPatientDirectory();

    if (state.records.length === 0 && state.appointments.length === 0 && Object.keys(state.patients).length === 0) {
      switchTab("daftar");
    }

    if (isSuperAdmin() && state.settings.gsheetAutoSync !== false) {
      syncGoogleSheet({ full: false, silent: true });
    }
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
  const THERAPIST_COLORS = {
    hijau: { bg: "#dcfce7", fg: "#166534", border: "#22c55e" },
    biru: { bg: "#dbeafe", fg: "#1e40af", border: "#3b82f6" },
    kuning: { bg: "#fef08a", fg: "#713f12", border: "#eab308" },
    purple: { bg: "#f3e8ff", fg: "#6b21a8", border: "#a855f7" },
    merah: { bg: "#fee2e2", fg: "#991b1b", border: "#ef4444" }
  };

  function applyTerapisSelectColor(el) {
    if (!el) return;
    const key = getTherapistColorKey(el.value);
    const pal = key ? THERAPIST_COLORS[key] : null;
    if (pal) {
      el.style.backgroundColor = pal.bg;
      el.style.color = pal.fg;
      el.style.borderColor = pal.border;
      el.style.fontWeight = "700";
    } else {
      el.style.backgroundColor = "";
      el.style.color = "";
      el.style.borderColor = "";
      el.style.fontWeight = "";
    }
  }

  function populateSelect(el, items, includeBlank = false, blankLabel = "-- Pilih --", isTerapisSelect = false) {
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
      if (isTerapisSelect) {
        const key = getTherapistColorKey(val);
        const pal = key ? THERAPIST_COLORS[key] : null;
        if (pal) {
          opt.style.backgroundColor = pal.bg;
          opt.style.color = pal.fg;
          opt.style.fontWeight = "700";
        }
      }
      el.appendChild(opt);
    });
    if (prev && Array.from(el.options).some((o) => o.value === prev)) {
      el.value = prev;
    }
    if (isTerapisSelect) {
      applyTerapisSelectColor(el);
      if (!el.dataset.colorBound) {
        el.dataset.colorBound = "1";
        el.addEventListener("change", () => applyTerapisSelectColor(el));
      }
    }
  }

  function syncAllDropdowns() {
    const s = state.settings;
    // Quick appointment
    populateSelect(document.getElementById("qaTerapis"), s.terapisList, true, "-- Pilih Terapis --", true);
    populateSelect(document.getElementById("qaDivision"), s.divisionList, true, "-- Pilih Division --");
    populateSelect(document.getElementById("dailyTerapisFilter"), s.terapisList, true, "Semua Terapis", true);
    populateSelect(document.getElementById("tcaModalTerapis"), s.terapisList, true, "-- Pilih Terapis --", true);

    // Registration form
    populateSelect(document.getElementById("regKpi"), s.kpiList, true);
    populateSelect(document.getElementById("regStatusKpi1"), s.statusKpi1List, true);
    populateSelect(document.getElementById("regStatusKpi2"), s.statusKpi2List, true);
    populateSelect(document.getElementById("regTemujanjiOleh"), s.temujanjiOlehList, true);
    populateSelect(document.getElementById("regDivision"), s.divisionList, true);
    populateSelect(document.getElementById("regStatus"), s.statusList, true);
    populateSelect(document.getElementById("regKategori"), s.kategoriList, true);
    populateSelect(document.getElementById("regTerapis"), s.terapisList, true, "-- Pilih --", true);
    populateSelect(document.getElementById("regBulan"), MONTHS_SHORT, true);

    const years = [];
    const baseYear = parseInt(s.globalYear, 10) || new Date().getFullYear();
    const minYear = Math.min(2024, baseYear - 2);
    const maxYear = Math.max(baseYear + 2, 2028);
    for (let y = minYear; y <= maxYear; y++) {
      years.push(String(y));
    }
    populateSelect(document.getElementById("regTahun"), years, true);

    // Spreadsheet filters
    populateSelect(document.getElementById("sheetBulanFilter"), MONTHS_SHORT, true, "Semua Bulan");
    populateSelect(document.getElementById("sheetTahunFilter"), years, true, "Semua Tahun");
    populateSelect(document.getElementById("sheetTerapisFilter"), s.terapisList, true, "Semua Terapis", true);
    populateSelect(document.getElementById("sheetDivisionFilter"), s.divisionList, true, "Semua Division");
    populateSelect(document.getElementById("sheetStatusFilter"), s.statusList, true, "Semua Status");

    // Settings form inputs
    document.getElementById("setGlobalYear").value = s.globalYear;
    document.getElementById("setTerapis").value = s.terapisList.join("\n");
    document.getElementById("setDivision").value = s.divisionList.join("\n");
    document.getElementById("setTemujanjiOleh").value = s.temujanjiOlehList.join("\n");
    document.getElementById("setKpi").value = s.kpiList.join("\n");
    document.getElementById("activeGlobalYearBadge").textContent = s.globalYear;

    // Google Sheet link inputs
    const gUrlEl = document.getElementById("setGsheetUrl");
    const gAutoEl = document.getElementById("setGsheetAutoSync");
    const gScriptEl = document.getElementById("setAppsScriptUrl");
    if (gUrlEl) gUrlEl.value = s.gsheetUrl || DEFAULT_GSHEET_URL;
    if (gAutoEl) gAutoEl.checked = s.gsheetAutoSync !== false;
    if (gScriptEl) gScriptEl.value = s.appsScriptUrl || "";
  }

  function updateGlobalCounters() {
    const today = todayISO();
    const todayCount = state.appointments.filter((a) => a.tarikh === today).length;
    document.getElementById("todayApptCountBadge").textContent = todayCount;
    document.getElementById("totalRecordsBadge").textContent = state.records.length;
    document.getElementById("totalPatientsBadge").textContent = Object.keys(state.patients).length;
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
    // Prevent partial-name/IC enumeration when logged in as masked non-Super Admin account
    if (!isSuperAdminView()) return [];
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
    if (existing.nama && isMaskedPlaceholder(info.nama)) {
      // Never overwrite real patient master data with masked placeholder strings
      return;
    }
    const parsed = parseMalaysianIC(norm);
    state.patients[norm] = {
      ic: formatIC(norm),
      normIc: norm,
      nama: info.nama.trim().toUpperCase(),
      umur: info.umur !== "" && info.umur !== undefined && info.umur !== null
        ? Number(info.umur)
        : (parsed.valid ? parsed.age : existing.umur || ""),
      noTel: info.noTel && !isMaskedPlaceholder(info.noTel) ? info.noTel.trim() : (existing.noTel || ""),
      alamat: info.alamat && !isMaskedPlaceholder(info.alamat) ? info.alamat.trim() : (existing.alamat || ""),
      diagnosis: info.diagnosis && !isMaskedPlaceholder(info.diagnosis) ? info.diagnosis.trim() : (existing.diagnosis || ""),
      division: info.division !== undefined && info.division !== "" ? info.division : (existing.division || ""),
      terapis: info.terapis !== undefined && info.terapis !== "" ? info.terapis : (existing.terapis || ""),
      kategori: info.kategori !== undefined && info.kategori !== "" ? info.kategori : (existing.kategori || "")
    };
    markPatientSaved(state.patients[norm]);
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
      const dispNama = maskName(existing.nama);
      const dispIc = maskIC(existing.ic);
      panel.innerHTML = `
        <div class="detect-result">
          <span class="detect-badge detect-badge--found">&#10003; PESAKIT SEDIA ADA DIKESAN</span>
          <strong>${escapeHtml(dispNama)}</strong>
          <span>IC: ${escapeHtml(dispIc)} &bull; Umur: ${escapeHtml(parsed.valid ? parsed.age : existing.umur)} tahun ${parsed.valid ? "(" + parsed.gender + ")" : ""}</span>
          <span>Rekod terdahulu: ${visitCount} lawatan &bull; ${apptCount} temujanji ${!isSuperAdminView() ? "(Maklumat sensitif ditopengkan)" : ""}</span>
        </div>`;

      if (autoFillFields) {
        if (parsed.valid) icEl.value = parsed.formatted;
        if (isSuperAdminView()) {
          document.getElementById("regNama").value = existing.nama || "";
          document.getElementById("regTel").value = existing.noTel || "";
          document.getElementById("regAlamat").value = existing.alamat || "";
          document.getElementById("regDiagnosis").value = existing.diagnosis || "";
        } else {
          document.getElementById("regNama").value = dispNama;
          document.getElementById("regTel").value = maskPhone(existing.noTel);
          document.getElementById("regAlamat").value = existing.alamat ? "[ALAMAT DILINDUNGI]" : "";
          document.getElementById("regDiagnosis").value = existing.diagnosis ? "[DIAGNOSIS DILINDUNGI]" : "";
        }
        document.getElementById("regUmur").value = parsed.valid ? parsed.age : (existing.umur ?? "");
        document.getElementById("regDivision").value = existing.division || "";
        const regTerEl = document.getElementById("regTerapis");
        regTerEl.value = normalizeTerapisDisplay(existing.terapis);
        applyTerapisSelectColor(regTerEl);
        document.getElementById("regKategori").value = existing.kategori || "";
        if (!document.getElementById("regEditId").value) {
          document.getElementById("regStatus").value = visitCount > 0 ? "KES ULANGAN" : "KES BARU";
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
          document.getElementById("regStatus").value = "KES BARU";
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
        const catTxt = a.catatan ? maskClinical(a.catatan, "CATATAN DILINDUNGI") : "";
        html += `
          <div class="history-item">
            <div class="history-item-top">
              <span>${formatDateMY(a.tarikh)} (${a.masa || "-"})</span>
              <span>${escapeHtml(a.statusKehadiran)}</span>
            </div>
            <div>Terapis: ${renderTerapisBadge(a.terapis)} &bull; ${escapeHtml(a.sumber || "")}</div>
            ${catTxt ? `<div class="empty-muted">${escapeHtml(catTxt)}</div>` : ""}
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
            <div>${escapeHtml(maskClinical(r.diagnosis, "DIAGNOSIS DILINDUNGI"))}</div>
            <div>Terapis: ${renderTerapisBadge(r.terapis)} | TCA: ${formatDateMY(r.tcaBaru)}</div>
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
      const dispNama = maskName(existing.nama);
      statusEl.textContent = `Dikesan: ${dispNama} (${parsed.valid ? parsed.age : existing.umur} thn)`;
      statusEl.className = "ic-status is-found";
      if (parsed.valid) icEl.value = parsed.formatted;
      document.getElementById("qaNama").value = dispNama;
      document.getElementById("qaTel").value = isSuperAdminView() ? (existing.noTel || "") : maskPhone(existing.noTel);
      document.getElementById("qaUmur").value = parsed.valid ? parsed.age : (existing.umur ?? "");
      if (existing.diagnosis) document.getElementById("qaDiagnosis").value = isSuperAdminView() ? existing.diagnosis : "[DIAGNOSIS DILINDUNGI]";
      const qaTerEl = document.getElementById("qaTerapis");
      if (existing.terapis) {
        qaTerEl.value = normalizeTerapisDisplay(existing.terapis);
      }
      applyTerapisSelectColor(qaTerEl);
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
      if (!matchesTerapisFilter(a.terapis, tFilter)) return false;
      if (sFilter && a.statusKehadiran !== sFilter) return false;
      if (q) {
        const hay = isSuperAdminView()
          ? `${a.nama} ${a.ic} ${a.diagnosis} ${a.terapis}`.toLowerCase()
          : `${maskName(a.nama)} ${maskIC(a.ic)} ${a.terapis}`.toLowerCase();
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
          const tColor = getTherapistColorKey(a.terapis);
          const pillColorCls = tColor ? `pill-terapis--${tColor}` : "";
          const tDisp = normalizeTerapisDisplay(a.terapis);
          return `
            <span class="name-pill ${pillColorCls}">
              <span class="name-pill-status ${stClass}"></span>
              <span>${idx + 1}. ${escapeHtml(maskName(a.nama))}</span>
              ${tDisp ? `<span class="terapis-badge terapis--${tColor || "none"}">${escapeHtml(tDisp)}</span>` : ""}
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
          <p>Gunakan borang <em>Tambah Temujanji Pantas</em> di sebelah kiri atau klik butang di bawah untuk mendaftar pesakit/pengguna baru.</p>
          <button type="button" class="btn btn-primary" id="emptyStateRegisterBtn">+ Daftar Pesakit / Pengguna Baru</button>
        </div>`;
      document.getElementById("emptyStateRegisterBtn").addEventListener("click", () => {
        switchTab("daftar");
        document.getElementById("regIc").focus();
      });
      return;
    }

    const attendanceOptions = ["Menunggu", "Hadir", "Sedang Dirawat", "Selesai", "DNA", "Tangguh"];

    listEl.innerHTML = filtered
      .map((a, idx) => {
        const optionsHtml = attendanceOptions
          .map((opt) => `<option value="${opt}" ${a.statusKehadiran === opt ? "selected" : ""}>${opt === "DNA" ? "Tidak Hadir (DNA)" : opt}</option>`)
          .join("");

        const statusSlug = (a.statusKehadiran || "Menunggu").toLowerCase().replace(/\s+/g, "-");
        const tColor = getTherapistColorKey(a.terapis);
        const cardColorCls = tColor ? `card-terapis--${tColor}` : "";
        const fullAccess = isSuperAdminView();
        const catTxt = a.catatan ? maskClinical(a.catatan, "CATATAN DILINDUNGI") : "";
        return `
          <div class="appt-card ${cardColorCls}" data-id="${escapeHtml(a.id)}">
            <div class="appt-time-box">
              <div class="appt-time-val">${escapeHtml(a.masa || "--:--")}</div>
              <div class="appt-seq">Giliran #${idx + 1}</div>
            </div>

            <div>
              <div class="appt-main-title">
                <span class="appt-patient-name">${escapeHtml(maskName(a.nama))}</span>
                <span class="appt-ic-tag">${escapeHtml(maskIC(a.ic))}</span>
                ${a.umur !== "" && a.umur !== undefined ? `<span class="cell-pill">${escapeHtml(a.umur)} thn</span>` : ""}
                ${a.sumber ? `<span class="cell-pill cell-pill--warn">${escapeHtml(a.sumber)}</span>` : ""}
              </div>
              <div class="appt-meta-row">
                <span><strong>Terapis:</strong> ${renderTerapisBadge(a.terapis)}</span>
                <span><strong>Division:</strong> ${escapeHtml(a.division || "-")}</span>
                <span><strong>Diagnosis:</strong> ${escapeHtml(maskClinical(a.diagnosis, "DIAGNOSIS DILINDUNGI"))}</span>
                <span><strong>Tel:</strong> ${escapeHtml(maskPhone(a.noTel))}</span>
              </div>
              ${catTxt ? `<div class="appt-meta-row"><span><strong>Catatan:</strong> ${escapeHtml(catTxt)}</span></div>` : ""}
            </div>

            <div class="appt-actions">
              <select class="status-select st-${escapeHtml(statusSlug)}" data-action="status" data-id="${escapeHtml(a.id)}" aria-label="Status Kehadiran">
                ${optionsHtml}
              </select>
              ${fullAccess ? `<button type="button" class="btn btn-sm btn-outline" data-action="register" data-id="${escapeHtml(a.id)}" title="Buka Borang Daftar Rekod dengan maklumat pesakit ini">Daftar Rekod</button>` : ""}
              <button type="button" class="btn btn-sm btn-outline" data-action="tca" data-id="${escapeHtml(a.id)}" title="Tetapkan Tarikh Temujanji Seterusnya (TCA)">+ TCA</button>
              ${fullAccess ? `<button type="button" class="btn btn-sm btn-ghost" data-action="whatsapp" data-id="${escapeHtml(a.id)}" title="Salin teks peringatan WhatsApp">WA</button>` : ""}
              ${fullAccess ? `<button type="button" class="btn btn-sm btn-danger-outline" data-action="delete" data-id="${escapeHtml(a.id)}" title="Padam temujanji">&times;</button>` : ""}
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
    applyTerapisSelectColor(document.getElementById("regTerapis"));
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
        markApptSaved(existingInitial);
      } else {
        const newAppt = Object.assign({ id: generateId("appt"), statusKehadiran: "Menunggu" }, payload);
        state.appointments.push(newAppt);
        markApptSaved(newAppt);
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
        markApptSaved(existingTca);
      } else {
        const newTca = Object.assign({ id: generateId("appt"), statusKehadiran: "Menunggu" }, payloadTca);
        state.appointments.push(newTca);
        markApptSaved(newTca);
      }
    }
  }

  function loadRecordIntoForm(rec, asRepeatVisit = false) {
    if (!asRepeatVisit && !isSuperAdminView()) {
      showToast("Akses ditolak: Hanya Super Admin boleh menyunting rekod penuh.", "error");
      return;
    }
    resetRegistrationForm();
    const fullAccess = isSuperAdminView();
    if (!asRepeatVisit) {
      document.getElementById("regEditId").value = rec.id;
      document.getElementById("regFormTitle").textContent = `Kemaskini Rekod: ${maskName(rec.nama)}`;
      document.getElementById("submitRegBtn").textContent = "Kemaskini Rekod";
      document.getElementById("cancelEditBtn").hidden = false;
    }

    document.getElementById("regIc").value = fullAccess ? (rec.ic || "") : maskIC(rec.ic);
    document.getElementById("regNama").value = maskName(rec.nama);
    document.getElementById("regUmur").value = rec.umur ?? "";
    document.getElementById("regTel").value = fullAccess ? (rec.noTel || "") : maskPhone(rec.noTel);
    document.getElementById("regDiagnosis").value = fullAccess ? (rec.diagnosis || "") : (rec.diagnosis ? "[DIAGNOSIS DILINDUNGI]" : "");
    document.getElementById("regAlamat").value = fullAccess ? (rec.alamat || "") : (rec.alamat ? "[ALAMAT DILINDUNGI]" : "");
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
    document.getElementById("regStatus").value = asRepeatVisit ? "KES ULANGAN" : (rec.status || "");
    document.getElementById("regKategori").value = rec.kategori || "";
    const regTerEl = document.getElementById("regTerapis");
    regTerEl.value = normalizeTerapisDisplay(rec.terapis);
    applyTerapisSelectColor(regTerEl);

    handleRegIcDetection(false);
    switchTab("daftar");
  }

  function renderPagination(containerId, totalItems, currentPage, onPageChange) {
    const el = document.getElementById(containerId);
    if (!el) return;
    const totalPages = Math.max(1, Math.ceil(totalItems / PAGE_SIZE));
    if (totalItems <= PAGE_SIZE) {
      el.innerHTML = "";
      return;
    }
    const startIdx = (currentPage - 1) * PAGE_SIZE + 1;
    const endIdx = Math.min(totalItems, currentPage * PAGE_SIZE);
    el.innerHTML = `
      <span>Paparan <strong>${startIdx}&ndash;${endIdx}</strong> daripada <strong>${totalItems}</strong></span>
      <div class="btn-group">
        <button type="button" class="btn btn-sm btn-outline" data-page="${currentPage - 1}" ${currentPage <= 1 ? "disabled" : ""}>&lsaquo; Sebelum</button>
        <span>Halaman <strong>${currentPage}</strong> / ${totalPages}</span>
        <button type="button" class="btn btn-sm btn-outline" data-page="${currentPage + 1}" ${currentPage >= totalPages ? "disabled" : ""}>Seterusnya &rsaquo;</button>
      </div>`;
    el.querySelectorAll("button[data-page]").forEach((b) => {
      b.addEventListener("click", () => {
        const p = Number(b.dataset.page);
        if (p >= 1 && p <= totalPages) onPageChange(p);
      });
    });
  }

  /* ---------------------------------------------------------
     Spreadsheet Table View (Cols A - X)
     --------------------------------------------------------- */
  function renderSpreadsheet() {
    const q = document.getElementById("sheetSearchInput").value.trim().toLowerCase();
    const fBulan = document.getElementById("sheetBulanFilter").value.toLowerCase();
    const fTahun = document.getElementById("sheetTahunFilter").value;
    const fTerapis = document.getElementById("sheetTerapisFilter").value.toUpperCase();
    const fDiv = document.getElementById("sheetDivisionFilter").value.toUpperCase();
    const fStatus = document.getElementById("sheetStatusFilter").value.toUpperCase();

    const fullAccess = isSuperAdminView();
    const filtered = state.records.filter((r) => {
      if (fBulan && String(r.bulan || "").trim().toLowerCase() !== fBulan) return false;
      if (fTahun && String(r.tahun || "").trim() !== fTahun) return false;
      if (!matchesTerapisFilter(r.terapis, fTerapis)) return false;
      if (fDiv && String(r.division || "").trim().toUpperCase() !== fDiv) return false;
      if (fStatus && String(r.status || "").trim().toUpperCase() !== fStatus) return false;
      if (q) {
        const hay = fullAccess
          ? `${r.nama} ${r.ic} ${r.normIc} ${r.diagnosis} ${r.noResit} ${r.noDaftar} ${r.catatan}`.toLowerCase()
          : `${maskName(r.nama)} ${maskIC(r.ic)} ${r.noResit} ${r.noDaftar} ${r.division} ${r.terapis}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    document.getElementById("sheetTotalCount").textContent = state.records.length;
    document.getElementById("sheetVisibleCount").textContent = filtered.length;

    const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    if (sheetPage > totalPages) sheetPage = totalPages;
    if (sheetPage < 1) sheetPage = 1;
    const offset = (sheetPage - 1) * PAGE_SIZE;
    const pageSlice = filtered.slice(offset, offset + PAGE_SIZE);

    const tbody = document.getElementById("spreadsheetBody");
    if (!filtered.length) {
      tbody.innerHTML = `<tr><td colspan="26" style="text-align:center; padding: 28px; color: #64748b;">Tiada rekod sepadan dengan tapisan anda.</td></tr>`;
      renderPagination("sheetPagination", 0, 1, () => {});
      return;
    }

    tbody.innerHTML = pageSlice
      .map((r, idx) => {
        const kpiUpper = String(r.statusKpi1 || "").toUpperCase();
        const kpiClass = kpiUpper === "CAPAI" ? "cell-pill--ok" : (kpiUpper.includes("TAK CAPAI") || kpiUpper.includes("TIDAK CAPAI") ? "cell-pill--bad" : "cell-pill--warn");
        const mIc = maskIC(r.ic);
        const mNama = maskName(r.nama);
        const mDiag = maskClinical(r.diagnosis, "DIAGNOSIS DILINDUNGI");
        const mAddr = maskAddress(r.alamat);
        const mTel = maskPhone(r.noTel);
        const mCat = maskClinical(r.catatan, "CATATAN DILINDUNGI");
        return `
          <tr>
            <td class="col-sticky-action">
              <div class="btn-group">
                ${fullAccess ? `<button type="button" class="btn btn-sm btn-outline" data-sheet-action="edit" data-id="${escapeHtml(r.id)}">Ubah</button>` : ""}
                <button type="button" class="btn btn-sm btn-outline" data-sheet-action="repeat" data-id="${escapeHtml(r.id)}" title="Daftar lawatan ulangan untuk pesakit ini">Ulangan</button>
                ${fullAccess ? `<button type="button" class="btn btn-sm btn-danger-outline" data-sheet-action="delete" data-id="${escapeHtml(r.id)}">&times;</button>` : ""}
              </div>
            </td>
            <td>${offset + idx + 1}</td>
            <td>${formatDateMY(r.tarikhTerima)}</td>
            <td>${formatDateMY(r.tarikhTemujanji)}</td>
            <td>${escapeHtml(r.kpi || "-")}</td>
            <td><span class="cell-pill ${kpiClass}">${escapeHtml(r.statusKpi1 || "-")}</span></td>
            <td>${escapeHtml(r.statusKpi2 || "-")}</td>
            <td>${escapeHtml(r.temujanjiOleh || "-")}</td>
            <td>${escapeHtml(r.noResit || "-")}</td>
            <td>${formatDateMY(r.tarikh)}</td>
            <td>${escapeHtml(r.noDaftar || "-")}</td>
            <td><strong class="${fullAccess ? "" : "masked-text"}">${escapeHtml(mIc)}</strong></td>
            <td>${escapeHtml(r.umur !== "" && r.umur !== undefined ? r.umur : "-")}</td>
            <td>${escapeHtml(r.yearRef || "-")}</td>
            <td><strong class="${fullAccess ? "" : "masked-text"}">${escapeHtml(mNama)}</strong></td>
            <td title="${fullAccess ? escapeHtml(r.diagnosis) : ""}">${escapeHtml(mDiag)}</td>
            <td title="${fullAccess ? escapeHtml(r.alamat) : ""}">${escapeHtml(mAddr)}</td>
            <td>${escapeHtml(mTel)}</td>
            <td>${escapeHtml(r.division || "-")}</td>
            <td><span class="cell-pill">${escapeHtml(r.status || "-")}</span></td>
            <td>${escapeHtml(r.kategori || "-")}</td>
            <td>${renderTerapisBadge(r.terapis)}</td>
            <td>${formatDateMY(r.tcaBaru)}</td>
            <td title="${fullAccess ? escapeHtml(r.catatan) : ""}">${escapeHtml(mCat)}</td>
            <td>${r.bulan ? `<span class="cell-pill cell-pill--month">${escapeHtml(r.bulan)}</span>` : "-"}</td>
            <td>${escapeHtml(r.tahun || "-")}</td>
          </tr>`;
      })
      .join("");

    renderPagination("sheetPagination", filtered.length, sheetPage, (p) => {
      sheetPage = p;
      renderSpreadsheet();
    });
  }

  /* ---------------------------------------------------------
     Patient Master Directory View
     --------------------------------------------------------- */
  function renderPatientDirectory() {
    const fullAccess = isSuperAdminView();
    const q = document.getElementById("patientDirSearch").value.trim().toLowerCase();
    const list = Object.values(state.patients).filter((p) => {
      if (!q) return true;
      if (fullAccess) {
        return `${p.nama} ${p.ic} ${p.normIc} ${p.diagnosis} ${p.noTel}`.toLowerCase().includes(q);
      }
      return `${maskName(p.nama)} ${maskIC(p.ic)}`.toLowerCase().includes(q);
    });

    const tbody = document.getElementById("patientDirBody");
    if (!list.length) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; padding: 24px; color:#64748b;">Tiada rekod pesakit disimpan lagi.</td></tr>`;
      renderPagination("patientDirPagination", 0, 1, () => {});
      return;
    }

    const totalPages = Math.max(1, Math.ceil(list.length / PAGE_SIZE));
    if (dirPage > totalPages) dirPage = totalPages;
    if (dirPage < 1) dirPage = 1;
    const offset = (dirPage - 1) * PAGE_SIZE;
    const pageSlice = list.slice(offset, offset + PAGE_SIZE);

    const visibleIcs = new Set(pageSlice.map((p) => p.normIc));
    const visitMap = {};
    for (let i = 0; i < state.records.length; i++) {
      const ni = state.records[i].normIc;
      if (visibleIcs.has(ni)) visitMap[ni] = (visitMap[ni] || 0) + 1;
    }

    tbody.innerHTML = pageSlice
      .map((p) => {
        const visits = visitMap[p.normIc] || 0;
        return `
          <tr>
            <td><code class="${fullAccess ? "" : "masked-text"}">${escapeHtml(maskIC(p.ic))}</code></td>
            <td><strong class="${fullAccess ? "" : "masked-text"}">${escapeHtml(maskName(p.nama))}</strong></td>
            <td>${escapeHtml(p.umur ?? "-")}</td>
            <td>${escapeHtml(maskPhone(p.noTel))}</td>
            <td>${escapeHtml(maskClinical(p.diagnosis, "DIAGNOSIS DILINDUNGI"))}</td>
            <td>${visits}</td>
            <td>
              <div class="btn-group">
                <button type="button" class="btn btn-sm btn-outline" data-dir-action="register" data-ic="${escapeHtml(p.normIc)}">Daftar</button>
                <button type="button" class="btn btn-sm btn-outline" data-dir-action="appt" data-ic="${escapeHtml(p.normIc)}">Temujanji</button>
                ${fullAccess ? `<button type="button" class="btn btn-sm btn-danger-outline" data-dir-action="delete" data-ic="${escapeHtml(p.normIc)}">&times;</button>` : ""}
              </div>
            </td>
          </tr>`;
      })
      .join("");

    renderPagination("patientDirPagination", list.length, dirPage, (p) => {
      dirPage = p;
      renderPatientDirectory();
    });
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
    if (!isSuperAdminView()) {
      showToast("Akses ditolak: Hanya Super Admin boleh mengeksport data penuh.", "error");
      return;
    }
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
      let nama = document.getElementById("qaNama").value.trim().toUpperCase();
      const tarikh = document.getElementById("qaDate").value;
      if (!rawIc || !nama || !tarikh) return;

      const normIc = normalizeIC(rawIc);
      const existingPatient = findPatientByIC(normIc);
      if (existingPatient && isMaskedPlaceholder(nama)) {
        nama = existingPatient.nama;
      }
      const formattedIc = formatIC(normIc);
      const parsed = parseMalaysianIC(normIc);
      const umurInput = document.getElementById("qaUmur").value;
      const umur = umurInput !== "" ? Number(umurInput) : (parsed.valid ? parsed.age : "");

      const rawTel = document.getElementById("qaTel").value.trim();
      const rawDiag = document.getElementById("qaDiagnosis").value.trim();

      const appt = {
        id: generateId("appt"),
        ic: formattedIc,
        normIc,
        nama,
        umur,
        noTel: (existingPatient && isMaskedPlaceholder(rawTel)) ? (existingPatient.noTel || "") : rawTel,
        diagnosis: (existingPatient && isMaskedPlaceholder(rawDiag)) ? (existingPatient.diagnosis || "") : rawDiag,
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
      markApptSaved(appt);
      upsertPatientMaster(appt);
      saveState();
      pushToGoogleSheet("addQuickAppointment", { appointment: appt });

      document.getElementById("quickApptForm").reset();
      applyTerapisSelectColor(document.getElementById("qaTerapis"));
      document.getElementById("qaIcStatus").textContent = "";
      document.getElementById("qaTime").value = "09:00";
      setSelectedDate(tarikh);
      showToast(`Temujanji untuk ${maskName(nama)} pada ${formatDateMY(tarikh)} disimpan!`, "success");
    });

    // Daily Appointment Card Actions (event delegation)
    document.getElementById("dailyAppointmentList").addEventListener("change", (e) => {
      const target = e.target;
      if (target.dataset.action === "status") {
        const appt = state.appointments.find((a) => a.id === target.dataset.id);
        if (appt) {
          appt.statusKehadiran = target.value;
          markApptSaved(appt);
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
        if (!isSuperAdminView()) {
          showToast("Hanya Super Admin boleh memadam temujanji.", "error");
          return;
        }
        if (!confirm(`Padam temujanji untuk ${appt.nama}?`)) return;
        state.appointments = state.appointments.filter((a) => a.id !== appt.id);
        markApptDeleted(appt.id);
        saveState();
        renderDailyView();
        showToast("Temujanji dipadam.");
      } else if (action === "register") {
        if (!isSuperAdminView()) {
          showToast("Akses terhad: Sila guna tab Daftar Pesakit dengan No. IC penuh.", "error");
          return;
        }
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
        showToast(`Maklumat ${maskName(found.nama)} berjaya dikesan!`, "success");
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
      let nama = document.getElementById("regNama").value.trim().toUpperCase();
      if (!rawIc || !nama) return;

      const normIc = normalizeIC(rawIc);
      const existingPatient = findPatientByIC(normIc);
      if (existingPatient && isMaskedPlaceholder(nama)) {
        nama = existingPatient.nama;
      }
      const formattedIc = formatIC(normIc);
      const parsed = parseMalaysianIC(normIc);
      const umurVal = document.getElementById("regUmur").value;
      const editId = document.getElementById("regEditId").value;

      const rawDiag = document.getElementById("regDiagnosis").value.trim();
      const rawAlamat = document.getElementById("regAlamat").value.trim();
      const rawTel = document.getElementById("regTel").value.trim();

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
        diagnosis: (existingPatient && isMaskedPlaceholder(rawDiag)) ? (existingPatient.diagnosis || "") : rawDiag,
        alamat: (existingPatient && isMaskedPlaceholder(rawAlamat)) ? (existingPatient.alamat || "") : rawAlamat,
        noTel: (existingPatient && isMaskedPlaceholder(rawTel)) ? (existingPatient.noTel || "") : rawTel,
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

      markRecordSaved(rec);
      upsertPatientMaster(rec);

      if (document.getElementById("regAutoSyncAppt").checked) {
        syncRecordAppointments(rec);
      }

      saveState();
      if (!editId) {
        pushToGoogleSheet("addRecord", { record: rec });
      }
      resetRegistrationForm();
      renderSpreadsheet();
      renderDailyView();
      showToast(editId ? `Rekod ${maskName(nama)} dikemaskini!` : `Rekod ${maskName(nama)} berjaya didaftarkan!`, "success");
    });

    // Spreadsheet Filters & Actions
    ["sheetSearchInput", "sheetBulanFilter", "sheetTahunFilter", "sheetTerapisFilter", "sheetDivisionFilter", "sheetStatusFilter"]
      .forEach((id) => {
        const el = document.getElementById(id);
        el.addEventListener(el.tagName === "INPUT" ? "input" : "change", () => {
          sheetPage = 1;
          renderSpreadsheet();
        });
      });

    document.getElementById("sheetResetFilterBtn").addEventListener("click", () => {
      document.getElementById("sheetSearchInput").value = "";
      document.getElementById("sheetBulanFilter").value = "";
      document.getElementById("sheetTahunFilter").value = "";
      document.getElementById("sheetTerapisFilter").value = "";
      document.getElementById("sheetDivisionFilter").value = "";
      document.getElementById("sheetStatusFilter").value = "";
      sheetPage = 1;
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
        if (!isSuperAdminView()) {
          showToast("Akses bertopeng: Sila masukkan No. IC pesakit di borang Daftar Pesakit.", "error");
          return;
        }
        loadRecordIntoForm(rec, true);
      } else if (btn.dataset.sheetAction === "delete") {
        if (!isSuperAdminView()) {
          showToast("Hanya Super Admin boleh memadam rekod.", "error");
          return;
        }
        if (!confirm(`Padam rekod ${rec.nama} (${formatDateMY(rec.tarikhTemujanji || rec.tarikh)})?`)) return;
        state.records = state.records.filter((r) => r.id !== rec.id);
        markRecordDeleted(rec.id);
        saveState();
        renderSpreadsheet();
        showToast("Rekod dipadam.");
      }
    });

    // Patient Directory Search & Actions
    document.getElementById("patientDirSearch").addEventListener("input", () => {
      dirPage = 1;
      renderPatientDirectory();
    });
    document.getElementById("patientDirBody").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-dir-action]");
      if (!btn) return;
      const normIc = btn.dataset.ic;
      const p = state.patients[normIc];
      if (!p) return;

      if (btn.dataset.dirAction === "register") {
        if (!isSuperAdminView()) {
          showToast("Akses bertopeng: Masukkan No. IC penuh di borang Daftar Pesakit.", "error");
          return;
        }
        resetRegistrationForm();
        document.getElementById("regIc").value = p.ic;
        handleRegIcDetection(true);
        switchTab("daftar");
      } else if (btn.dataset.dirAction === "appt") {
        if (!isSuperAdminView()) {
          showToast("Akses bertopeng: Masukkan No. IC penuh di borang Temujanji.", "error");
          return;
        }
        switchTab("temujanji");
        document.getElementById("qaIc").value = p.ic;
        handleQuickApptIcDetection();
        document.getElementById("qaDate").focus();
      } else if (btn.dataset.dirAction === "delete") {
        if (!isSuperAdminView()) {
          showToast("Hanya Super Admin boleh memadam direktori IC.", "error");
          return;
        }
        if (!confirm(`Padam ${p.nama} daripada Direktori IC? Rekod sejarah sedia ada tidak dipadam.`)) return;
        delete state.patients[normIc];
        markPatientDeleted(normIc);
        saveState();
        renderPatientDirectory();
        showToast("Pesakit dipadam dari direktori IC.");
      }
    });

    // Google Sheet Link & Sync Events
    document.getElementById("syncGsheetBtn").addEventListener("click", () => {
      syncGoogleSheet({ full: false, silent: false });
    });

    document.getElementById("btnFastSync").addEventListener("click", () => {
      syncGoogleSheet({ full: false, silent: false });
    });

    document.getElementById("btnFullSync").addEventListener("click", () => {
      syncGoogleSheet({ full: true, silent: false });
    });

    document.getElementById("gsheetLinkForm").addEventListener("submit", (e) => {
      e.preventDefault();
      state.settings.gsheetUrl = document.getElementById("setGsheetUrl").value.trim() || DEFAULT_GSHEET_URL;
      state.settings.gsheetAutoSync = document.getElementById("setGsheetAutoSync").checked;
      state.settings.appsScriptUrl = document.getElementById("setAppsScriptUrl").value.trim();
      saveState();
      showToast("Tetapan pautan Google Sheet disimpan!", "success");
      syncGoogleSheet({ full: false, silent: false });
    });

    document.getElementById("copyAppsScriptBtn").addEventListener("click", () => {
      const code = getAppsScriptTemplate();
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(code).then(() => {
          showToast("Kod Google Apps Script berjaya disalin!", "success");
        });
      } else {
        prompt("Salin kod Google Apps Script ini:", code);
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
      if (!isSuperAdminView()) return;
      downloadBlob(JSON.stringify(state, null, 2), `sandaran-daftar-pesakit-${todayISO()}.json`, "application/json");
      showToast("Sandaran JSON dimuat turun.", "success");
    });

    document.getElementById("restoreJsonInput").addEventListener("change", (e) => {
      if (!isSuperAdminView()) return;
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(reader.result);
          if (!parsed || typeof parsed !== "object") throw new Error("Format tidak sah");
          delta = emptyDelta();
          delta.clearedBase = true;
          delta.settings = Object.assign({}, JSON.parse(JSON.stringify(DEFAULT_SETTINGS)), parsed.settings || {});
          delta.upsertedPatients = parsed.patients || {};
          delta.addedRecords = Array.isArray(parsed.records) ? parsed.records : [];
          delta.addedAppointments = Array.isArray(parsed.appointments) ? parsed.appointments : [];
          saveDelta();
          state = loadState();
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
      if (!isSuperAdminView()) return;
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
          state.records.unshift(rec);
          markRecordSaved(rec);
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
      if (!isSuperAdminView()) return;
      if (!confirm("AMARAN: Semua rekod pesakit, temujanji dan direktori IC akan dipadam. Teruskan?")) return;
      delta = emptyDelta();
      delta.clearedBase = true;
      delta.settings = state.settings;
      saveDelta();
      state.patients = {};
      state.records = [];
      state.appointments = [];
      updateGlobalCounters();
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

      const newTcaAppt = {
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
      };
      state.appointments.push(newTcaAppt);
      markApptSaved(newTcaAppt);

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
        statusKpi1.value = "CAPAI";
        if (!statusKpi2.value) statusKpi2.value = "INCLUDE";
      } else {
        statusKpi1.value = "TAK CAPAI";
      }
    }
  }

  function openTcaModal(appt) {
    document.getElementById("tcaSourceApptId").value = appt.id;
    document.getElementById("tcaPatientBanner").innerHTML =
      `<strong>${escapeHtml(maskName(appt.nama))}</strong> &bull; IC: <code>${escapeHtml(maskIC(appt.ic))}</code>`;
    document.getElementById("tcaModalDate").value = addDaysISO(appt.tarikh || todayISO(), 7);
    document.getElementById("tcaModalTime").value = appt.masa || "09:00";
    const tcaTerEl = document.getElementById("tcaModalTerapis");
    tcaTerEl.value = normalizeTerapisDisplay(appt.terapis);
    applyTerapisSelectColor(tcaTerEl);
    document.getElementById("tcaModalCatatan").value = "";
    document.getElementById("tcaModal").hidden = false;
  }

  function closeTcaModal() {
    document.getElementById("tcaModal").hidden = true;
  }

  /* ---------------------------------------------------------
     Live Google Sheet Link (JSONP gviz reader + Apps Script writer)
     --------------------------------------------------------- */
  const MONTH_TAB_NAMES = [
    "JANUARI", "FEBRUARI", "MAC", "APRIL", "MEI", "JUN",
    "JULAI", "OGOS", "SEPTEMBER", "OKTOBER", "NOVEMBER", "DISEMBER"
  ];
  const SHEET_THERAPISTS = ["ISMALIANA", "HAFIDZOH", "SITI SABARINA", "SABARINA", "AMIRAH", "HIDAYAH", "SHIFA", "NISA"];
  const SHEET_IGNORE_RE = /^(REHAT|SMRP|OFF |OFF$|CUTI |KIV CUTI|KURSUS|MEETING|BLOCK|JAMUAN|PSY$|SCHOOL READINESS$|LEARNING$|EIP$|IN-?\s*PATIENT|FOOT CARE|PRA DIABETES|NAMA$|MASA$|ONE TO ONE|PAIRING|HOME\/WORK|SCHOOL VISIT|BIRTHDAY|AUTISME|HARI )/i;

  function extractSheetId(urlOrId) {
    const raw = String(urlOrId || "").trim();
    if (!raw) return DEFAULT_GSHEET_ID;
    const m = raw.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/);
    if (m) return m[1];
    if (/^[a-zA-Z0-9_-]{20,}$/.test(raw)) return raw;
    return DEFAULT_GSHEET_ID;
  }

  function setGsheetStatus(mode, text, metaText) {
    const pill = document.getElementById("gsheetStatusPill");
    const label = document.getElementById("gsheetStatusText");
    const meta = document.getElementById("gsheetSyncMeta");
    if (pill) {
      pill.className = `gsheet-pill ${mode ? "is-" + mode : ""}`;
    }
    if (label && text) label.textContent = text;
    if (meta && metaText) meta.textContent = metaText;
  }

  function fetchGvizSheet(sheetId, sheetName, tqQuery) {
    return new Promise((resolve, reject) => {
      const cbName = "__gviz_cb_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 7);
      const script = document.createElement("script");
      let done = false;

      const timer = setTimeout(() => {
        if (done) return;
        done = true;
        cleanup();
        reject(new Error("Sambungan ke Google Sheet tamat masa."));
      }, 25000);

      function cleanup() {
        clearTimeout(timer);
        try { delete window[cbName]; } catch (_) { window[cbName] = undefined; }
        if (script.parentNode) script.parentNode.removeChild(script);
      }

      window[cbName] = function (resp) {
        if (done) return;
        done = true;
        cleanup();
        if (!resp || resp.status === "error") {
          const msg = (resp && resp.errors && resp.errors[0] && resp.errors[0].detailed_message) || "Ralat membaca Google Sheet";
          reject(new Error(msg));
          return;
        }
        resolve(resp);
      };

      const tqx = `out:json;responseHandler:${cbName}`;
      let url = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(sheetId)}/gviz/tq?tqx=${encodeURIComponent(tqx)}`;
      if (sheetName) url += `&sheet=${encodeURIComponent(sheetName)}`;
      if (tqQuery) url += `&tq=${encodeURIComponent(tqQuery)}`;

      script.src = url;
      script.async = true;
      script.onerror = function () {
        if (done) return;
        done = true;
        cleanup();
        reject(new Error("Gagal menghubungi Google Sheet. Pastikan pautan ditetapkan kepada 'Anyone with the link'."));
      };
      document.head.appendChild(script);
    });
  }

  function gvizCellText(cell) {
    if (!cell || (cell.v === null && cell.f === undefined)) return "";
    if (cell.f !== undefined && cell.f !== null && String(cell.f).trim() !== "") return String(cell.f).trim();
    if (cell.v !== undefined && cell.v !== null) return String(cell.v).trim();
    return "";
  }

  function parseGvizDateCell(cell) {
    if (!cell) return { date: "", time: "" };
    const v = cell.v;
    const f = cell.f ? String(cell.f).trim() : "";

    // Date(yyyy,m,d) or Date(yyyy,m,d,hh,mm,ss) from gviz
    if (typeof v === "string" && v.startsWith("Date(")) {
      const nums = v.slice(5, -1).split(",").map(Number);
      if (nums.length >= 3 && !nums.some(isNaN)) {
        const dt = new Date(nums[0], nums[1], nums[2], nums[3] || 0, nums[4] || 0);
        const date = toISODate(dt);
        const time = (nums.length >= 5 && (nums[3] || nums[4]))
          ? `${String(nums[3]).padStart(2, "0")}:${String(nums[4]).padStart(2, "0")}`
          : "";
        return { date, time };
      }
    }

    // Numeric Excel serial date
    if (typeof v === "number" && v >= 40000 && v <= 55000) {
      const utcMs = Math.round((v - 25569) * 86400 * 1000);
      const dt = new Date(utcMs);
      const date = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
      const frac = v - Math.floor(v);
      const time = frac > 0.001
        ? `${String(dt.getUTCHours()).padStart(2, "0")}:${String(dt.getUTCMinutes()).padStart(2, "0")}`
        : "";
      return { date, time };
    }

    const s = f || (v !== undefined && v !== null ? String(v).trim() : "");
    if (!s) return { date: "", time: "" };

    let timeStr = "";
    const tm = s.match(/(\d{1,2})[\.:](\d{2})\s*(AM|PM|PG|PTG|MLM)?/i);
    if (tm) {
      let hh = parseInt(tm[1], 10);
      const mm = parseInt(tm[2], 10);
      const ap = (tm[3] || "").toUpperCase();
      if ((ap === "PM" || ap === "PTG" || ap === "MLM") && hh < 12) hh += 12;
      else if ((ap === "AM" || ap === "PG") && hh === 12) hh = 0;
      else if (!ap && hh >= 1 && hh <= 7) hh += 12;
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
        timeStr = `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
      }
    }

    const dm = s.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{2,4})/);
    if (dm) {
      const dd = parseInt(dm[1], 10);
      const mo = parseInt(dm[2], 10);
      let yy = parseInt(dm[3], 10);
      if (yy < 100) yy += 2000;
      if (mo >= 1 && mo <= 12 && dd >= 1 && dd <= 31) {
        return { date: `${yy}-${String(mo).padStart(2, "0")}-${String(dd).padStart(2, "0")}`, time: timeStr };
      }
    }
    return { date: "", time: timeStr };
  }

  function parseTimeString(raw) {
    const s = String(raw || "").trim();
    if (!s) return "";
    const m = s.match(/(\d{1,2})[\.:](\d{2})\s*(AM|PM|PG|PTG)?/i);
    if (!m) return "";
    let hh = parseInt(m[1], 10);
    const mm = parseInt(m[2], 10);
    const ap = (m[3] || "").toUpperCase();
    if ((ap === "PM" || ap === "PTG") && hh < 12) hh += 12;
    else if ((ap === "AM" || ap === "PG") && hh === 12) hh = 0;
    else if (!ap && hh >= 1 && hh <= 7) hh += 12;
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
    }
    return "";
  }

  function recordSig(r) {
    return `${r.tarikh || ""}|${r.tarikhTemujanji || ""}|${r.normIc || ""}|${String(r.nama || "").trim().toUpperCase()}|${String(r.division || "").trim().toUpperCase()}`;
  }

  function apptSig(a) {
    return `${a.tarikh || ""}|${a.normIc || ""}|${String(a.nama || "").trim().toUpperCase()}|${a.masa || ""}`;
  }

  function mergeGvizRecords(rows, offsetStart, replaceAll) {
    if (!Array.isArray(rows)) return { addedRecs: 0, addedAppts: 0 };
    const existingRecSigs = new Set(replaceAll ? [] : state.records.map(recordSig));
    const existingApptSigs = new Set(replaceAll ? [] : state.appointments.map(apptSig));
    const newRecs = [];
    const newAppts = [];

    for (let i = 0; i < rows.length; i++) {
      const cells = (rows[i] && rows[i].c) || [];
      const namaRaw = gvizCellText(cells[13]).toUpperCase(); // N
      let icRaw = gvizCellText(cells[10]); // K
      if (!namaRaw && !icRaw) continue;
      if (/^\d+(\.0)?$/.test(namaRaw) || namaRaw === "NAMA") continue;
      if (/^(\d+)\.0$/.test(icRaw)) icRaw = icRaw.replace(/\.0$/, "");

      const normIc = normalizeIC(icRaw);
      const fmtIc = normIc ? formatIC(normIc) : "";
      const parsedIc = parseMalaysianIC(normIc);

      const dTerima = parseGvizDateCell(cells[0]);  // A
      const dTemu = parseGvizDateCell(cells[1]);    // B
      const dTarikh = parseGvizDateCell(cells[8]);  // I
      const dTca = parseGvizDateCell(cells[21]);    // V
      const masaVisit = parseTimeString(gvizCellText(cells[9])); // J

      let umurVal = gvizCellText(cells[11]).replace(/\.0$/, ""); // L
      if (parsedIc.valid) umurVal = parsedIc.age;

      let diagClean = gvizCellText(cells[14]).replace(/\.0$/, ""); // O
      if (diagClean === "0") diagClean = "";
      let alamatClean = gvizCellText(cells[15]).replace(/\.0$/, ""); // P
      if (alamatClean === "0") alamatClean = "";
      let telClean = gvizCellText(cells[16]).replace(/\.0$/, ""); // Q
      if (/^\d{8,10}$/.test(telClean) && !telClean.startsWith("0")) telClean = "0" + telClean;

      let tahunClean = gvizCellText(cells[24]).replace(/\.0$/, ""); // Y
      if (!tahunClean && dTarikh.date) tahunClean = dTarikh.date.slice(0, 4);
      else if (!tahunClean && dTemu.date) tahunClean = dTemu.date.slice(0, 4);

      let bulanClean = gvizCellText(cells[23]); // X
      if (!bulanClean && dTarikh.date) {
        const mo = parseInt(dTarikh.date.slice(5, 7), 10);
        bulanClean = MONTHS_SHORT[mo - 1] || "";
      }

      const rec = {
        id: `gsl_${offsetStart + i}`,
        tarikhTerima: dTerima.date,
        tarikhTemujanji: dTemu.date,
        masaTemujanji: dTemu.time || masaVisit,
        kpi: gvizCellText(cells[2]),
        statusKpi1: gvizCellText(cells[3]),
        statusKpi2: gvizCellText(cells[4]),
        temujanjiOleh: gvizCellText(cells[6]) || gvizCellText(cells[5]),
        noResit: gvizCellText(cells[7]).replace(/\.0$/, ""),
        tarikh: dTarikh.date,
        masa: masaVisit,
        noDaftar: "",
        ic: fmtIc,
        normIc,
        umur: umurVal,
        yearRef: gvizCellText(cells[12]),
        nama: namaRaw,
        diagnosis: diagClean,
        alamat: alamatClean,
        noTel: telClean,
        division: gvizCellText(cells[17]),
        status: gvizCellText(cells[18]),
        kategori: gvizCellText(cells[19]),
        terapis: gvizCellText(cells[20]),
        tcaBaru: dTca.date,
        tcaMasa: dTca.time,
        catatan: gvizCellText(cells[22]),
        bulan: bulanClean,
        tahun: tahunClean
      };

      if (normIc && namaRaw) {
        const prev = state.patients[normIc] || {};
        state.patients[normIc] = {
          ic: fmtIc,
          normIc,
          nama: namaRaw,
          umur: umurVal !== "" ? umurVal : (prev.umur || ""),
          noTel: telClean || prev.noTel || "",
          alamat: alamatClean || prev.alamat || "",
          diagnosis: diagClean || prev.diagnosis || "",
          division: rec.division || prev.division || "",
          terapis: rec.terapis || prev.terapis || "",
          kategori: rec.kategori || prev.kategori || ""
        };
      }

      const sig = recordSig(rec);
      if (!existingRecSigs.has(sig)) {
        existingRecSigs.add(sig);
        newRecs.push(rec);
      }

      if (dTemu.date && namaRaw) {
        const aObj = {
          id: `gslt_${offsetStart + i}`,
          ic: fmtIc,
          normIc,
          nama: namaRaw,
          umur: umurVal,
          noTel: telClean,
          diagnosis: diagClean,
          division: rec.division,
          terapis: rec.terapis,
          tarikh: dTemu.date,
          masa: dTemu.time || "09:00",
          statusKehadiran: dTarikh.date ? "Hadir" : "Menunggu",
          catatan: rec.catatan,
          sumber: "Temujanji (Live)",
          recordId: rec.id
        };
        const aSig = apptSig(aObj);
        if (!existingApptSigs.has(aSig)) {
          existingApptSigs.add(aSig);
          newAppts.push(aObj);
        }
      }

      if (dTca.date && namaRaw) {
        const tObj = {
          id: `gsltca_${offsetStart + i}`,
          ic: fmtIc,
          normIc,
          nama: namaRaw,
          umur: umurVal,
          noTel: telClean,
          diagnosis: diagClean,
          division: rec.division,
          terapis: rec.terapis,
          tarikh: dTca.date,
          masa: dTca.time || "09:00",
          statusKehadiran: "Menunggu",
          catatan: rec.catatan,
          sumber: "TCA Baru (Live)",
          recordId: rec.id
        };
        const tSig = apptSig(tObj);
        if (!existingApptSigs.has(tSig)) {
          existingApptSigs.add(tSig);
          newAppts.push(tObj);
        }
      }
    }

    if (replaceAll) {
      newRecs.reverse();
      state.records = [...(delta.addedRecords || []), ...newRecs];
      state.appointments = [...newAppts, ...(delta.addedAppointments || [])];
    } else if (newRecs.length || newAppts.length) {
      newRecs.reverse();
      state.records = [...newRecs, ...state.records];
      state.appointments = [...state.appointments, ...newAppts];
    }
    return { addedRecs: newRecs.length, addedAppts: newAppts.length };
  }

  function mergeGvizMonthlyTab(sheetName, rows) {
    if (!Array.isArray(rows)) return 0;
    const nameToPatient = {};
    Object.values(state.patients).forEach((p) => {
      const key = String(p.nama || "").replace(/\s+/g, " ").trim().toUpperCase();
      if (key && !nameToPatient[key]) nameToPatient[key] = p;
    });

    const existingApptSigs = new Set(state.appointments.map(apptSig));
    const defaultSlots = { 2: "08:00", 3: "09:00", 4: "10:00", 5: "11:00", 6: "12:00", 7: "13:00", 8: "14:00", 9: "15:00", 10: "16:00" };
    let slotMap = Object.assign({}, defaultSlots);
    let curDate = "";
    let curDivision = "";
    let curTherapist = "";
    let added = 0;

    for (let r = 0; r < rows.length; r++) {
      const cells = (rows[r] && rows[r].c) || [];
      const bTxt = gvizCellText(cells[1]);
      const cTxt = gvizCellText(cells[2]);
      const dateCand = bTxt || cTxt;

      if (/^\d{1,2}\/\d{1,2}\/\d{4}\s*\(/.test(dateCand)) {
        const pd = parseGvizDateCell({ v: dateCand });
        if (pd.date) {
          curDate = pd.date;
          curDivision = "";
          curTherapist = "";
        }
        continue;
      }
      if (!curDate) continue;

      // Time header row
      let isTimeHeader = false;
      for (let k = 0; k < Math.min(cells.length, 14); k++) {
        if (/8\.00AM/i.test(gvizCellText(cells[k]))) { isTimeHeader = true; break; }
      }
      if (isTimeHeader) {
        const nm = {};
        for (let k = 0; k < Math.min(cells.length, 14); k++) {
          const t = parseTimeString(gvizCellText(cells[k]));
          if (t) nm[k] = t;
        }
        if (Object.keys(nm).length) slotMap = nm;
        continue;
      }

      if (/^DIVISION\s*:/i.test(bTxt)) {
        curDivision = bTxt.replace(/^DIVISION\s*:\s*/i, "").trim();
        continue;
      }

      const bUp = bTxt.toUpperCase().trim();
      if (SHEET_THERAPISTS.includes(bUp)) {
        curTherapist = bUp;
      } else if (bUp === "SCHOOL READINESS" || bUp === "LEARNING" || bUp === "EIP") {
        curDivision = bUp;
        continue;
      }

      Object.keys(slotMap).forEach((colIdxStr) => {
        const colIdx = Number(colIdxStr);
        const raw = gvizCellText(cells[colIdx]).replace(/\s+/g, " ").trim();
        if (raw.length < 3) return;
        const up = raw.toUpperCase();
        if (SHEET_IGNORE_RE.test(up) || /^[\d\.\/\-]+$/.test(up)) return;

        let cleanName = up.replace(/^N\/C\s+/i, "");
        let note = "";
        const mNote = cleanName.match(/^(.+?)\s*-\s*(.+)$/);
        if (mNote) {
          cleanName = mNote[1].trim();
          note = mNote[2].trim();
        }
        cleanName = cleanName.replace(/\s+/g, " ").trim();
        if (cleanName.length < 3) return;

        const pInfo = nameToPatient[cleanName];
        const appt = {
          id: `gslm_${sheetName}_${r}_${colIdx}`,
          ic: pInfo ? pInfo.ic : "",
          normIc: pInfo ? pInfo.normIc : "",
          nama: cleanName,
          umur: pInfo ? pInfo.umur : "",
          noTel: pInfo ? pInfo.noTel : "",
          diagnosis: pInfo ? pInfo.diagnosis : "",
          division: curDivision,
          terapis: curTherapist,
          tarikh: curDate,
          masa: slotMap[colIdx],
          statusKehadiran: "Menunggu",
          catatan: note,
          sumber: `Jadual ${sheetName}`,
          recordId: ""
        };
        const sig = apptSig(appt);
        if (!existingApptSigs.has(sig)) {
          existingApptSigs.add(sig);
          state.appointments.push(appt);
          added++;
        }
      });
    }
    return added;
  }

  let isSyncingGsheet = false;
  async function syncGoogleSheet({ full = false, silent = false } = {}) {
    if (isSyncingGsheet) return;
    isSyncingGsheet = true;
    const sheetId = extractSheetId(state.settings.gsheetUrl);
    setGsheetStatus("syncing", "Menyegerak...", "Sedang menarik data terkini daripada Google Sheet...");

    try {
      let addedRecs = 0;
      let addedAppts = 0;
      const colsSelect = "select A,B,C,D,E,F,G,H,I,J,K,L,M,N,O,P,Q,R,S,T,U,V,W,X,Y";

      if (full || sheetId !== DEFAULT_GSHEET_ID) {
        const resp = await fetchGvizSheet(sheetId, "BUKU DAFTAR KEHADIRAN PESAKIT", colsSelect);
        const res = mergeGvizRecords(resp.table.rows || [], 1, true);
        addedRecs = res.addedRecs;
        addedAppts = res.addedAppts;
      } else {
        // Fast incremental tail sync
        const countResp = await fetchGvizSheet(sheetId, "BUKU DAFTAR KEHADIRAN PESAKIT", "select count(N)");
        const totalRows = Number(countResp.table.rows?.[0]?.c?.[0]?.v || 0);
        const offset = Math.max(0, totalRows - 150);
        const tailResp = await fetchGvizSheet(sheetId, "BUKU DAFTAR KEHADIRAN PESAKIT", `${colsSelect} offset ${offset}`);
        const res = mergeGvizRecords(tailResp.table.rows || [], offset, false);
        addedRecs = res.addedRecs;
        addedAppts = res.addedAppts;
      }

      // Also sync active month's schedule tab (based on selectedDate)
      const selMonthIdx = parseInt((selectedDate || todayISO()).split("-")[1], 10) - 1;
      const monthTab = MONTH_TAB_NAMES[selMonthIdx];
      if (monthTab) {
        try {
          const mResp = await fetchGvizSheet(sheetId, monthTab, "select *");
          addedAppts += mergeGvizMonthlyTab(monthTab, mResp.table.rows || []);
        } catch (mErr) {
          console.warn(`Segerak helaian ${monthTab} dilangkau:`, mErr.message);
        }
      }

      updateGlobalCounters();
      renderDailyView();
      renderSpreadsheet();
      renderPatientDirectory();

      const nowTime = new Date().toLocaleTimeString("ms-MY", { hour: "2-digit", minute: "2-digit" });
      setGsheetStatus(
        "synced",
        `Sheet Terhubung (${nowTime})`,
        `Berjaya disegerak jam ${nowTime}. Rekod baharu: +${addedRecs} pendaftaran, +${addedAppts} temujanji.`
      );
      if (!silent) {
        showToast(
          addedRecs || addedAppts
            ? `Google Sheet disegerak (+${addedRecs} rekod, +${addedAppts} temujanji)!`
            : "Google Sheet sudah terkini.",
          "success"
        );
      }
    } catch (err) {
      console.error("Ralat segerak Google Sheet:", err);
      setGsheetStatus("error", "Gagal Segerak", `Ralat: ${err.message}`);
      if (!silent) {
        showToast("Gagal segerak Google Sheet: " + err.message, "error");
      }
    } finally {
      isSyncingGsheet = false;
    }
  }

  function pushToGoogleSheet(action, dataPayload) {
    const url = String(state.settings.appsScriptUrl || "").trim();
    if (!url) return;
    const body = JSON.stringify(Object.assign({ action }, dataPayload));
    fetch(url, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body
    })
      .then(() => {
        showToast("Data turut dihantar ke Google Sheet!", "success");
      })
      .catch((err) => {
        console.warn("Gagal hantar ke Apps Script:", err);
        showToast("Rekod disimpan tempatan, tetapi gagal hantar ke Google Sheet.", "error");
      });
  }

  function getAppsScriptTemplate() {
    return `var TARGET_SHEET_NAME = "BUKU DAFTAR KEHADIRAN PESAKIT";

function doGet(e) {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, message: "Sistem Daftar Pesakit Webhook Aktif" }))
    .setMimeType(ContentService.MimeType.JSON);
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : "{}";
    var data = JSON.parse(raw);
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getSheetByName(TARGET_SHEET_NAME);
    if (!sheet) return jsonResponse({ ok: false, error: "Sheet tidak dijumpai" });

    if (data.action === "addRecord") {
      var r = data.record || {};
      sheet.appendRow([
        fmtDate(r.tarikhTerima), fmtDateTime(r.tarikhTemujanji, r.masaTemujanji),
        r.kpi || "", r.statusKpi1 || "", r.statusKpi2 || "",
        r.temujanjiOleh || "", r.temujanjiOleh || "", r.noResit || "",
        fmtDate(r.tarikh), r.masaTemujanji || "", r.normIc || r.ic || "",
        r.umur !== undefined ? String(r.umur) : "", r.yearRef || "", r.nama || "",
        r.diagnosis || "", r.alamat || "", r.noTel || "", r.division || "",
        r.status || "", r.kategori || "", r.terapis || "", fmtDate(r.tcaBaru),
        r.catatan || "", (r.bulan || "").toLowerCase(), r.tahun || ""
      ]);
      return jsonResponse({ ok: true, row: sheet.getLastRow() });
    }
    if (data.action === "addQuickAppointment") {
      var a = data.appointment || {};
      sheet.appendRow([
        "", fmtDateTime(a.tarikh, a.masa), "AMBIL TARIKH", "", "", "", "", "",
        fmtDate(a.tarikh), a.masa || "", a.normIc || a.ic || "",
        a.umur !== undefined ? String(a.umur) : "", String(new Date().getFullYear()),
        a.nama || "", a.diagnosis || "", "", a.noTel || "", a.division || "",
        "TEMUJANJI", "", a.terapis || "", fmtDate(a.tarikh), a.catatan || "",
        "", (a.tarikh || "").slice(0, 4)
      ]);
      return jsonResponse({ ok: true, row: sheet.getLastRow() });
    }
    return jsonResponse({ ok: false, error: "Tindakan tidak dikenali" });
  } finally {
    lock.releaseLock();
  }
}

function fmtDate(iso) {
  if (!iso || !/^\\d{4}-\\d{2}-\\d{2}$/.test(iso)) return iso || "";
  var p = iso.split("-");
  return p[2] + "/" + p[1] + "/" + p[0];
}
function fmtDateTime(iso, t) {
  var d = fmtDate(iso);
  return d ? (t ? d + " " + t : d) : "";
}
function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}`;
  }

  /* ---------------------------------------------------------
     Auth Events & Bootstrap
     --------------------------------------------------------- */
  function initAuthEvents() {
    document.getElementById("authModeTabs").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-auth-mode]");
      if (!btn) return;
      refreshAuthScreenMode(btn.dataset.authMode);
    });

    document.getElementById("authRegisterForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("authRegisterError");
      errEl.hidden = true;

      const fullName = document.getElementById("regUserFullName").value.trim();
      const username = document.getElementById("regUserUsername").value.trim().toLowerCase();
      const pw1 = document.getElementById("regUserPassword").value;
      const pw2 = document.getElementById("regUserPassword2").value;

      if (!fullName || !username || pw1.length < 4) {
        errEl.textContent = "Sila isi semua medan (kata laluan minimum 4 aksara).";
        errEl.hidden = false;
        return;
      }
      if (pw1 !== pw2) {
        errEl.textContent = "Pengesahan kata laluan tidak sepadan.";
        errEl.hidden = false;
        return;
      }

      const accounts = loadAuthAccounts();
      if (accounts.some((a) => a.username === username)) {
        errEl.textContent = "ID Pengguna ini sudah wujud. Sila pilih ID lain.";
        errEl.hidden = false;
        return;
      }

      const hasSuperAdmin = accounts.some((a) => a.role === "superadmin");
      const role = hasSuperAdmin ? "staff" : "superadmin";
      const salt = generateId("salt");
      const hash = await hashPassword(pw1, salt);

      accounts.push({ username, fullName, role, salt, hash, createdAt: new Date().toISOString() });
      saveAuthAccounts(accounts);
      saveAuthSession({ username, fullName, role });
      maskPreviewMode = false;
      document.getElementById("authRegisterForm").reset();
      enterAppAfterAuth();
      showToast(
        role === "superadmin"
          ? `Akaun Super Admin (${fullName}) berjaya didaftarkan!`
          : `Akaun Staf (${fullName}) didaftarkan dengan mod masking data sensitif.`,
        "success"
      );
    });

    document.getElementById("authLoginForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("authLoginError");
      errEl.hidden = true;

      const username = document.getElementById("loginUsername").value.trim().toLowerCase();
      const pw = document.getElementById("loginPassword").value;
      const accounts = loadAuthAccounts();
      const acc = accounts.find((a) => a.username === username);
      if (!acc) {
        errEl.textContent = "ID Pengguna atau kata laluan tidak sah.";
        errEl.hidden = false;
        return;
      }
      const checkHash = await hashPassword(pw, acc.salt);
      if (checkHash !== acc.hash) {
        errEl.textContent = "ID Pengguna atau kata laluan tidak sah.";
        errEl.hidden = false;
        return;
      }

      saveAuthSession({ username: acc.username, fullName: acc.fullName, role: acc.role });
      maskPreviewMode = false;
      document.getElementById("authLoginForm").reset();
      enterAppAfterAuth();
      showToast(`Selamat datang, ${acc.fullName}!`, "success");
    });

    document.getElementById("logoutBtn").addEventListener("click", () => {
      saveAuthSession(null);
      maskPreviewMode = false;
      showAuthGate();
      showToast("Anda telah log keluar.");
    });

    function toggleMaskPreview() {
      if (!isSuperAdmin()) return;
      maskPreviewMode = !maskPreviewMode;
      applyRolePermissionsUI();
      renderDailyView();
      renderSpreadsheet();
      renderPatientDirectory();
      handleRegIcDetection(false);
      showToast(maskPreviewMode ? "Pratonton Masking (Mod Bukan Super Admin) diaktifkan." : "Kembali ke paparan penuh Super Admin.");
    }

    document.getElementById("toggleMaskPreviewBtn").addEventListener("click", toggleMaskPreview);
    document.getElementById("exitMaskPreviewBtn").addEventListener("click", toggleMaskPreview);

    document.getElementById("createUserForm").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!isSuperAdmin()) return;
      const fullName = document.getElementById("newAccName").value.trim();
      const username = document.getElementById("newAccUsername").value.trim().toLowerCase();
      const pw = document.getElementById("newAccPassword").value;
      const role = document.getElementById("newAccRole").value === "superadmin" ? "superadmin" : "staff";
      if (!fullName || !username || pw.length < 4) return;

      const accounts = loadAuthAccounts();
      if (accounts.some((a) => a.username === username)) {
        showToast("ID Pengguna sudah wujud.", "error");
        return;
      }
      const salt = generateId("salt");
      const hash = await hashPassword(pw, salt);
      accounts.push({ username, fullName, role, salt, hash, createdAt: new Date().toISOString() });
      saveAuthAccounts(accounts);
      document.getElementById("createUserForm").reset();
      renderUserAccountsList();
      showToast(`Akaun ${fullName} (${role === "superadmin" ? "Super Admin" : "Staf Masked"}) dicipta!`, "success");
    });

    document.getElementById("userAccountsList").addEventListener("click", (e) => {
      if (!isSuperAdmin()) return;
      const btn = e.target.closest("button[data-user-action]");
      if (!btn) return;
      const uname = btn.dataset.user;
      const accounts = loadAuthAccounts();
      const idx = accounts.findIndex((a) => a.username === uname);
      if (idx < 0) return;

      if (btn.dataset.userAction === "toggleRole") {
        accounts[idx].role = accounts[idx].role === "superadmin" ? "staff" : "superadmin";
        saveAuthAccounts(accounts);
        renderUserAccountsList();
        showToast(`Peranan ${accounts[idx].fullName} ditukar kepada ${accounts[idx].role === "superadmin" ? "Super Admin" : "Staf (Masked)"}.`);
      } else if (btn.dataset.userAction === "delete") {
        if (!confirm(`Padam akaun ${accounts[idx].fullName}?`)) return;
        accounts.splice(idx, 1);
        saveAuthAccounts(accounts);
        renderUserAccountsList();
        showToast("Akaun pengguna dipadam.");
      }
    });
  }

  function init() {
    initEvents();
    initAuthEvents();

    const accounts = loadAuthAccounts();
    const savedSess = loadAuthSession();
    if (savedSess && accounts.some((a) => a.username === savedSess.username && a.role === savedSess.role)) {
      currentSession = savedSess;
      enterAppAfterAuth();
    } else {
      saveAuthSession(null);
      showAuthGate();
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
