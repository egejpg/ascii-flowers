// Yere ateşle yazılan yazı.
// Harfler çizgi yolu olarak tanımlı (kendi fontumuz, bu yüzden ş gibi harfler terminale
// hiç gitmez, sorun çıkarmaz). Kıvılcım yolu yazılış sırasıyla tutuşturur, ısı yukarı
// doğru dağılarak alev dillerini oluşturur (klasik "doom ateşi").

import { clamp, smooth, lerp, gurultu } from './matematik.js';
import { paketle, karistir, KALP_RENKLERI } from './renkler.js';

// ---------- font: x 0..w, y yukari; taban 0, kucuk harf boyu ~0.6, uzun harf 1 ----------

function yay(cx, cy, rx, ry, a0, a1, n = 14) {
  const p = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    p.push([cx + rx * Math.cos(a), cy + ry * Math.sin(a)]);
  }
  return p;
}

const S_CIZGI = [...yay(0.25, 0.45, 0.23, 0.15, 25, 270), ...yay(0.25, 0.15, 0.23, 0.15, 90, -150)];

const HARFLER = {
  ' ': { w: 0.38, c: [] },
  b: { w: 0.6, c: [[[0, 1], [0, 0]], yay(0.3, 0.3, 0.3, 0.3, 165, -165)] },
  e: { w: 0.6, c: [[[0.02, 0.3], [0.58, 0.3], ...yay(0.3, 0.3, 0.29, 0.3, 0, 320)]] },
  n: { w: 0.55, c: [[[0, 0.6], [0, 0]], [[0, 0.32], ...yay(0.27, 0.32, 0.27, 0.26, 180, 0), [0.54, 0]]] },
  l: { w: 0.2, c: [[[0.1, 1], [0.1, 0]]] },
  u: { w: 0.55, c: [[[0, 0.6], ...yay(0.27, 0.28, 0.27, 0.28, 180, 360), [0.54, 0.6]], [[0.54, 0.6], [0.54, 0]]] },
  r: { w: 0.4, c: [[[0, 0.6], [0, 0]], [[0, 0.3], ...yay(0.25, 0.3, 0.25, 0.28, 180, 70)]] },
  m: {
    w: 0.85,
    c: [
      [[0, 0.6], [0, 0]],
      [[0, 0.34], ...yay(0.21, 0.34, 0.21, 0.24, 180, 0), [0.42, 0]],
      [[0.42, 0.34], ...yay(0.63, 0.34, 0.21, 0.24, 180, 0), [0.84, 0]],
    ],
  },
  s: { w: 0.5, c: [S_CIZGI] },
  'ş': { w: 0.5, c: [S_CIZGI, [[0.25, 0], [0.25, -0.08], [0.33, -0.12], [0.3, -0.2], [0.17, -0.22]]] },
  o: { w: 0.6, c: [yay(0.3, 0.3, 0.3, 0.3, 90, 450)] },
  a: { w: 0.6, c: [yay(0.27, 0.3, 0.27, 0.3, 20, 340), [[0.56, 0.6], [0.56, 0]]] },
  i: { w: 0.2, c: [[[0.1, 0.6], [0.1, 0]], [[0.1, 0.8], [0.1, 0.84]]] },
  '?': { w: 0.5, c: [[...yay(0.25, 0.75, 0.22, 0.2, 160, -60), [0.25, 0.42], [0.25, 0.25]], [[0.25, 0.04], [0.25, 0]]] },
  '!': { w: 0.2, c: [[[0.1, 1], [0.1, 0.25]], [[0.1, 0.04], [0.1, 0]]] },
};
const DAR = 0.85; // harfleri biraz daralt
const ARA = 0.13; // harf arasi

function genislik(str) {
  let w = 0;
  for (let i = 0; i < str.length; i++) w += (HARFLER[str[i]] || HARFLER[' ']).w * DAR + (i ? ARA : 0);
  return w;
}

// ---------- renkler ----------

