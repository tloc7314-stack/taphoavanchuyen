const { PDFParse } = require('pdf-parse');

const COMMON_UNITS = [
  'thùng',
  'thung',
  'lốc',
  'loc',
  'hộp',
  'hop',
  'gói',
  'goi',
  'chai',
  'lon',
  'cái',
  'cai',
  'túi',
  'tui',
  'bịch',
  'bich',
  'kg',
  'ký',
  'ky',
  'g',
  'gram',
  'lít',
  'lit',
  'bình',
  'binh',
  'vỉ',
  'vi',
  'cây',
  'cay',
  'bộ',
  'bo',
  'cuộn',
  'cuon',
  'hũ',
  'hu',
  'tuýp',
  'tuyp',
  'lọ',
  'lo',
  'bó',
  'bao',
  'tệp',
  'tep',
  'quyển',
  'quyen',
  'chiếc',
  'chiec',
  'đôi',
  'doi',
  'kiện',
  'kien',
  'két',
  'ket',
  'can',
  'viên',
  'vien',
  'thanh',
  'set',
];

const UNIT_SET = new Set(COMMON_UNITS);

const STOPWORDS_NCC = new Set([
  'cong',
  'ty',
  'tnhh',
  'co',
  'phan',
  'cp',
  'mtv',
  'thuong',
  'mai',
  'dich',
  'vu',
  'sx',
  'tm',
  'dv',
  'ho',
  'kinh',
  'doanh',
  'nha',
  'phan',
  'phoi',
  'chi',
  'nhanh',
  'nghiep',
  'tu',
  'nhan',
]);

function normalizeText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function tokenize(str) {
  return normalizeText(str)
    .split(' ')
    .filter((t) => t.length > 0);
}

function parseNumberToken(raw) {
  if (!raw) return NaN;
  let cleaned = String(raw).trim();
  // Định dạng VN có thập phân: 186.967,00 hoặc 326.000,00 hoặc 1.250,5
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (/^\d+,\d+$/.test(cleaned)) {
    // 0,00 hoặc 12,5
    cleaned = cleaned.replace(',', '.');
  } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    // Định dạng quốc tế: 186,967.00
    cleaned = cleaned.replace(/,/g, '');
  }
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
}

/**
 * Bóc tách đơn giá tiền tệ VN từ PDF: cắt bỏ hoàn toàn phần từ dấu phẩy (,) trở về sau,
 * chỉ giữ lại phần nguyên (VD: 61.111,11 -> 61111, 106.481,48 -> 106481, 0,00 -> 0).
 */
function parseIntegerCurrencyToken(raw) {
  if (raw === undefined || raw === null || raw === '') return NaN;
  const trimmed = String(raw).trim();
  if (!/^\d[\d.,]*$/.test(trimmed)) return NaN;
  const beforeComma = trimmed.split(',')[0];
  const digitsOnly = beforeComma.replace(/\./g, '');
  if (!digitsOnly) return NaN;
  const num = Number(digitsOnly);
  return Number.isFinite(num) ? Math.trunc(num) : NaN;
}

function detectInvoiceTemplate(rawText) {
  const norm = normalizeText(rawText);
  if (norm.includes('meinvoice') || norm.includes('misa')) return 'MISA meInvoice';
  if (norm.includes('ehoadon') || norm.includes('bkav')) return 'Bkav eHoadon';
  if (norm.includes('kiotviet')) return 'KiotViet';
  if (norm.includes('vnpt')) return 'VNPT eInvoice';
  if (norm.includes('sinvoice') || norm.includes('viettel')) return 'Viettel S-Invoice';
  return 'Hóa đơn PDF';
}

function cleanExtractedField(val) {
  return String(val || '')
    .replace(/\s+/g, ' ')
    .replace(/^[:\-\s]+/, '')
    .trim();
}

/**
 * Trích xuất Tên NCC, Số điện thoại, Địa chỉ của ĐƠN VỊ BÁN HÀNG từ phần đầu hóa đơn.
 */
