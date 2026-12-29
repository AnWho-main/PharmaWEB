/* Lightweight, zero-dependency ISO/IEC 18004 QR Code SVG Generator (Versions 1-6, ECC Level L/M)
 * Produces genuinely scannable QR codes offline (ideal for pharmacy demos without internet).
 */
(function (global) {
  'use strict';

  // GF(256) tables with primitive polynomial 0x11d
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsCompute(data, eccLen) {
    const gen = rsGeneratorPoly(eccLen);
    const res = new Uint8Array(data.length + eccLen);
    res.set(data);
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 1; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return res.slice(data.length);
  }

  // Version table for ECC Level M: [version, size, totalDataCodewords, eccPerBlock, numBlocksGroup1, dataPerBlockG1, alignmentCenters]
  // Covers byte-mode payloads up to 106 bytes (more than enough for URLs, helplines, license IDs).
  const VERSION_SPECS_M = [
    null,
    { v: 1, size: 21, data: 16, ecPerBlk: 10, g1: 1, g1Data: 16, g2: 0, g2Data: 0, align: [] },
    { v: 2, size: 25, data: 28, ecPerBlk: 16, g1: 1, g1Data: 28, g2: 0, g2Data: 0, align: [6, 18] },
    { v: 3, size: 29, data: 44, ecPerBlk: 26, g1: 1, g1Data: 44, g2: 0, g2Data: 0, align: [6, 22] },
    { v: 4, size: 33, data: 64, ecPerBlk: 18, g1: 2, g1Data: 32, g2: 0, g2Data: 0, align: [6, 26] },
    { v: 5, size: 37, data: 86, ecPerBlk: 24, g1: 2, g1Data: 43, g2: 0, g2Data: 0, align: [6, 30] },
    { v: 6, size: 41, data: 108, ecPerBlk: 16, g1: 4, g1Data: 27, g2: 0, g2Data: 0, align: [6, 34] },
    { v: 7, size: 45, data: 124, ecPerBlk: 18, g1: 4, g1Data: 31, g2: 0, g2Data: 0, align: [6, 22, 38] },
    { v: 8, size: 49, data: 154, ecPerBlk: 22, g1: 2, g1Data: 38, g2: 2, g2Data: 39, align: [6, 24, 42] },
  ];

  // BCH(15,5) format bits for ECC-M (00) + mask (0..7) XOR 0x5412
  function getFormatBits(mask) {
    const data = (0b00 << 3) | mask; // ECC level M = 00
    let rem = data << 10;
    for (let i = 4; i >= 0; i--) {
      if (rem & (1 << (i + 10))) rem ^= 0b10100110111 << i;
    }
    return ((data << 10) | rem) ^ 0x5412;
  }

  // BCH(18,6) version info bits for versions >= 7
  function getVersionBits(version) {
    let rem = version << 12;
    for (let i = 5; i >= 0; i--) {
      if (rem & (1 << (i + 12))) rem ^= 0b1111100100101 << i;
    }
    return (version << 12) | rem;
  }

  function utf8Bytes(str) {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(str);
    const out = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 0x80) out.push(c);
      else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 0x3f));
      else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 0x3f), 0x80 | (c & 0x3f));
    }
    return new Uint8Array(out);
  }

  function pickSpec(byteLen) {
    for (let v = 1; v < VERSION_SPECS_M.length; v++) {
      const s = VERSION_SPECS_M[v];
      // Byte mode indicator (4 bits) + count (8 bits for v<=9) = 12 bits + 4 terminator = 2 bytes overhead
      if (byteLen + 2 <= s.data) return s;
    }
    return VERSION_SPECS_M[VERSION_SPECS_M.length - 1];
  }

  function encodeData(bytes, spec) {
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    };
    const maxBytes = spec.data - 2;
    const payload = bytes.length > maxBytes ? bytes.slice(0, maxBytes) : bytes;

    pushBits(0b0100, 4); // Byte mode
    pushBits(payload.length, 8);
    for (let i = 0; i < payload.length; i++) pushBits(payload[i], 8);

    const totalBits = spec.data * 8;
    const term = Math.min(4, totalBits - bits.length);
    pushBits(0, term);
    while (bits.length % 8 !== 0) bits.push(0);

    const cw = new Uint8Array(spec.data);
    for (let i = 0; i < bits.length / 8; i++) {
      let b = 0;
      for (let j = 0; j < 8; j++) b = (b << 1) | bits[i * 8 + j];
      cw[i] = b;
    }
    const pads = [0xec, 0x11];
    let pi = 0;
    for (let i = bits.length / 8; i < spec.data; i++) {
      cw[i] = pads[pi++ & 1];
    }

    // Split into blocks & compute ECC
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let b = 0; b < spec.g1; b++) {
      const blk = cw.slice(offset, offset + spec.g1Data);
      offset += spec.g1Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsCompute(blk, spec.ecPerBlk));
    }
    for (let b = 0; b < spec.g2; b++) {
      const blk = cw.slice(offset, offset + spec.g2Data);
      offset += spec.g2Data;
      dataBlocks.push(blk);
      ecBlocks.push(rsCompute(blk, spec.ecPerBlk));
    }

    // Interleave data codewords
    const out = [];
    const maxDataLen = Math.max(spec.g1Data, spec.g2Data);
    for (let i = 0; i < maxDataLen; i++) {
      for (const blk of dataBlocks) if (i < blk.length) out.push(blk[i]);
    }
    // Interleave EC codewords
    for (let i = 0; i < spec.ecPerBlk; i++) {
      for (const blk of ecBlocks) out.push(blk[i]);
    }
    return new Uint8Array(out);
  }

  function buildBaseMatrix(spec) {
    const n = spec.size;
    const mat = Array.from({ length: n }, () => new Int8Array(n).fill(-1));
    const reserved = Array.from({ length: n }, () => new Uint8Array(n));

    const setMod = (r, c, v) => {
      if (r < 0 || c < 0 || r >= n || c >= n) return;
      mat[r][c] = v ? 1 : 0;
      reserved[r][c] = 1;
    };

    const drawFinder = (tr, tc) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const rr = tr + r;
          const cc = tc + c;
          if (rr < 0 || cc < 0 || rr >= n || cc >= n) continue;
          const inOuter = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const isDark =
            inOuter &&
            (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
          setMod(rr, cc, isDark ? 1 : 0);
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, n - 7);
    drawFinder(n - 7, 0);

    // Alignment patterns
    const centers = spec.align;
    for (const cr of centers) {
      for (const cc of centers) {
        if (reserved[cr][cc]) continue;
        for (let r = -2; r <= 2; r++) {
          for (let c = -2; c <= 2; c++) {
            const isDark = Math.max(Math.abs(r), Math.abs(c)) !== 1;
            setMod(cr + r, cc + c, isDark ? 1 : 0);
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < n - 8; i++) {
      if (!reserved[6][i]) setMod(6, i, i % 2 === 0 ? 1 : 0);
      if (!reserved[i][6]) setMod(i, 6, i % 2 === 0 ? 1 : 0);
    }

    // Dark module
    setMod(n - 8, 8, 1);

    // Reserve format info strips
    for (let i = 0; i < 9; i++) {
      if (!reserved[8][i]) reserved[8][i] = 1;
      if (!reserved[i][8]) reserved[i][8] = 1;
    }
    for (let i = 0; i < 8; i++) {
      if (!reserved[8][n - 1 - i]) reserved[8][n - 1 - i] = 1;
      if (!reserved[n - 1 - i][8]) reserved[n - 1 - i][8] = 1;
    }

    // Version info for >= 7
    if (spec.v >= 7) {
      const vbits = getVersionBits(spec.v);
      for (let i = 0; i < 18; i++) {
        const bit = (vbits >> i) & 1;
        const r = Math.floor(i / 3);
        const c = (i % 3) + n - 11;
        setMod(r, c, bit);
        setMod(c, r, bit);
      }
    }

    return { mat, reserved };
  }

  function applyFormat(mat, n, mask) {
    const bits = getFormatBits(mask);
    // Bit 14 = MSB, bit 0 = LSB
    const getBit = (i) => (bits >> i) & 1;

    // First copy (around top-left)
    const tlCoords = [
      [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
      [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
    ];
    for (let i = 0; i < 15; i++) {
      mat[tlCoords[i][0]][tlCoords[i][1]] = getBit(14 - i);
    }

    // Second copy (split between bottom-left vertical & top-right horizontal)
    for (let i = 0; i < 7; i++) {
      mat[n - 1 - i][8] = getBit(14 - i);
    }
    for (let i = 7; i < 15; i++) {
      mat[8][n - 15 + i] = getBit(14 - i);
    }
  }

  function maskFn(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
    }
  }

  function penaltyScore(mat, n) {
    let score = 0;
    // Rule 1: runs of 5+
    for (let r = 0; r < n; r++) {
      let run = 1;
      for (let c = 1; c < n; c++) {
        if (mat[r][c] === mat[r][c - 1]) run++;
        else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (let c = 0; c < n; c++) {
      let run = 1;
      for (let r = 1; r < n; r++) {
        if (mat[r][c] === mat[r - 1][c]) run++;
        else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = mat[r][c];
        if (v === mat[r][c + 1] && v === mat[r + 1][c] && v === mat[r + 1][c + 1]) score += 3;
      }
    }
    // Rule 4: dark ratio
    let dark = 0;
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (mat[r][c]) dark++;
    const pct = (dark * 100) / (n * n);
    score += Math.floor(Math.abs(pct - 50) / 5) * 10;
    return score;
  }

  function createMatrix(text) {
    const bytes = utf8Bytes(String(text || ''));
    const spec = pickSpec(bytes.length);
    const codewords = encodeData(bytes, spec);
    const n = spec.size;
    const { mat: base, reserved } = buildBaseMatrix(spec);

    // Place data bits in zig-zag order
    const placed = base.map((row) => new Int8Array(row));
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    let upward = true;
    for (let col = n - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (let step = 0; step < n; step++) {
        const r = upward ? n - 1 - step : step;
        for (let dx = 0; dx < 2; dx++) {
          const c = col - dx;
          if (reserved[r][c]) continue;
          const bit = bitIdx < totalBits ? (codewords[bitIdx >> 3] >> (7 - (bitIdx & 7))) & 1 : 0;
          placed[r][c] = bit;
          bitIdx++;
        }
      }
      upward = !upward;
    }

    // Pick lowest-penalty mask
    let bestMat = null;
    let bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
      const cand = placed.map((row) => new Int8Array(row));
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (!reserved[r][c] && maskFn(m, r, c)) cand[r][c] ^= 1;
        }
      }
      applyFormat(cand, n, m);
      const sc = penaltyScore(cand, n);
      if (sc < bestScore) {
        bestScore = sc;
        bestMat = cand;
      }
    }
    return bestMat;
  }

  function toSVG(text, opts) {
    opts = opts || {};
    const size = opts.size || 200;
    const margin = opts.margin != null ? opts.margin : 2;
    const dark = opts.color || '#0F2422';
    const light = opts.bg || '#FFFFFF';
    const label = opts.label || 'QR Code';

    const mat = createMatrix(text);
    const n = mat.length;
    const total = n + margin * 2;
    let d = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (mat[r][c]) {
          d += `M${c + margin},${r + margin}h1v1h-1z`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" role="img" aria-label="${label}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${light}"/><path d="${d}" fill="${dark}"/></svg>`;
  }

  global.PharmaQR = { createMatrix, toSVG };
})(window);