const ATES = [
  '#1a0200', '#3d0600', '#661000', '#911c00', '#b82e00', '#d84a04', '#ee6a10',
  '#fa8c22', '#ffad3d', '#ffc95f', '#ffe08f', '#fff2c8', '#ffffff',
].map((h) => paketle([parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]));
const atesRenk = (h) => ATES[clamp(Math.round(h * (ATES.length - 1)), 0, ATES.length - 1)];
const ALEV_KAR = ['\'', '\'', '^', '^', '*', '*', '%', '%', '#'];
const SICAK = paketle([255, 140, 50]);
const BENZIN = paketle([58, 34, 16]);
const DUMAN = paketle([92, 82, 82]);
const ZEMIN = [paketle([46, 14, 2]), paketle([78, 26, 4]), paketle([118, 42, 8]), paketle([160, 62, 14])];

// ---------- zaman cizelgesi (T0'a gore saniye) ----------

const KADRAJ = 1.6;    // kamera geri cekilir
const KIVILCIM = 1.0;  // ilk kivilcim belirir
const TUTUS = 1.9;     // yol tutusmaya baslar
const YOL_SURE = 3.8;  // tum yazinin tutusma suresi
const HARLI = 3.2;     // tutustuktan sonra harli yanma
const SAKINLES = 2.5;  // sakin aleve gecis
const ADIM = 1 / 30;

export class AtesYazisi {
  constructor(ayar, baslangic) {
    this.metin = (ayar.atesYazisi ?? '').toLocaleLowerCase('tr');
    this.acik = ayar.ates !== false && this.metin.trim().length > 0;
    this.T0 = baslangic;
    this.kalpKar = ayar.ascii ? '*' : '♥';
    this.kivilcimlar = [];
  }

  // ---------- yerlesim ----------

