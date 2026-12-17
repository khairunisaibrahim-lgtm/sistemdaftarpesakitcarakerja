/**
 * GOOGLE APPS SCRIPT — SAMBUNGAN DUA HALA SISTEM DAFTAR PESAKIT
 * -------------------------------------------------------------------
 * Cara pasang dalam Google Sheet anda:
 * 1. Buka Google Sheet anda -> klik menu "Extensions" -> "Apps Script".
 * 2. Padam semua kod sedia ada, tampal (paste) kod ini, dan klik Save.
 * 3. Klik "Deploy" -> "New deployment" -> pilih jenis "Web app".
 * 4. Tetapkan:
 *    - Execute as: "Me"
 *    - Who has access: "Anyone"
 * 5. Klik "Deploy", salin "Web app URL", dan tampal ke dalam sistem
 *    di tab "Pangkalan Data IC & Tetapan" -> "URL Web App Apps Script".
 */

var TARGET_SHEET_NAME = "BUKU DAFTAR KEHADIRAN PESAKIT";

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
    if (!sheet) {
      return jsonResponse({ ok: false, error: "Sheet tidak dijumpai: " + TARGET_SHEET_NAME });
    }

    if (data.action === "addRecord") {
      var r = data.record || {};
      // Susunan kolum A hingga Y mengikut BUKU DAFTAR KEHADIRAN PESAKIT
      var row = [
        formatDateForSheet(r.tarikhTerima),     // A: TARIKH TERIMA RUJUKAN
        formatDateTimeForSheet(r.tarikhTemujanji, r.masaTemujanji), // B: TARIKH TEMUJANJI
        r.kpi || "",                            // C: KPI
        r.statusKpi1 || "",                     // D: STATUS KPI
        r.statusKpi2 || "",                     // E: JUSTIFIKASI KPI
        r.dirujukOleh || r.temujanjiOleh || "", // F: DIRUJUK OLEH
        r.temujanjiOleh || "",                  // G: TEMUJANJI DI BERIKAN OLEH
        r.noResit || "",                        // H: NO RESIT
        formatDateForSheet(r.tarikh),           // I: TARIKH
        r.masaTemujanji || r.masa || "",        // J: MASA
        r.normIc || r.ic || "",                 // K: NO KAD PENGENALAN
        r.umur !== undefined ? String(r.umur) : "", // L: UMUR
        r.yearRef || "",                        // M: SETIAP TAHUN TUKAR DEKAT SINI
        r.nama || "",                           // N: NAMA
        r.diagnosis || "",                      // O: DIAGNOSIS
        r.alamat || "",                         // P: ALAMAT
        r.noTel || "",                          // Q: NO. TEL
        r.division || "",                       // R: DIVISION
        r.status || "",                         // S: STATUS
        r.kategori || "",                       // T: KATEGORI
        r.terapis || "",                        // U: TERAPIS
        formatDateForSheet(r.tcaBaru),          // V: TCA BARU
        r.catatan || "",                        // W: CATATAN
        (r.bulan || "").toLowerCase(),          // X: bulan
        r.tahun || ""                           // Y: tahun
      ];
      sheet.appendRow(row);
      return jsonResponse({ ok: true, mode: "append", row: sheet.getLastRow() });
    }

    if (data.action === "addQuickAppointment") {
      var a = data.appointment || {};
      var rowA = [
        "",                                     // A
        formatDateTimeForSheet(a.tarikh, a.masa), // B: TARIKH TEMUJANJI
        "AMBIL TARIKH",                         // C: KPI
        "",                                     // D
        "",                                     // E
        "",                                     // F
        "",                                     // G
        "",                                     // H
        formatDateForSheet(a.tarikh),           // I: TARIKH
        a.masa || "",                           // J: MASA
        a.normIc || a.ic || "",                 // K: NO KAD PENGENALAN
        a.umur !== undefined ? String(a.umur) : "", // L: UMUR
        String(new Date().getFullYear()),       // M
        a.nama || "",                           // N: NAMA
        a.diagnosis || "",                      // O: DIAGNOSIS
        "",                                     // P
        a.noTel || "",                          // Q: NO. TEL
        a.division || "",                       // R: DIVISION
        "TEMUJANJI",                            // S: STATUS
        "",                                     // T
        a.terapis || "",                        // U: TERAPIS
        formatDateForSheet(a.tarikh),           // V: TCA BARU
        a.catatan || "",                        // W: CATATAN
        getMonthShortMY(a.tarikh),              // X: bulan
        (a.tarikh || "").slice(0, 4)            // Y: tahun
      ];
      sheet.appendRow(rowA);
      return jsonResponse({ ok: true, mode: "appendAppointment", row: sheet.getLastRow() });
    }

    return jsonResponse({ ok: false, error: "Tindakan tidak dikenali." });
  } catch (err) {
    return jsonResponse({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

function formatDateForSheet(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso || "";
  var p = iso.split("-");
  return p[2] + "/" + p[1] + "/" + p[0];
}

function formatDateTimeForSheet(iso, timeStr) {
  var d = formatDateForSheet(iso);
  if (!d) return "";
  return timeStr ? (d + " " + timeStr) : d;
}

function getMonthShortMY(iso) {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return "";
  var m = parseInt(iso.split("-")[1], 10) - 1;
  var list = ["jan", "feb", "mac", "apr", "mei", "jun", "julai", "ogos", "sep", "okt", "nov", "dis"];
  return list[m] || "";
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