function extractSellerInfo(rawText) {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  // Giới hạn vùng tìm kiếm ở phần thông tin đơn vị bán (trước thông tin người mua / bảng hàng hóa)
  const sellerLines = [];
  for (let i = 0; i < Math.min(lines.length, 45); i += 1) {
    const norm = normalizeText(lines[i]);
    if (
      norm.startsWith('thong tin nguoi mua') ||
      norm.startsWith('ho ten nguoi mua') ||
      norm.startsWith('ten don vi mua') ||
      norm.startsWith('nguoi mua hang') ||
      (norm.includes('ten hang') && (norm.includes('so luong') || norm.includes('don gia')))
    ) {
      break;
    }
    sellerLines.push(lines[i]);
  }

  let tenNcc = '';
  let soDienThoai = '';
  let diaChi = '';

  for (let i = 0; i < sellerLines.length; i += 1) {
    const line = sellerLines[i];
    const norm = normalizeText(line);

    // 1. Tên đơn vị bán hàng
    if (!tenNcc) {
      const sellerMatch = line.match(
        /(?:Đơn\s*vị\s*bán\s*hàng|Don\s*vi\s*ban\s*hang|Đơn\s*vị\s*bán|Don\s*vi\s*ban|Người\s*bán|Nguoi\s*ban|Nhà\s*cung\s*cấp|Nha\s*cung\s*cap)\s*[:\-]\s*(.+)/i
      );
      if (sellerMatch && sellerMatch[1]) {
        tenNcc = cleanExtractedField(sellerMatch[1].split(/\s+(?:MST|Mã\s*số\s*thuế)/i)[0]);
      } else if (
        norm.startsWith('cong ty') ||
        norm.startsWith('ho kinh doanh') ||
        norm.startsWith('doanh nghiep') ||
        norm.startsWith('nha phan phoi') ||
        norm.startsWith('cua hang')
      ) {
        tenNcc = cleanExtractedField(line.split(/\s+(?:MST|Mã\s*số\s*thuế)/i)[0]);
      }
    }

    // 2. Số điện thoại (tránh nhầm số Fax)
    if (!soDienThoai) {
      const phonePart = line.split(/\bFax\b/i)[0];
      const phoneMatch = phonePart.match(
        /(?:Điện\s*thoại|Dien\s*thoai|SĐT|SDT|ĐT|DT|Tel|Mobile|Hotline)\s*[:\-]?\s*([0-9][0-9\.\-\s\(\)]{7,18})/i
      );
      if (phoneMatch && phoneMatch[1]) {
        const digits = phoneMatch[1].replace(/\D/g, '');
        if (digits.length >= 8 && digits.length <= 15) {
          soDienThoai = digits;
        }
      }
    }

    // 3. Địa chỉ
    if (!diaChi) {
      const addrMatch = line.match(
        /(?:Địa\s*chỉ|Dia\s*chi|Đ\/C|D\/C|Address)\s*[:\-]\s*(.+)/i
      );
      if (addrMatch && addrMatch[1]) {
        diaChi = cleanExtractedField(
          addrMatch[1].split(/\s+(?:Điện\s*thoại|Dien\s*thoai|SĐT|ĐT|Tel|Fax|Email|STK|Số\s*TK)/i)[0]
        );
      }
    }
  }

  return {
    ten_ncc: tenNcc.slice(0, 150),
    so_dien_thoai: soDienThoai.slice(0, 15),
    dia_chi: diaChi.slice(0, 255),
  };
}

function guessSupplierGroup(sellerName, rawText) {
  const norm = normalizeText(`${sellerName} ${rawText.slice(0, 1500)}`);
  if (norm.includes('sua') || norm.includes('milk') || norm.includes('kun') || norm.includes('vinamilk')) {
    return 'Sữa & Chế phẩm';
  }
  if (norm.includes('bot giat') || norm.includes('nuoc giat') || norm.includes('xa phong') || norm.includes('my pham')) {
    return 'Hóa mỹ phẩm';
  }
  if (norm.includes('bia') || norm.includes('nuoc ngot') || norm.includes('nuoc giai khat') || norm.includes('tra xanh')) {
    return 'Đồ uống';
  }
  if (norm.includes('banh') || norm.includes('keo')) {
    return 'Bánh kẹo';
  }
  if (norm.includes('mi goi') || norm.includes('mi tom') || norm.includes('pho')) {
    return 'Mì gói & Đồ hộp';
  }
  if (norm.includes('nuoc mam') || norm.includes('gia vi') || norm.includes('hat nem') || norm.includes('gao')) {
    return 'Gia vị - Thực phẩm khô';
  }
  return 'Khác';
}

function hasWordToken(normalizedText, token) {
  if (!normalizedText || !token) return false;
  return ` ${normalizedText} `.includes(` ${token} `);
}