  boyutla(yer) {
    this.yer = yer;
    if (!this.acik) return;
    const { cols, rows } = yer;
    const secenekler = [[this.metin]];
    const bosluklar = [...this.metin.matchAll(/ /g)].map((m) => m.index);
    if (bosluklar.length) {
      // iki satira bol: en dengeli bosluktan
      let en = null;
      for (const b of bosluklar) {
        const s = [this.metin.slice(0, b), this.metin.slice(b + 1)];
        const m = Math.max(genislik(s[0]), genislik(s[1]));
        if (!en || m < en.m) en = { s, m };
      }
      secenekler.push(en.s);
    }
    // Okunurluk once: harf boyu satir cinsinden belirlenir. Zemin hissi icin harfler
    // hafif yatik (dikeyde ezik), ustleri daralir; arkadaki satir daha kucuk.
    const DARALMA = 0.025, ARKA = 0.78;
    let iyi = null;
    for (const satirlar of secenekler) {
      const n = satirlar.length;
      const olcek = satirlar.map((_, i) => (i === n - 1 ? 1 : ARKA)); // ilk satirlar arkada
      const W = satirlar.map(genislik);
      // E: on satirda bir em'in satir cinsinden boyu (1 em yatayda 2E sutun)
      let E = Math.min(rows * 0.17, (0.94 * cols) / Math.max(...W.map((w, i) => 2 * w * olcek[i])));
      // YATIK < 1: harfler yere yatik (ezik). Kucuk ekranda okunurluk icin dikeyde uzat.
      let YATIK = clamp(4.5 / (0.6 * E), 0.82, 1.6);
      const bant = (e, y) => e * (0.25 + y + (n - 1) * (ARKA * y + 0.45)) + 1;
      const azami = rows * 0.42;
      if (bant(E, YATIK) > azami) YATIK = Math.max(0.82, YATIK * (azami / bant(E, YATIK)));
      if (bant(E, YATIK) > azami) E *= azami / bant(E, YATIK);
      if (!iyi || E > iyi.E * 1.04) iyi = { satirlar, olcek, W, E, YATIK, bant: bant(E, YATIK) };
    }
    const YATIK = iyi.YATIK;
    const n = iyi.satirlar.length;
    const yAlt = rows - 1.5;
    const taban = [];
    let yb = yAlt - 0.25 * iyi.E; // on satirin tabani (kuyruk payi)
    for (let i = n - 1; i >= 0; i--) {
      taban[i] = yb;
      yb -= iyi.E * iyi.olcek[i] * YATIK + iyi.E * 0.45;
    }
    this.duzen = { ...iyi, cx: cols / 2, bantUst: yAlt - iyi.bant };

    // yollari ekrana yerlestir: her ornek [x, y, sira]
    const P = (si, X, gy) => {
      const e = iyi.E * iyi.olcek[si];
      const dar = 1 - DARALMA * gy;
      return [this.duzen.cx + X * 2 * e * dar, taban[si] - gy * e * YATIK];
    };
    const ornekler = [];
    let uzunluk = 0, onceki = null;
    iyi.satirlar.forEach((satir, si) => {
      let x = -iyi.W[si] / 2;
      for (const ch of satir) {
        const g = HARFLER[ch] || HARFLER[' '];
        for (const cizgi of g.c) {
          for (let i = 0; i < cizgi.length; i++) {
            const nok = P(si, x + cizgi[i][0] * DAR, cizgi[i][1]);
            if (i === 0) {
              // yeni cizgiye atlarken ates biraz yol alir (bosta bekleme gibi)
              if (onceki) uzunluk += Math.hypot(nok[0] - onceki[0], (nok[1] - onceki[1]) * 2) * 0.3;
              ornekler.push([nok[0], nok[1], uzunluk]);
            } else {
              const L = Math.hypot(nok[0] - onceki[0], (nok[1] - onceki[1]) * 2);
              const k = Math.max(1, Math.ceil(L / 0.4));
              for (let j = 1; j <= k; j++) {
                ornekler.push([onceki[0] + ((nok[0] - onceki[0]) * j) / k, onceki[1] + ((nok[1] - onceki[1]) * j) / k, uzunluk + (L * j) / k]);
              }
              uzunluk += L;
            }
            onceki = nok;
          }
        }
        x += g.w * DAR + ARA;
      }
    });
    this.ornekler = ornekler.map(([x, y, s]) => [x, y, uzunluk ? s / uzunluk : 0]);

    // yakit hucreleri (cizgiler 2 sutun kalinliginda)
    // Her ornek bir orta hucre (en sicak) ve yanlarinda kenar hucreleri isaretler.
    const N = cols * rows;
    this.sira = new Float32Array(N).fill(2);
    this.govde = new Float32Array(N);
    const kenarlar = iyi.E >= 6.5 ? [[0, 1], [-1, 0.55], [1, 0.8], [2, 0.5]] : iyi.E >= 4.5 ? [[0, 1], [1, 0.6]] : [[0, 1]];
    for (const [x, y, s] of this.ornekler) {
      const px = Math.round(x), py = Math.round(y);
      for (const [dx, g] of kenarlar) {
        const xx = px + dx;
        if (xx < 0 || xx >= cols || py < 0 || py >= rows) continue;
        const k = py * cols + xx;
        if (s < this.sira[k]) this.sira[k] = s;
        if (g > this.govde[k]) this.govde[k] = g;
      }
    }
    this.yakit = [];
    for (let k = 0; k < N; k++) if (this.sira[k] < 2) this.yakit.push(k);
    // yere vuran isik: harflerin cevresi (biraz daha cok alti)
    this.zemin = new Float32Array(N);
    this.zeminSira = new Float32Array(N).fill(2);
    const RX = Math.max(3, iyi.E * 0.7), RY = Math.max(1.5, iyi.E * 0.25);
    for (const k of this.yakit) {
      const x0 = k % cols, y0 = (k / cols) | 0;
      for (let dy = -Math.ceil(RY * 0.6); dy <= Math.ceil(RY * 1.4); dy++) {
        for (let dx = -Math.ceil(RX); dx <= Math.ceil(RX); dx++) {
          const xx = x0 + dx, yy = y0 + dy;
          if (xx < 0 || xx >= cols || yy < 0 || yy >= rows) continue;
          const k2 = yy * cols + xx;
          if (this.sira[k2] < 2) continue;
          const d = Math.hypot(dx / RX, dy / RY);
          if (d >= 1) continue;
          if (1 - d > this.zemin[k2]) this.zemin[k2] = 1 - d;
          if (this.sira[k] < this.zeminSira[k2]) this.zeminSira[k2] = this.sira[k];
        }
      }
    }
    this.isi = new Float32Array(N);
    this.isi2 = new Float32Array(N);
    this.yUst = Math.max(0, Math.floor(this.duzen.bantUst) - 14);
    this.simT = null;
    this.kivilcimlar = [];
    this.dumanlar = [];

    // buketin hedef kadraji: yazinin ustundeki alana sigsin
    const bosluk = Math.max(6, this.duzen.bantUst - yer.ust + rows * 0.06);
    this.hedefZum = Math.min(1, bosluk / (2.25 * yer.sy));
    this.hedefCy = yer.ust + bosluk * 0.5;
  }

