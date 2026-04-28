const pdfParse = require('pdf-parse');

const WEEKDAYS = ['senin', 'selasa', 'rabu', 'kamis', 'jumat', "jum'at", 'sabtu', 'minggu'];
const DAY_LINE_REGEX = /^(SENIN|SELASA|RABU|KAMIS|JUMAT|SABTU|MINGGU),?$/i;
const DATE_ONLY_REGEX = /^\d{2}[\/.-]\d{2}[\/.-]\d{4}$/;
const TIME_ONLY_REGEX = /^\d{2}[.:]\d{2}-\d{2}[.:]\d{2}$/;
const META_LINE_REGEX = /^(\d{2})\s+(\d{2})\s+(\d)(?:\s+(.*))?$/;
const PLACE_START_REGEX = /^(Ruang|Kampus|Prodi|Teater|Auditorium|Lab|Kelas|Gedung|Online|Zoom)\b/i;
const FOOTER_START_REGEX = /^(Mengetahui|Kepala Biro|Akademik dan Kemahasiswaan|Yudianto Putrajaya|Brigadir Jenderal TNI|Bogor,|Kepala Program Studi|Fakultas Teknik|Kolonel Laut)/i;
const HEADER_NOISE_REGEX = /^(JADWAL PERKULIAHAN|PRODI REKAYASA|MINGGU KE-|HARI\/|TANGGAL|WAKTU|MATA KULIAH|TOPIK|TM|SKS DOSEN PENGAJAR TEMPAT KET|KE DARI)/i;

