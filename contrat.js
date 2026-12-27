"use strict";

/*
 * Transforme le contrat envoyé par Google (google/Contrat.gs) en page à relire et en PDF.
 * Le texte du contrat n'est pas ici : ce fichier est public. Aucune bibliothèque : un PDF simple s'écrit à la main,
 * avec les polices que tous les lecteurs possèdent déjà.
 */

// Largeur de chaque lettre, du caractère 32 au 255 (codage Windows-1252), en millièmes de la taille.
// Le signe € (128) a sa plus grande largeur connue : selon le lecteur, il toucherait sinon la virgule qui suit.
const PDF_FONTS = {
  regular: { font: "Helvetica", widths: "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584 0 744 0 222 556 333 1000 556 556 333 1000 667 333 1000 0 611 0 0 222 222 333 333 350 556 1000 333 1000 500 333 944 0 500 667 278 333 556 556 556 556 260 556 333 737 370 556 584 0 737 333 400 549 333 333 333 576 537 278 333 333 365 556 834 834 834 611 667 667 667 667 667 667 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 500 556 556 556 556 278 278 278 278 556 556 556 556 556 556 556 549 611 556 556 556 556 500 556 500".split(" ").map(Number) },
  bold: { font: "Helvetica-Bold", widths: "278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584 0 744 0 278 556 500 1000 556 556 333 1000 667 333 1000 0 611 0 0 278 278 500 500 350 556 1000 333 1000 556 333 944 0 500 667 278 333 556 556 556 556 280 556 333 737 370 556 584 0 737 333 400 549 333 333 333 576 556 278 333 333 365 556 834 834 834 611 722 722 722 722 722 722 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 556 556 556 556 556 278 278 278 278 611 611 611 611 611 611 611 549 611 611 611 611 611 556 611 556".split(" ").map(Number) },
  serif: { font: "Times-Roman", widths: "250 333 408 500 500 833 778 180 333 333 500 564 250 333 250 278 500 500 500 500 500 500 500 500 500 500 278 278 564 564 564 444 921 722 667 667 722 611 556 722 722 333 389 722 611 889 722 722 556 722 667 556 611 722 722 944 722 722 611 333 278 333 469 500 333 444 500 444 500 444 333 500 500 278 278 500 278 778 500 500 500 500 333 389 278 500 500 722 500 500 444 480 200 480 541 0 744 0 333 500 444 1000 500 500 333 1000 556 333 889 0 611 0 0 333 333 444 444 350 500 1000 333 980 389 333 722 0 444 722 250 333 500 500 500 500 200 500 333 760 276 500 564 0 760 333 400 549 300 300 333 576 453 250 333 300 310 500 750 750 750 444 722 722 722 722 722 722 889 667 611 611 611 611 333 333 333 333 722 722 722 722 722 722 722 564 722 722 722 722 722 722 556 500 444 444 444 444 444 444 667 444 444 444 444 444 278 278 278 278 500 500 500 500 500 500 500 549 500 500 500 500 500 500 500 500".split(" ").map(Number) },
  italic: { font: "Times-Italic", widths: "250 333 420 500 500 833 778 214 333 333 500 675 250 333 250 278 500 500 500 500 500 500 500 500 500 500 333 333 675 675 675 500 920 611 611 667 722 611 611 722 722 333 444 667 556 833 667 722 611 722 611 500 556 722 611 833 611 556 556 389 278 389 422 500 333 500 500 444 500 444 278 500 500 278 278 444 278 722 500 500 500 500 389 389 278 500 444 667 444 444 389 400 275 400 541 0 744 0 333 500 556 889 500 500 333 1000 500 333 944 0 556 0 0 333 333 556 556 350 500 889 333 980 389 333 667 0 389 556 250 389 500 500 500 500 275 500 333 760 276 500 675 0 760 333 400 549 300 300 333 576 523 250 333 300 310 500 750 750 750 500 611 611 611 611 611 611 889 667 611 611 611 611 333 333 333 333 722 667 722 722 722 722 722 675 722 722 722 722 722 556 611 500 500 500 500 500 500 500 667 444 444 444 444 444 278 278 278 278 500 500 500 500 500 500 500 549 500 500 500 500 500 444 500 444".split(" ").map(Number) },
};
const FONT_KEYS = Object.keys(PDF_FONTS);