  // ---------- zaman ----------

  ilerleme(t) { return clamp((t - this.T0 - TUTUS) / YOL_SURE, 0, 1); }

  // 1: harli, 0: sakin
  harlilik(t) {
    const bitis = this.T0 + TUTUS + YOL_SURE + HARLI;
    return 1 - smooth(bitis, bitis + SAKINLES, t);
  }

  // Yazi tutusurken buket yavaslar, odak yazida kalsin; sonra sakin bir hizla doner
  donmeCarpani(t) {
    if (!this.acik) return 1;
    const sakin = this.T0 + TUTUS + YOL_SURE + HARLI;
    return lerp(lerp(1, 0.25, smooth(this.T0, this.T0 + KADRAJ, t)), 0.6, smooth(sakin, sakin + SAKINLES + 2, t));
  }

  // Kamerayi yazi icin geri ceker
  kadraj(kam, t) {
    if (!this.acik) return kam;
    const e = smooth(this.T0, this.T0 + KADRAJ, t);
    if (e <= 0) return kam;
    const z = lerp(1, this.hedefZum, e);
    kam.sx *= z;
    kam.sy *= z;
    kam.cy = lerp(kam.cy, this.hedefCy, e);
    return kam;
  }

  // ---------- simulasyon ----------

  adim(t) {
    const { cols } = this.yer;
    const p = this.ilerleme(t);
    const H = this.harlilik(t);
    const sonmeH = lerp(0.52, 0.16, H); // harliyken alevler uzun, sakinken bir satir
    const isi = this.isi, yeni = this.isi2;
    const rows = this.yer.rows;
    // isi yukari dagilir
    for (let y = this.yUst; y < rows - 1; y++) {
      const o = y * cols, alt = o + cols;
      for (let x = 0; x < cols; x++) {
        const r = Math.random();
        const sx = Math.min(cols - 1, Math.max(0, x + ((r * 3) | 0) - 1));
        const kaynak = isi[alt + sx] * 0.7 + isi[alt + x] * 0.3;
        const v = kaynak - Math.random() * sonmeH;
        yeni[o + x] = v > 0 ? v : 0;
      }
    }
    yeni.fill(0, (rows - 1) * cols);
    // tutusmus yakit hucreleri kaynak
    const tYol = this.T0 + TUTUS;
    for (const k of this.yakit) {
      const s = this.sira[k];
      if (p <= 0 || s > p) continue;
      const yas = t - (tYol + s * YOL_SURE);
      const parlama = yas < 0.3 ? (0.3 - yas) * 1.5 : 0;
      const x = k % cols, y = (k / cols) | 0;
      // alev dilleri: kaynak gucu yatayda yavasca dalgalanir
      const dil = 0.55 + 0.9 * gurultu(x * 0.22, t * 1.6 + y * 0.05);
      yeni[k] = this.govde[k] * (lerp(0.5, 1.05, H) * lerp(0.85, dil, 0.4 + 0.6 * H) + (Math.random() - 0.3) * 0.2) + parlama;
      // kivilcim ve duman
      if (Math.random() < lerp(0.004, 0.02, H)) this.kivilcimEkle(x, y);
      if (Math.random() < lerp(0.0015, 0.006, H)) this.dumanEkle(x, y - (2 + Math.random() * lerp(2, 6, H)));
    }
    this.isi = yeni;
    this.isi2 = isi;
    // kivilcimlar
    for (const s of this.kivilcimlar) {
      s.omur -= ADIM;
      s.x += s.vx * ADIM;
      s.y += s.vy * ADIM;
      if (s.kalp) { s.vy *= 0.995; s.vx = Math.sin((t + s.faz) * 2) * 1.2; }
      else {
        s.vy += 2.5 * ADIM; // hafif yavaslar
        if (!s.donustu && s.omur < s.donusum) {
          s.donustu = true;
          if (Math.random() < 0.18) { s.kalp = true; s.omur = 2.5 + Math.random() * 1.5; s.vy = -2.2 - Math.random(); s.renk = KALP_RENKLERI[(Math.random() * KALP_RENKLERI.length) | 0]; }
        }
      }
    }
    this.kivilcimlar = this.kivilcimlar.filter((s) => s.omur > 0 && s.y > 0);
    for (const d of this.dumanlar) {
      d.omur -= ADIM;
      d.y += d.vy * ADIM;
      d.x += (Math.sin(t * 1.3 + d.faz) * 0.6 + d.vx) * ADIM;
    }
    this.dumanlar = this.dumanlar.filter((d) => d.omur > 0 && d.y > 0);
  }