function cleanText(value = '') {
  return String(value)
    .replace(/\u00a0/g, ' ')
    .replace(/[|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizePdfText(text = '') {
  return text
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => cleanText(line))
    .filter(Boolean);
}

function isDayLine(line = '') {
  return DAY_LINE_REGEX.test(line);
}

function isDateOnlyLine(line = '') {
  return DATE_ONLY_REGEX.test(line);
}

function isTimeOnlyLine(line = '') {
  return TIME_ONLY_REGEX.test(line);
}

function isNumberOnly(line = '') {
  return /^\d+$/.test(line);
}

function isFooterLine(line = '') {
  return FOOTER_START_REGEX.test(line);
}

function isHeaderNoise(line = '') {
  return HEADER_NOISE_REGEX.test(line) || isNumberOnly(line);
}

function detectStartOfRow(line) {
  const lower = line.toLowerCase();
  return WEEKDAYS.some((day) => lower.includes(day)) || /\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/.test(line);
}

function parseDate(value) {
  const match = value.match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/);
  if (!match) return '';

  const day = Number(match[1]);
  const month = Number(match[2]);
  let year = Number(match[3]);
  if (year < 100) year += 2000;
  if (!day || !month || !year) return '';
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseTime(value) {
  const match = value.match(/\b(\d{1,2}[.:]\d{2})(?:\s*[-–]\s*(\d{1,2}[.:]\d{2}))?\b/);
  if (!match) return '';
  const start = match[1].replace('.', ':');
  const end = match[2] ? match[2].replace('.', ':') : '';
  return end ? `${start}-${end}` : start;
}

function parseWeekday(value) {
  const lower = value.toLowerCase();
  const found = WEEKDAYS.find((day) => lower.includes(day));
  if (!found) return '';
  if (found === "jum'at") return 'Jumat';
  return found.charAt(0).toUpperCase() + found.slice(1);
}

function parseSks(value) {
  const labeled = value.match(/\b(\d{1,2})\s*sks\b/i);
  if (labeled) return labeled[1];

  const creditNearSubject = value.match(/\b(\d{1,2})\b(?=\s+(?:dr|drs|prof|ir|apt|m\.|s\.|lab|ruang|kelas|gedung|online|zoom)\b)/i);
  return creditNearSubject ? creditNearSubject[1] : '';
}

function parseDosen(value) {
  const explicit = value.match(/\bdosen[:\s]+(.+?)(?=\s+(?:tempat|ruang|ruangan|kelas|lab|gedung|online|zoom)\b|$)/i);
  if (explicit) {
    return cleanText(explicit[1]);
  }

  const titled = value.match(/\b(?:Prof\.?|Dr\.?|Drs\.?|Ir\.?)\s+[A-Za-z.,\s]+/);
  if (titled) {
    return cleanText(titled[0]);
  }

  const suffix = value.match(/\b[A-Z][A-Za-z'.\s]+,\s*(?:S\.T\.?|S\.Kom\.?|M\.T\.?|M\.Kom\.?|M\.Pd\.?|M\.Si\.?|Ph\.D\.?)\b/);
  return suffix ? cleanText(suffix[0]) : '';
}

function parseTempat(value) {
  const explicit = value.match(/\b(?:tempat|ruang|ruangan|kelas|lab|gedung|online|zoom)[:\s-]+(.+)$/i);
  if (explicit) {
    return cleanText(explicit[1]);
  }

  const keyword = value.match(/\b(?:Lab(?:oratorium)?\s+\S.+|Ruang(?:an)?\s+\S.+|Kelas\s+\S.+|Gedung\s+\S.+|Zoom\s+\S.+|Online)\b/i);
  return keyword ? cleanText(keyword[0]) : '';
}

function cleanupSubject(raw, partsToRemove) {
  let value = raw;
  for (const part of partsToRemove) {
    if (!part) continue;
    value = value.replace(part, ' ');
  }

  return cleanText(
    value
      .replace(/\b\d{1,2}\s*sks\b/gi, ' ')
      .replace(/\b(?:hari|tanggal|jam|waktu|mata kuliah|mk|dosen|tempat|ruang|ruangan)\b[:\s-]*/gi, ' ')
  );
}

function parseScheduleLine(line) {
  const hari = parseWeekday(line);
  const dateMatch = line.match(/\b\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}\b/);
  const timeMatch = line.match(/\b\d{1,2}[.:]\d{2}(?:\s*[-–]\s*\d{1,2}[.:]\d{2})?\b/);
  const tanggal = parseDate(line);
  const jam = parseTime(line);
  const sks = parseSks(line);
  const dosen = parseDosen(line);
  const tempat = parseTempat(line);
  const mataKuliah = cleanupSubject(line, [
    hari,
    dateMatch?.[0],
    timeMatch?.[0],
    dosen,
    tempat
  ]);

  let score = 0;
  if (hari) score += 1;
  if (tanggal) score += 1;
  if (jam) score += 1;
  if (mataKuliah) score += 1;

  return {
    hari,
    tanggal,
    jam,
    mata_kuliah: mataKuliah,
    sks,
    dosen,
    tempat,
    confidence: score / 4,
    raw_line: line
  };
}

function dedupeRows(rows) {
  const seen = new Set();
  return rows.filter((row) => {
    const key = [
      row.hari,
      row.tanggal,
      row.jam,
      row.mata_kuliah,
      row.sks,
      row.dosen,
      row.tempat
    ].join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function looksUppercase(line = '') {
  const letters = line.replace(/[^A-Za-z]/g, '');
  return Boolean(letters) && letters === letters.toUpperCase();
}

function buildMataKuliah(lines = []) {
  if (!lines.length) return '';

  const subjectLines = [];
  const topicLines = [];

  for (const line of lines) {
    if (!subjectLines.length || (looksUppercase(line) && topicLines.length === 0)) {
      subjectLines.push(line);
    } else {
      topicLines.push(line);
    }
  }

  const subject = cleanText(subjectLines.join(' '));
  const topic = cleanText(topicLines.join(' '));
  return topic ? `${subject} - ${topic}` : subject;
}

function parseWeeklySchedule(lines) {
  const rows = [];
  const unmatchedLines = [];
  let index = 0;
  let currentHari = '';
  let currentTanggal = '';

  while (index < lines.length) {
    const line = lines[index];

    if (isHeaderNoise(line)) {
      index += 1;
      continue;
    }

    if (isDayLine(line)) {
      currentHari = parseWeekday(line);
      currentTanggal = isDateOnlyLine(lines[index + 1] || '') ? parseDate(lines[index + 1]) : '';
      index += isDateOnlyLine(lines[index + 1] || '') ? 2 : 1;
      continue;
    }

    if (!isTimeOnlyLine(line)) {
      unmatchedLines.push(line);
      index += 1;
      continue;
    }

    const jam = parseTime(line);
    index += 1;

    const mataKuliahLines = [];
    while (
      index < lines.length &&
      !isDayLine(lines[index]) &&
      !isTimeOnlyLine(lines[index]) &&
      !META_LINE_REGEX.test(lines[index]) &&
      !PLACE_START_REGEX.test(lines[index]) &&
      !isFooterLine(lines[index])
    ) {
      if (!isHeaderNoise(lines[index]) && !isDateOnlyLine(lines[index])) {
        mataKuliahLines.push(lines[index]);
      }
      index += 1;
    }

    let sks = '';
    const dosenLines = [];
    const tempatLines = [];

    if (index < lines.length && META_LINE_REGEX.test(lines[index])) {
      const [, , , parsedSks, trailing] = lines[index].match(META_LINE_REGEX);
      sks = parsedSks || '';
      if (trailing) dosenLines.push(trailing);
      index += 1;
    }

    while (index < lines.length && !isDayLine(lines[index]) && !isTimeOnlyLine(lines[index])) {
      const currentLine = lines[index];

      if (isFooterLine(currentLine)) {
        while (index < lines.length && !isDayLine(lines[index]) && !isTimeOnlyLine(lines[index])) {
          index += 1;
        }
        break;
      }

      if (isNumberOnly(currentLine)) {
        index += 1;
        continue;
      }

      if (PLACE_START_REGEX.test(currentLine) || tempatLines.length > 0) {
        tempatLines.push(currentLine);
        index += 1;
        continue;
      }

      if (!isHeaderNoise(currentLine) && !isDateOnlyLine(currentLine)) {
        dosenLines.push(currentLine);
      }
      index += 1;
    }

    const mata_kuliah = buildMataKuliah(mataKuliahLines);
    if (!mata_kuliah) {
      unmatchedLines.push([line, ...mataKuliahLines, ...dosenLines, ...tempatLines].join(' '));
      continue;
    }

    rows.push({
      hari: currentHari,
      tanggal: currentTanggal,
      jam,
      mata_kuliah,
      sks,
      dosen: cleanText(dosenLines.join(' ')),
      tempat: cleanText(tempatLines.join(' ')),
      confidence: currentHari && currentTanggal && jam ? 1 : 0.75,
      raw_line: [currentHari, currentTanggal, jam, ...mataKuliahLines, ...dosenLines, ...tempatLines]
        .filter(Boolean)
        .join(' | ')
    });
  }

  return {
    rows: dedupeRows(rows),
    unmatchedLines: dedupeRows(unmatchedLines.map((line) => ({ raw: line }))).map((item) => item.raw)
  };
}

function extractRowsFromLines(lines) {
  const hasWeeklyMarkers = lines.some(isDayLine) && lines.some(isDateOnlyLine) && lines.some(isTimeOnlyLine);
  if (hasWeeklyMarkers) {
    return parseWeeklySchedule(lines);
  }

  const merged = [];

  for (const line of lines) {
    if (detectStartOfRow(line) || merged.length === 0) {
      merged.push(line);
    } else {
      merged[merged.length - 1] = `${merged[merged.length - 1]} ${line}`.trim();
    }
  }

  const parsedRows = [];
  const unmatchedLines = [];

  for (const line of merged) {
    const row = parseScheduleLine(line);
    if (row.confidence >= 0.5 && row.mata_kuliah) {
      parsedRows.push(row);
    } else {
      unmatchedLines.push(line);
    }
  }

  return {
    rows: dedupeRows(parsedRows),
    unmatchedLines
  };
}

async function parseJadwalPdf(buffer) {
  const result = await pdfParse(buffer);
  const lines = normalizePdfText(result.text || '');
  return extractRowsFromLines(lines);
}

module.exports = { parseJadwalPdf, extractRowsFromLines };