const CP1252 = Object.fromEntries([..."€\u0000‚ƒ„…†‡ˆ‰Š‹Œ\u0000Ž\u0000\u0000‘’“”•–—˜™š›œ\u0000žŸ"].map((letter, i) => [letter, 128 + i]));
const PLAIN = { "ł": "l", "Ł": "L", "đ": "d", "Đ": "D", "ı": "i", "\u202f": "\u00a0", "\u2011": "-" };

/** Texte → numéros de lettres. Une lettre absente de ces polices perd son accent (« ş » devient « s »). */
function pdfCodes(text) {
  return [...text.normalize("NFC")].flatMap((letter) => {
    const plain = PLAIN[letter] || letter;
    if (CP1252[plain]) return [CP1252[plain]];
    const code = plain.codePointAt(0);
    if ((code >= 32 && code < 127) || (code >= 160 && code < 256)) return [code];
    if (/\s/.test(plain)) return [32];
    const bare = plain.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    return bare !== plain && /^[ -~]+$/.test(bare) ? [...bare].map((one) => one.charCodeAt(0)) : [63];
  });
}

const pdfWidth = (text, font, size) => pdfCodes(text).reduce((sum, code) => sum + PDF_FONTS[font].widths[code - 32], 0) * size / 1000;

/** « **Acompte** : 360 € » → morceaux de texte, gras ou non. */
const boldParts = (text) => text.split("**").map((part, i) => ({ text: part, bold: i % 2 === 1 })).filter((part) => part.text);

/** Coupe un texte en lignes qui tiennent dans la largeur ; chaque ligne est une suite de mots avec leur police. */
function pdfLines(text, width, size, allBold = false) {
  const words = [];
  for (const { text: part, bold } of boldParts(text)) {
    // L'espace insécable n'est pas un endroit où couper.
    for (const piece of part.split(/( +)/).filter(Boolean)) {
      const font = bold || allBold ? "bold" : "regular";
      const last = words[words.length - 1];
      if (/^ +$/.test(piece)) words.push({ space: true, pieces: [{ text: " ", font }] });
      else if (last && !last.space) last.pieces.push({ text: piece, font });
      else words.push({ pieces: [{ text: piece, font }] });
    }
  }
  const lines = [[]];
  let used = 0;
  const add = (word, length) => { lines[lines.length - 1].push(...word.pieces); used += length; };
  for (const word of words) {
    const length = word.pieces.reduce((sum, piece) => sum + pdfWidth(piece.text, piece.font, size), 0);
    if (word.space) {
      if (used) add(word, length);
      continue;
    }
    if (used && used + length > width) { lines.push([]); used = 0; }
    if (length <= width) { add(word, length); continue; }
    // Un mot plus long que la ligne (une adresse e-mail, par exemple) est coupé où il faut.
    for (const { text: long, font } of word.pieces) {
      for (const letter of long) {
        const one = pdfWidth(letter, font, size);
        if (used + one > width) { lines.push([]); used = 0; }
        add({ pieces: [{ text: letter, font }] }, one);
      }
    }
  }
  return lines;
}