function matchOrBuildSupplier(rawText, suppliers) {
  const extracted = extractSellerInfo(rawText);
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const headerText = lines.slice(0, 45).join(' ');
  const normHeader = normalizeText(headerText);
  const digitsHeader = headerText.replace(/\D/g, '');
  const normExtractedName = normalizeText(extracted.ten_ncc);
  const extractedTokens = tokenize(extracted.ten_ncc).filter(
    (t) => t.length >= 2 && !STOPWORDS_NCC.has(t)
  );

  let bestSupplier = null;
  let bestScore = 0;

  for (const ncc of suppliers || []) {
    let score = 0;
    const normName = normalizeText(ncc.ten_ncc);
    if (!normName) continue;

    // 1. Khớp chính xác tên đã bóc tách
    if (normExtractedName && normExtractedName === normName) {
      score += 120;
    }

    // 2. Khớp số điện thoại trong phần thông tin người bán
    const phoneDigits = String(ncc.so_dien_thoai || '').replace(/\D/g, '');
    if (phoneDigits.length >= 8) {
      if (extracted.so_dien_thoai && extracted.so_dien_thoai === phoneDigits) score += 70;
      else if (digitsHeader.includes(phoneDigits)) score += 60;
    }

    // 3. Khớp nguyên tên nhà cung cấp hoặc tập từ khóa tên (chỉ đối chiếu với tên NCC bóc tách hoặc header người bán)
    if (normExtractedName && (normExtractedName.includes(normName) || normName.includes(normExtractedName))) {
      score += 95;
    } else if (!normExtractedName && normHeader.includes(normName)) {
      score += 90;
    } else {
      const meaningfulTokens = tokenize(ncc.ten_ncc).filter(
        (t) => t.length >= 2 && !STOPWORDS_NCC.has(t)
      );
      if (meaningfulTokens.length > 0) {
        if (normExtractedName) {
          const matchedCount = meaningfulTokens.filter((t) =>
            hasWordToken(normExtractedName, t)
          ).length;
          const recall = matchedCount / meaningfulTokens.length;
          const precision =
            extractedTokens.length > 0 ? matchedCount / extractedTokens.length : 0;
          if (recall >= 0.65 && precision >= 0.5) {
            score += Math.round(((recall + precision) / 2) * 80);
          }
        } else {
          const matchedHeader = meaningfulTokens.filter((t) =>
            hasWordToken(normHeader, t)
          ).length;
          const recall = matchedHeader / meaningfulTokens.length;
          if (recall >= 0.75) {
            score += Math.round(recall * 65);
          }
        }
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestSupplier = ncc;
    }
  }

  if (bestSupplier && bestScore >= 45) {
    return {
      ma_ncc: bestSupplier.ma_ncc,
      ten_ncc_goi_y: bestSupplier.ten_ncc,
      new_ncc: null,
      extracted_seller: extracted,
    };
  }

  // Không khớp nhà cung cấp nào -> trả về new_ncc nếu có thông tin bóc tách
  const newNcc = extracted.ten_ncc
    ? {
      ten_ncc: extracted.ten_ncc,
      so_dien_thoai: extracted.so_dien_thoai,
      dia_chi: extracted.dia_chi,
      nhom_hang: guessSupplierGroup(extracted.ten_ncc, rawText),
      san_pham_thuong_hieu: '',
    }
    : null;

  return {
    ma_ncc: null,
    ten_ncc_goi_y: null,
    new_ncc: newNcc,
    extracted_seller: extracted,
  };
}

function isFooterLine(normLine) {
  return (
    normLine.startsWith('cong tien hang') ||
    normLine.startsWith('tong tien') ||
    normLine.startsWith('tong cong') ||
    normLine.startsWith('thue gtgt') ||
    normLine.startsWith('thue suat') ||
    normLine.startsWith('tien thue') ||
    normLine.startsWith('so tien viet bang chu') ||
    normLine.startsWith('tong so tien') ||
    normLine.startsWith('giam gia') ||
    normLine.startsWith('chiet khau') ||
    normLine.startsWith('nguoi mua hang') ||
    normLine.startsWith('nguoi ban hang') ||
    normLine.startsWith('ghi chu')
  );
}

function isHeaderLine(normLine) {
  return (
    (normLine.includes('ten hang') &&
      (normLine.includes('so luong') || normLine.includes('dvt') || normLine.includes('don vi'))) ||
    (normLine.includes('stt') && normLine.includes('don gia')) ||
    normLine === 'stt'
  );
}

function isNoiseLine(line, normLine) {
  if (!normLine) return true;
  if (/^\(\d+\)$/.test(line.trim())) return true;
  if (/^\d+\s+\(\d+\)/.test(line.trim())) return true;
  if (normLine.includes('mau so') || normLine.includes('ky hieu') || normLine.includes('ma so thue')) {
    return true;
  }
  if (normLine.includes('hoa don gia tri gia tang') || normLine.includes('hoa don ban hang')) {
    return true;
  }
  return false;
}

function tryParseTableRow(line) {
  const trimmed = line.trim();
  if (!trimmed) return null;

  let parts = trimmed.split(/\t+|\s{2,}/).map((p) => p.trim()).filter(Boolean);
  if (parts.length < 3) {
    parts = trimmed.split(/\s+/).filter(Boolean);
  }
  if (parts.length < 3) return null;

  let idx = 0;
  if (/^\d{1,3}\.?$/.test(parts[0])) {
    idx = 1;
  }

  let unitIndex = -1;
  for (let i = idx + 1; i < parts.length; i += 1) {
    const normToken = normalizeText(parts[i]);
    if (UNIT_SET.has(normToken)) {
      unitIndex = i;
      break;
    }
  }

  if (unitIndex !== -1 && unitIndex + 1 < parts.length) {
    const qty = parseNumberToken(parts[unitIndex + 1]);
    if (Number.isFinite(qty) && qty > 0 && qty < 100000) {
      const name = parts.slice(idx, unitIndex).join(' ').trim();
      const unit = parts[unitIndex].trim();
      let unitPrice = '';
      if (unitIndex + 2 < parts.length) {
        const parsedPrice = parseIntegerCurrencyToken(parts[unitIndex + 2]);
        if (Number.isFinite(parsedPrice) && parsedPrice >= 0) {
          unitPrice = parsedPrice;
        }
      }
      if (name.length >= 2) {
        return {
          ten_tren_pdf: name,
          don_vi_tren_pdf: unit,
          so_luong: qty,
          gia_nhap: unitPrice,
        };
      }
    }
  }

  const tokens = trimmed.split(/\s+/).filter(Boolean);
  const tIdx = /^\d{1,3}\.?$/.test(tokens[0]) ? 1 : 0;
  if (tokens.length - tIdx >= 4) {
    let numCount = 0;
    let firstNumIdx = tokens.length;
    for (let i = tokens.length - 1; i >= tIdx + 2; i -= 1) {
      const val = parseNumberToken(tokens[i]);
      if (Number.isFinite(val)) {
        numCount += 1;
        firstNumIdx = i;
      } else {
        break;
      }
    }

    if (numCount >= 2 && firstNumIdx - 1 > tIdx) {
      const qty = parseNumberToken(tokens[firstNumIdx]);
      const parsedPrice = parseIntegerCurrencyToken(tokens[firstNumIdx + 1]);
      const possibleUnit = tokens[firstNumIdx - 1];
      const name = tokens.slice(tIdx, firstNumIdx - 1).join(' ').trim();
      if (
        Number.isFinite(qty) &&
        qty > 0 &&
        qty < 100000 &&
        possibleUnit.length <= 15 &&
        !/^\d+$/.test(possibleUnit) &&
        name.length >= 2
      ) {
        return {
          ten_tren_pdf: name,
          don_vi_tren_pdf: possibleUnit,
          so_luong: qty,
          gia_nhap: Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : '',
        };
      }
    }
  }

  return null;
}

function flushOrphanToPrevious(items, orphanLines) {
  if (items.length === 0 || orphanLines.length === 0) return;
  const extra = orphanLines.join(' ').replace(/\s+/g, ' ').trim();
  if (extra) {
    items[items.length - 1].ten_tren_pdf = `${items[items.length - 1].ten_tren_pdf} ${extra}`.trim();
  }
}

function extractLineItems(rawText) {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const items = [];
  let inTable = false;
  let pendingNameParts = [];
  let orphanPostLines = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const normLine = normalizeText(line);

    if (isHeaderLine(normLine)) {
      inTable = true;
      pendingNameParts = [];
      orphanPostLines = [];
      continue;
    }

    if (inTable && isFooterLine(normLine)) {
      flushOrphanToPrevious(items, orphanPostLines);
      orphanPostLines = [];
      break;
    }

    if (isNoiseLine(line, normLine)) {
      continue;
    }

    const startsWithStt = /^\d{1,3}\.?(\s+|$)/.test(line);
    if (startsWithStt && orphanPostLines.length > 0) {
      flushOrphanToPrevious(items, orphanPostLines);
      orphanPostLines = [];
    }

    const parsed = tryParseTableRow(line);
    if (parsed) {
      const prefixParts = pendingNameParts.length > 0 ? pendingNameParts : orphanPostLines;
      if (prefixParts.length > 0) {
        const cleanedPrefix = prefixParts
          .join(' ')
          .replace(/^\d{1,3}\.?\s*/, '')
          .trim();
        if (cleanedPrefix) {
          parsed.ten_tren_pdf = `${cleanedPrefix} ${parsed.ten_tren_pdf}`.trim();
        }
      }
      pendingNameParts = [];
      orphanPostLines = [];
      items.push(parsed);
      inTable = true;
      continue;
    }

    if (inTable) {
      if (/^\d{1,3}\.?$/.test(line)) {
        flushOrphanToPrevious(items, orphanPostLines);
        orphanPostLines = [];
        pendingNameParts = [];
        continue;
      }

      if (pendingNameParts.length > 0) {
        const combined = `${pendingNameParts.join(' ')} ${line}`;
        const combinedParsed = tryParseTableRow(combined);
        if (combinedParsed) {
          pendingNameParts = [];
          orphanPostLines = [];
          items.push(combinedParsed);
          continue;
        }
      }

      if (orphanPostLines.length > 0) {
        const combinedOrphan = `${orphanPostLines.join(' ')} ${line}`;
        const combinedOrphanParsed = tryParseTableRow(combinedOrphan);
        if (combinedOrphanParsed) {
          orphanPostLines = [];
          items.push(combinedOrphanParsed);
          continue;
        }
      }

      if (line.length <= 120) {
        if (items.length > 0 && pendingNameParts.length === 0 && !startsWithStt) {
          // Có thể là phần đuôi tên sản phẩm bị xuống dòng (VD: "phô mai 24ly x 81gr")
          orphanPostLines.push(line);
          if (orphanPostLines.length > 3) {
            flushOrphanToPrevious(items, orphanPostLines);
            orphanPostLines = [];
          }
        } else {
          pendingNameParts.push(line);
          if (pendingNameParts.length > 3) {
            pendingNameParts.shift();
          }
        }
      }
    }
  }

  flushOrphanToPrevious(items, orphanPostLines);
  return items;
}

