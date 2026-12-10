/**
 * paste-parser.js - Parser inteligente de planillas copiadas del sistema de la empresa o Excel
 * Soporta separación estricta por sector (Catering / Salida), auto-detección de columnas
 * y coincidencia por código o nombre normalizado.
 */

window.PasteParser = {
  normalize(text) {
    if (!text) return '';
    return String(text)
      .replace(/&nbsp;/gi, ' ')
      .replace(/&amp;/gi, '&')
      .replace(/^["']+|["']+$/g, '')
      .replace(/\u2026/g, '...')
      .replace(/[¨´`^ÿ\uFFFD]/g, '')
      .replace(/\u00A0/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  },

  standardizePunctuation(text) {
    return this.normalize(text)
      .replace(/\)\s*\(/g, ') (')
      .replace(/\s*\(\s*/g, ' (')
      .replace(/\s*\)\s*/g, ') ')
      .replace(/\s*,\s*/g, ', ')
      .replace(/\s*-\s*/g, ' - ')
      .replace(/\.{2,}/g, '.')
      .replace(/\s+/g, ' ')
      .trim();
  },

  parseQuantity(raw) {
    if (raw === null || raw === undefined) return NaN;
    const clean = String(raw).trim().replace(/^["']+|["']+$/g, '').replace(/\s+/g, '');
    if (!clean) return NaN;
    // Ignorar códigos largos o fechas
    if (/^\d{1,2}[/-]\d{1,2}/.test(clean)) return NaN;
    // Aceptar enteros o decimales con coma/punto (redondeo a entero si aplica)
    const normalized = clean.replace(/\.(?=\d{3}(?:\D|$))/g, '').replace(',', '.');
    if (!/^\d+(\.\d+)?$/.test(normalized)) return NaN;
    const num = Math.round(parseFloat(normalized));
    return num > 0 && num <= 50000 ? num : NaN;
  },

  isHeaderLine(cells) {
    const joined = this.normalize(cells.join(' '));
    const headerTokens = ['producto', 'descripcion', 'articulo', 'detalle', 'cantidad', 'cant', 'codigo', 'cod', 'subtotal', 'total general'];
    const hits = headerTokens.filter(t => joined.includes(t)).length;
    return hits >= 2 || joined === 'total' || joined.startsWith('total ');
  },

  splitLineToCells(line) {
    if (line.includes('\t')) {
      return line.split('\t').map(c => c.trim()).filter((c, i, arr) => c !== '' || arr.length <= 3);
    }
    if (line.includes(';')) {
      return line.split(';').map(c => c.trim()).filter(Boolean);
    }
    if (line.includes('|')) {
      return line.split('|').map(c => c.trim()).filter(Boolean);
    }
    // Separador por 2 o más espacios
    const multiSpace = line.split(/\s{2,}/).map(c => c.trim()).filter(Boolean);
    if (multiSpace.length >= 2) return multiSpace;

    // Último recurso: cantidad al final o al principio separada por espacio simple
    const endQty = line.match(/^(.+?)\s+(\d+)$/);
    if (endQty) return [endQty[1].trim(), endQty[2].trim()];
    const startQty = line.match(/^(\d+)\s+(.+)$/);
    if (startQty) return [startQty[1].trim(), startQty[2].trim()];

    return [line.trim()];
  },

  findProductMatch(rawDesc, targetSector, store, explicitCode = '') {
    const targetProducts = store.getProductsBySector(targetSector);
    const cleanRaw = String(rawDesc || '').trim().replace(/^["']+|["']+$/g, '').trim();
    const cleanCode = String(explicitCode || '').trim();
    const norm = this.normalize(cleanRaw);

    // 1. Código explícito en columna separada
    if (cleanCode && /^\d{2,8}$/.test(cleanCode)) {
      const byExplicit = targetProducts.find(p => p.code && String(p.code).trim() === cleanCode);
      if (byExplicit) return byExplicit;
    }

    if (!cleanRaw) return null;

    // 2. La descripción es solo un código numérico
    if (/^\d{2,8}$/.test(cleanRaw)) {
      const byCode = targetProducts.find(p => p.code && String(p.code).trim() === cleanRaw);
      if (byCode) return byCode;
    }

    // 3. Código entre paréntesis: (31001)
    const parenCodes = [...cleanRaw.matchAll(/\((\d{3,7})\)/g)].map(m => m[1]);
    for (const c of parenCodes) {
      const byParen = targetProducts.find(p => p.code && String(p.code).trim() === c);
      if (byParen) return byParen;
    }

    // 4. Código al inicio: "31001 - PASTAFROLA..." o "31001 PASTAFROLA..."
    const leadCode = cleanRaw.match(/^(\d{3,7})\s*[-–:]?\s+(.+)$/);
    if (leadCode) {
      const byLead = targetProducts.find(p => p.code && String(p.code).trim() === leadCode[1]);
      if (byLead) return byLead;
    }

    // Si traía código explícito que pertenece al OTRO sector, evitar falsos positivos
    const checkCodes = cleanCode ? [cleanCode, ...parenCodes] : parenCodes;
    if (checkCodes.length > 0) {
      const allProds = store.getProducts();
      const inOther = allProds.some(p => p.code && checkCodes.includes(String(p.code).trim()) && p.sector !== targetSector);
      const inCurr = targetProducts.some(p => p.code && checkCodes.includes(String(p.code).trim()));
      if (inOther && !inCurr) return null;
    }

    // Quitar posible código final entre paréntesis para comparar nombre exacto: ej "CUADRADITO BROWNIE 01 (11040)"
    const withoutTrailingCode = cleanRaw.replace(/\s*\(\d{3,7}\)\s*$/, '').trim();
    const normNoCode = this.normalize(withoutTrailingCode);

    // 5. Nombre exacto normalizado (con o sin el "(código)" al final)
    const exact = targetProducts.find(p => {
      const pNorm = this.normalize(p.name);
      return pNorm === norm || pNorm === normNoCode;
    });
    if (exact) return exact;

    // 6. Puntuación estandarizada y sin puntos (estricto, sin mezclar variantes)
    const std = this.standardizePunctuation(withoutTrailingCode);
    const stdMatch = targetProducts.find(p => this.standardizePunctuation(p.name) === std);
    if (stdMatch) return stdMatch;

    const cleanDots = (s) => this.standardizePunctuation(s).replace(/\./g, '').replace(/\bx\s+(\d+)\b/g, 'x$1').replace(/\s+/g, ' ').trim();
    const df = cleanDots(withoutTrailingCode);
    const dfMatch = targetProducts.find(p => cleanDots(p.name) === df);
    if (dfMatch) return dfMatch;

    // Sin coincidencia aproximada laxa para evitar cruzar códigos (ej. Envuelto vs Termosellado)
    return null;
  },

  parseText(rawText, sector, colOrder, store) {
    const lines = String(rawText || '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .map(l => l.trim())
      .filter(Boolean);

    const rows = [];

    lines.forEach(line => {
      const cells = this.splitLineToCells(line).filter(c => c !== '');
      if (cells.length < 2) return;
      if (this.isHeaderLine(cells)) return;

      let code = '';
      let desc = '';
      let qty = NaN;

      if (colOrder === 'prod_qty') {
        desc = cells[0];
        qty = this.parseQuantity(cells[1]);
      } else if (colOrder === 'qty_prod') {
        qty = this.parseQuantity(cells[0]);
        desc = cells.slice(1).join(' ');
      } else if (colOrder === 'code_prod_qty') {
        code = cells[0];
        desc = cells[1] || '';
        qty = this.parseQuantity(cells[2]);
      } else if (colOrder === 'qty_code_prod') {
        qty = this.parseQuantity(cells[0]);
        code = cells[1] || '';
        desc = cells.slice(2).join(' ');
      } else if (colOrder === 'code_qty') {
        code = cells[0];
        desc = cells[0];
        qty = this.parseQuantity(cells[1]);
      } else {
        // AUTO-DETECTAR inteligente
        if (cells.length >= 3) {
          const c0IsCode = /^\d{3,7}$/.test(cells[0]);
          const lastQty = this.parseQuantity(cells[cells.length - 1]);
          const firstQty = this.parseQuantity(cells[0]);

          if (c0IsCode && !isNaN(lastQty)) {
            code = cells[0];
            desc = cells.slice(1, -1).join(' ');
            qty = lastQty;
          } else if (!isNaN(firstQty) && /^\d{3,7}$/.test(cells[1])) {
            qty = firstQty;
            code = cells[1];
            desc = cells.slice(2).join(' ');
          } else if (!isNaN(lastQty)) {
            desc = cells.slice(0, -1).join(' ');
            qty = lastQty;
          } else if (!isNaN(firstQty)) {
            qty = firstQty;
            desc = cells.slice(1).join(' ');
          }
        } else {
          // 2 columnas
          const q0 = this.parseQuantity(cells[0]);
          const q1 = this.parseQuantity(cells[1]);
          const c0LooksLikeCode = /^\d{4,7}$/.test(cells[0]);

          if (c0LooksLikeCode && !isNaN(q1)) {
            code = cells[0];
            desc = cells[0];
            qty = q1;
          } else if (!isNaN(q1) && isNaN(q0)) {
            desc = cells[0];
            qty = q1;
          } else if (!isNaN(q0) && isNaN(q1)) {
            qty = q0;
            desc = cells[1];
          } else if (!isNaN(q1)) {
            desc = cells[0];
            qty = q1;
          }
        }
      }

      if (isNaN(qty) || qty <= 0) return;

      const rawDisplay = code && desc && desc !== code ? `[${code}] ${desc}` : (desc || code);
      const matchedProduct = this.findProductMatch(desc || code, sector, store, code);

      rows.push({
        rawDesc: rawDisplay,
        rawCode: code,
        qty,
        matched: !!matchedProduct,
        product: matchedProduct,
        manualSelectedId: matchedProduct ? matchedProduct.id : null
      });
    });

    return { rows };
  }
};