  dumanEkle(x, y) {
    if (this.dumanlar.length > 80) return;
    const omur = 1.5 + Math.random() * 1.5;
    this.dumanlar.push({ x: x + (Math.random() - 0.5) * 2, y, vx: (Math.random() - 0.5) * 0.8, vy: -1.6 - Math.random() * 1.4, omur, omur0: omur, faz: Math.random() * 10 });
  }

  kivilcimEkle(x, y) {
    if (this.kivilcimlar.length > 120) return;
    const omur = 0.7 + Math.random() * 1.0;
    this.kivilcimlar.push({
      x: x + Math.random() - 0.5, y: y - 1, vx: (Math.random() - 0.5) * 3, vy: -5 - Math.random() * 6,
      omur, omur0: omur, donusum: omur * 0.45, kalp: false, faz: Math.random() * 10,
    });
  }

  guncelle(t) {
    if (!this.acik || t < this.T0 + KIVILCIM) return;
    if (this.simT === null || t - this.simT > 1.5) this.simT = Math.max(this.T0 + KIVILCIM, t - 1.5);
    while (this.simT + ADIM <= t) {
      this.simT += ADIM;
      this.adim(this.simT);
    }
  }

  // ---------- cizim ----------

  ciz(c, t) {
    if (!this.acik || t < this.T0) return;
    const { cols, rows } = this.yer;
    const H = this.harlilik(t);
    const p = this.ilerleme(t);
    const isi = this.isi;

    // alevin buketi aydinlatmasi
    if (p > 0) {
      const pir = 0.85 + 0.15 * Math.sin(t * 17) * Math.sin(t * 7.3);
      const g = Math.min(1, p * 2) * lerp(0.22, 0.42, H) * pir;
      const y1 = this.duzen.bantUst, y0 = y1 - rows * 0.45;
      for (let y = Math.max(0, Math.floor(y0)); y < Math.min(rows, Math.ceil(y1) + 2); y++) {
        const w = g * smooth(y0, y1, y);
        if (w <= 0.01) continue;
        for (let x = 0, k = y * cols; x < cols; x++, k++) {
          if (c.z[k] !== -Infinity) c.renk[k] = karistir(c.renk[k], SICAK, w);
        }
      }
    }

    // duman (en arkada, sadece bos yerlere)
    for (const d of this.dumanlar) {
      const px = Math.round(d.x), py = Math.round(d.y);
      if (px < 0 || px >= cols || py < 0 || py >= rows) continue;
      const k = py * cols + px;
      if (c.z[k] !== -Infinity || c.ch[k] !== ' ') continue;
      const a = d.omur / d.omur0;
      c.ch[k] = a > 0.6 ? '~' : a > 0.3 ? ':' : '.';
      c.renk[k] = karistir(0x000000, DUMAN, Math.min(1, a * 1.4) * lerp(0.5, 1, H));
    }

    const tk = t - this.T0 - KIVILCIM;
    const pir = (x, y) => gurultu(x * 0.35 + y * 0.2, t * 6 + y * 0.5);

    // yere vuran isik
    if (p > 0) {
      for (let y = this.yUst; y < rows; y++) {
        for (let x = 0, k = y * cols; x < cols; x++, k++) {
          const z = this.zemin[k];
          if (z <= 0 || this.zeminSira[k] > p || c.z[k] !== -Infinity) continue;
          const v = z * (0.55 + 0.45 * pir(x * 0.5, y)) * lerp(0.7, 1, H);
          if (v < 0.2) continue;
          c.ch[k] = v > 0.6 ? ',' : '.';
          c.renk[k] = ZEMIN[clamp((v * ZEMIN.length) | 0, 0, ZEMIN.length - 1)];
        }
      }
    }

    // alevler ve yanan harfler
    for (let y = this.yUst; y < rows; y++) {
      for (let x = 0, k = y * cols; x < cols; x++, k++) {
        const s = this.sira[k];
        if (s < 2) {
          if (p > 0 && s <= p) {
            // harfin ici yaniyor: orta beyaz-sari, kenar turuncu, surekli titrer
            const yas = t - (this.T0 + TUTUS + s * YOL_SURE);
            const g = this.govde[k] * (0.72 + 0.38 * pir(x, y)) * lerp(0.86, 1, H) + (yas < 0.3 ? 0.3 - yas : 0);
            c.ch[k] = g > 0.92 ? '@' : g > 0.76 ? '#' : g > 0.6 ? '%' : '*';
            c.renk[k] = atesRenk(0.42 + 0.58 * Math.min(1, g));
            continue;
          }
          if (tk >= 0) {
            // benzin izi: tutusmadan once koyu, islak bir iz
            c.ch[k] = '.';
            c.renk[k] = karistir(0x000000, BENZIN, clamp(tk / 0.6, 0, 1));
            continue;
          }
        }
        const h = isi[k];
        if (h < 0.16) continue;
        c.ch[k] = ALEV_KAR[clamp((h * ALEV_KAR.length) | 0, 0, ALEV_KAR.length - 1)];
        // alev govdesi turuncu, uclara dogru koyu kirmizi
        c.renk[k] = atesRenk(Math.min(0.66, 0.08 + h * 0.62));
      }
    }

    // kivilcimlar ve kalbe donusenler
    for (const s of this.kivilcimlar) {
      const px = Math.round(s.x), py = Math.round(s.y);
      if (px < 0 || px >= cols || py < 0 || py >= rows) continue;
      const k = py * cols + px;
      if (s.kalp) {
        if (c.z[k] !== -Infinity) continue; // kalpler buketin arkasinda kalsin
        c.ch[k] = this.kalpKar;
        c.renk[k] = karistir(0x000000, s.renk, Math.min(1, s.omur));
      } else {
        const a = s.omur / s.omur0;
        c.ch[k] = a > 0.6 ? '*' : a > 0.3 ? '\'' : '.';
        c.renk[k] = atesRenk(0.35 + a * 0.6);
      }
    }

    // ilk kivilcim: yolun basinda yanip soner, sonra tutusma onunde ilerler
    if (tk >= 0 && p < 1) {
      const i = Math.min(this.ornekler.length - 1, Math.floor(p * (this.ornekler.length - 1)));
      let j = i;
      while (j < this.ornekler.length - 1 && this.ornekler[j][2] < p) j++;
      const [x, y] = this.ornekler[p > 0 ? j : 0];
      const yanip = p > 0 || Math.sin(tk * 18) > -0.3;
      const px = Math.round(x), py = Math.round(y);
      if (yanip && px >= 0 && px < cols && py >= 0 && py < rows) {
        c.ch[py * cols + px] = '*';
        c.renk[py * cols + px] = ATES[ATES.length - 1];
        if (py > 0) { c.ch[(py - 1) * cols + px] = '\''; c.renk[(py - 1) * cols + px] = ATES[9]; }
      }
    }
  }
}