function formatUnitDisplay(rawUnit) {
  const trimmed = String(rawUnit || '').trim();
  if (!trimmed) return 'Cái';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1);
}

function matchProductAndUnit(extractedItem, products, unitsByProduct) {
  const rawName = extractedItem.ten_tren_pdf || '';
  const normPdfName = normalizeText(rawName);
  const pdfTokens = tokenize(rawName);

  const barcodeMatch = rawName.match(/\b(\d{8,14})\b/);
  const extractedBarcode = barcodeMatch ? barcodeMatch[1] : null;

  let bestProduct = null;
  let bestScore = 0;

  for (const prod of products) {
    if (extractedBarcode && prod.ma_vach && prod.ma_vach === extractedBarcode) {
      bestProduct = prod;
      bestScore = 1;
      break;
    }

    const normProdName = normalizeText(prod.ten_hh);
    if (!normProdName) continue;

    if (normProdName === normPdfName) {
      bestProduct = prod;
      bestScore = 1;
      break;
    }

    let score = 0;
    if (normPdfName.includes(normProdName) || normProdName.includes(normPdfName)) {
      const minLen = Math.min(normPdfName.length, normProdName.length);
      const maxLen = Math.max(normPdfName.length, normProdName.length);
      score = 0.72 + 0.25 * (minLen / maxLen);
    } else {
      const prodTokens = tokenize(prod.ten_hh);
      if (pdfTokens.length > 0 && prodTokens.length > 0) {
        const pdfSet = new Set(pdfTokens);
        const prodSet = new Set(prodTokens);
        let overlap = 0;
        for (const t of prodSet) {
          if (pdfSet.has(t)) overlap += 1;
        }
        const jaccard = overlap / (pdfSet.size + prodSet.size - overlap);
        const recall = overlap / prodSet.size;
        score = jaccard * 0.55 + recall * 0.45;
      }
    }

    if (score > bestScore) {
      bestScore = score;
      bestProduct = prod;
    }
  }

  const extractedPrice =
    extractedItem.gia_nhap !== undefined &&
    extractedItem.gia_nhap !== null &&
    extractedItem.gia_nhap !== ''
      ? extractedItem.gia_nhap
      : '';

  const matched = Boolean(bestProduct && bestScore >= 0.42);
  if (!matched) {
    return {
      ten_tren_pdf: extractedItem.ten_tren_pdf,
      don_vi_tren_pdf: formatUnitDisplay(extractedItem.don_vi_tren_pdf),
      so_luong: extractedItem.so_luong,
      ma_hh: null,
      ten_hh: extractedItem.ten_tren_pdf,
      ma_vach: extractedBarcode || '',
      ma_dv: null,
      ten_dv: formatUnitDisplay(extractedItem.don_vi_tren_pdf),
      he_so_quy_doi: 1,
      ma_khu_vuc: null,
      co_han_su_dung: true,
      gia_nhap: extractedPrice,
      da_khop: false,
      do_tin_cay: Number(bestScore.toFixed(2)),
      tat_ca_don_vi: [],
    };
  }

  const productUnits = unitsByProduct.get(bestProduct.ma_hh) || [];
  const normPdfUnit = normalizeText(extractedItem.don_vi_tren_pdf);
  const selectedUnit =
    productUnits.find((u) => normalizeText(u.ten_dv) === normPdfUnit) ||
    productUnits.find((u) => normalizeText(u.ten_dv).includes(normPdfUnit) && normPdfUnit.length >= 2) ||
    productUnits.find((u) => u.la_don_vi_co_so) ||
    productUnits[0] ||
    null;

  return {
    ten_tren_pdf: extractedItem.ten_tren_pdf,
    don_vi_tren_pdf: formatUnitDisplay(extractedItem.don_vi_tren_pdf),
    so_luong: extractedItem.so_luong,
    ma_hh: bestProduct.ma_hh,
    ten_hh: bestProduct.ten_hh,
    ma_vach: bestProduct.ma_vach || '',
    ma_dv: selectedUnit ? selectedUnit.ma_dv : null,
    ten_dv: selectedUnit ? selectedUnit.ten_dv : formatUnitDisplay(extractedItem.don_vi_tren_pdf),
    he_so_quy_doi: selectedUnit ? Number(selectedUnit.he_so_quy_doi || 1) : 1,
    ma_khu_vuc: bestProduct.ma_khu_vuc,
    co_han_su_dung: Boolean(bestProduct.co_han_su_dung),
    gia_nhap: extractedPrice,
    da_khop: true,
    do_tin_cay: Number(bestScore.toFixed(2)),
    tat_ca_don_vi: productUnits,
  };
}