/** Les blocs du contrat → un PDF au format A4 (Blob). */
function contractPdf(blocks) {
  const [W, H, SIDE, BOTTOM] = [595.28, 841.89, 52, 64];
  const [INK, SOFT, GOLD, LINE, CREAM, DARK] = ["0.13 0.13 0.15", "0.42 0.42 0.44", "0.65 0.49 0.22", "0.87 0.83 0.75", "0.97 0.95 0.92", "0.08 0.075 0.06"];
  const SIZE = 9.6;
  const LEAD = 13.6;
  const inner = W - 2 * SIDE;
  const pages = [];
  let ops;
  let y;  // distance depuis le haut de la page

  const n = (value) => String(Math.round(value * 100) / 100);
  const hex = (text) => pdfCodes(text).map((code) => code.toString(16).padStart(2, "0")).join("");
  const write = (text, x, top, font, size, color = INK, spacing = 0) => ops.push(
    `BT ${color} rg /F${FONT_KEYS.indexOf(font)} ${n(size)} Tf ${n(spacing)} Tc ${n(x)} ${n(H - top)} Td <${hex(text)}> Tj ET`);
  const box = (x, top, width, height, color) => ops.push(`${color} rg ${n(x)} ${n(H - top - height)} ${n(width)} ${n(height)} re f`);
  const rule = (x1, top, x2, color = LINE) => ops.push(`${color} RG 0.7 w ${n(x1)} ${n(H - top)} m ${n(x2)} ${n(H - top)} l S`);
  const frame = (x, top, width, height, color = LINE) => ops.push(`${color} RG 0.7 w ${n(x)} ${n(H - top - height)} ${n(width)} ${n(height)} re S`);
  const centered = (text, top, font, size, color, spacing = 0) => {
    const width = pdfWidth(text, font, size) + spacing * (text.length - 1);
    write(text, (W - width) / 2, top, font, size, color, spacing);
  };
  const line = (parts, x, top, size, color) => {
    let at = x;
    for (const { text, font } of parts) { write(text, at, top, font, size, color); at += pdfWidth(text, font, size); }
  };

  const newPage = () => {
    ops = [];
    pages.push(ops);
    if (pages.length === 1) {
      box(0, 0, W, 122, DARK);
      centered("DIXIT MUSIC", 54, "regular", 22, "1 1 1", 6);
      rule(W / 2 - 20, 70, W / 2 + 20, GOLD);
      centered("Contrat de prestation : animation musicale de mariage", 96, "italic", 15, "1 1 1");
      y = 150;
    } else {
      box(0, 0, W, 38, DARK);
      write("DIXIT MUSIC", SIDE, 24, "regular", 10, "1 1 1", 3);
      const right = "Contrat de prestation : mariage";
      write(right, W - SIDE - pdfWidth(right, "regular", 8.5), 24, "regular", 8.5, "0.85 0.79 0.66");
      y = 64;
    }
    rule(SIDE, H - 42, W - SIDE);
    write("Paraphe des parties : ............   ............", SIDE, H - 28, "regular", 8, SOFT);
  };
  const need = (height) => { if (y + height > H - BOTTOM) newPage(); };

  const paragraph = (text, { x = SIDE, width = inner, before = null, gap = 5 } = {}) => {
    const lines = pdfLines(text, width, SIZE);
    // Ni une première ligne seule en bas de page, ni une dernière seule en haut.
    need(LEAD * Math.min(lines.length, lines.length === 3 ? 3 : 2));
    lines.forEach((parts, i) => {
      need(LEAD * (i === lines.length - 2 && lines.length > 3 ? 2 : 1));
      if (i === 0 && before) before(y + 10);
      line(parts, x, y + 10, SIZE, INK);
      y += LEAD;
    });
    y += gap;
  };

  const columns = (left, right, { minimum = 0, shade = false } = {}) => {
    const half = inner / 2;
    const cells = [left, right].map((texts) => texts.flatMap((text, i) => (i
      ? pdfLines(text, half - 24, 9).map((parts) => ({ parts }))
      : [{ title: text }])));
    const height = Math.max(minimum, Math.max(...cells.map((cell) => cell.length)) * 13.2 + 20);
    need(height);
    if (shade) box(SIDE, y, inner, height, CREAM);
    cells.forEach((cell, i) => {
      const x = SIDE + half * i;
      if (!shade) frame(x, y, half, height);
      cell.forEach((item, row) => {
        const top = y + 20 + row * 13.2;
        if (item.title) write(item.title, x + 12, top, "bold", 8.5, GOLD);
        else line(item.parts, x + 12, top, 9, INK);
      });
    });
    y += height + 12;
  };

  const draw = {
    parties: ({ left, right }) => { paragraph("**Entre les soussignés :**"); columns(left, right, { shade: true }); },
    h: ({ number, title }) => {
      need(74);  // le titre reste avec le début de son texte
      y += 9;
      write(number, SIDE, y + 13, "italic", 14, GOLD);
      write(title, SIDE + 24, y + 13, "bold", 12, INK);
      y += 24;
    },
    p: ({ text }) => paragraph(text),
    li: ({ text }) => paragraph(text, { x: SIDE + 14, width: inner - 14, gap: 3, before: (top) => write("•", SIDE + 3, top, "bold", 10, GOLD) }),
    check: ({ text, checked }) => paragraph(text, { x: SIDE + 18, width: inner - 18, before: (top) => {
      frame(SIDE + 1, top - 8.5, 9, 9, GOLD);
      if (checked) ops.push(`${INK} RG 1.4 w ${n(SIDE + 3)} ${n(H - top + 4)} m ${n(SIDE + 5)} ${n(H - top + 1.5)} l ${n(SIDE + 8.6)} ${n(H - top + 7)} l S`);
    } }),
    row: ({ label, value, strong }) => {
      const split = inner * 0.53;
      const labels = pdfLines(label, split - 14, 9.2, true);
      const values = pdfLines(value, inner - split, 9.2, strong);
      const height = Math.max(labels.length, values.length) * 12.6 + 9;
      need(height);
      labels.forEach((parts, i) => line(parts, SIDE + 2, y + 13 + i * 12.6, 9.2, INK));
      values.forEach((parts, i) => line(parts, SIDE + split, y + 13 + i * 12.6, 9.2, INK));
      y += height;
      rule(SIDE, y, W - SIDE);
      y += 3;
    },
    sign: ({ intro, left, right }) => {
      need(210);
      y += 9;
      write("Signatures", SIDE, y + 13, "bold", 12, INK);
      y += 26;
      intro.forEach((text) => paragraph(text));
      y += 4;
      columns(left, right, { minimum: 120 });
    },
  };

  newPage();
  blocks.forEach((block, i) => {
    if (i && blocks[i - 1].type === "row" && block.type !== "row") y += 8;
    draw[block.type](block);
  });
  pages.forEach((page, i) => {
    ops = page;
    const text = `Page ${i + 1} sur ${pages.length}`;
    write(text, W - SIDE - pdfWidth(text, "regular", 8), H - 28, "regular", 8, SOFT);
  });

  // Objets du PDF : 1 catalogue, 2 liste des pages, 3 titre, puis les polices, puis deux objets par page.
  const firstPage = 4 + FONT_KEYS.length;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R /Lang (fr-FR) >>",
    `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${firstPage + 2 * i} 0 R`).join(" ")}] >>`,
    `<< /Title <${hex("Contrat Dixit Music")}> >>`,
    ...FONT_KEYS.map((key) => `<< /Type /Font /Subtype /Type1 /BaseFont /${PDF_FONTS[key].font} /Encoding /WinAnsiEncoding`
      + ` /FirstChar 32 /LastChar 255 /Widths [${PDF_FONTS[key].widths.join(" ")}] >>`),
    ...pages.flatMap((page, i) => {
      const content = page.join("\n");
      const fonts = FONT_KEYS.map((_, f) => `/F${f} ${4 + f} 0 R`).join(" ");
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Resources << /Font << ${fonts} >> >> /Contents ${firstPage + 2 * i + 1} 0 R >>`,
        `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
      ];
    }),
  ];
  let file = "%PDF-1.4\n";
  const offsets = objects.map((object, i) => {
    const offset = file.length;
    file += `${i + 1} 0 obj\n${object}\nendobj\n`;
    return offset;
  });
  const end = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
    + offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")
    + `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${end}\n%%EOF\n`;
  return new Blob([file], { type: "application/pdf" });
}

/** Le même contrat, à relire dans la page. « el » vient de liens.js. */
function contractPreview(blocks) {
  const rich = (text) => boldParts(text).map((part) => (part.bold ? el("strong", { textContent: part.text }) : part.text));
  const column = ([title, ...texts]) => el("div", {}, el("p", { className: "contract-label", textContent: title }), ...texts.map((text) => el("p", {}, ...rich(text))));
  return blocks.map((block) => {
    if (block.type === "h") return el("h3", { textContent: `${Number(block.number)}. ${block.title}` });
    if (block.type === "row") return el("p", { className: "contract-row" }, el("span", { textContent: block.label }), el(block.strong ? "strong" : "span", { textContent: block.value }));
    if (block.type === "li") return el("p", { className: "contract-item" }, ...rich(block.text));
    if (block.type === "check") return el("p", {}, block.checked ? "☑ " : "☐ ", ...rich(block.text));
    if (block.type === "parties") return el("div", {}, column(block.left), column(block.right));
    if (block.type === "sign") return el("div", {}, ...block.intro.map((text) => el("p", { textContent: text })));
    return el("p", {}, ...rich(block.text));
  });
}