/**
 * Đọc buffer PDF hóa đơn điện tử, nhận diện hoặc gợi ý tạo mới NCC và đối chiếu dòng hàng.
 */
async function parseInvoicePdfBuffer(buffer, { suppliers = [], products = [], units = [] } = {}) {
  const parser = new PDFParse({ data: buffer });
  let rawText = '';
  try {
    const result = await parser.getText();
    rawText = result?.text || '';
  } finally {
    await parser.destroy().catch(() => { });
  }

  const templateName = detectInvoiceTemplate(rawText);
  const supplierResult = matchOrBuildSupplier(rawText, suppliers);
  const extractedLines = extractLineItems(rawText);

  const unitsByProduct = new Map();
  for (const unit of units) {
    if (!unitsByProduct.has(unit.ma_hh)) {
      unitsByProduct.set(unit.ma_hh, []);
    }
    unitsByProduct.get(unit.ma_hh).push(unit);
  }

  const items = extractedLines.map((line) => matchProductAndUnit(line, products, unitsByProduct));
  const unmatchedCount = items.filter((item) => !item.da_khop).length;

  return {
    ten_mau_hoa_don: templateName,
    ma_ncc: supplierResult.ma_ncc,
    ten_ncc_goi_y: supplierResult.ten_ncc_goi_y,
    new_ncc: supplierResult.new_ncc,
    extracted_seller: supplierResult.extracted_seller,
    tong_so_dong_pdf: items.length,
    so_dong_chua_khop: unmatchedCount,
    items,
  };
}

module.exports = {
  parseInvoicePdfBuffer,
};
