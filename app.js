const $ = id => document.getElementById(id);
const rp = n => 'Rp' + Math.round(n).toLocaleString('id-ID');
const ambil = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const taruh = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { info('Gagal menyimpan: penyimpanan penuh atau diblokir.'); return false; } };
let data = ambil('cd_data', []), belajar = ambil('cd_belajar', {});
let bulan = tanggalLokal().slice(0, 7);
const idBaru = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function el(tag, attr = {}, ...anak) {
  const e = Object.assign(document.createElement(tag), attr);
  e.append(...anak);
  return e;
}
function pilihKategori(nilai, ubah) {
  const s = el('select', { ariaLabel: 'Kategori' }, ...Object.keys(KATEGORI).map(k => el('option', { value: k, textContent: k })));
  s.value = nilai; s.onchange = () => ubah(s.value);
  return s;
}
let waktuInfo;
function info(pesan, urungkan) {
  clearTimeout(waktuInfo);
  // pesan hilang sendiri, kecuali yang masih berproses ("Membaca foto…")
  if (pesan && !pesan.endsWith('…')) waktuInfo = setTimeout(() => $('info').replaceChildren(), 7000);
  $('info').replaceChildren(...(pesan ? [pesan] : []));
  if (urungkan) $('info').append(' ', el('button', { textContent: 'Urungkan', onclick: urungkan }));
}
const simpan = () => { taruh('cd_data', data); gambar(); if (typeof sinkron === 'function') sinkron(); };
function hapus(ids) {
  taruh('cd_hapus', [...ambil('cd_hapus', []), ...ids]);
  data = data.filter(x => !ids.includes(x.id)); simpan();
}

function gambar() {
  const [y, m] = bulan.split('-').map(Number);
  $('bulan').textContent = new Date(y, m - 1).toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
  const isi = data.filter(d => d.tanggal.startsWith(bulan)).sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.id.localeCompare(a.id));
  const keluar = isi.filter(d => !masuk(d));
  const total = jumlahkan(keluar), pendapatan = jumlahkan(isi.filter(masuk));
  $('total').textContent = rp(total);
  const rpSisa = n => (n < 0 ? '−' : '') + rp(Math.abs(n));
  const tulis = (id, n) => { $(id).textContent = rpSisa(n); $(id).classList.toggle('minus', n < 0); };
  tulis('vMasuk', pendapatan);
  tulis('vSisa', pendapatan - total);
  tulis('vSaldo', data.filter(d => d.tanggal.slice(0, 7) <= bulan).reduce((s, d) => s + (masuk(d) ? d.jumlah : -d.jumlah), 0));
  gambarDonat(total, data.filter(d => d.tanggal.slice(0, 7) <= bulan).reduce((s, d) => s + (masuk(d) ? d.jumlah : -d.jumlah), 0));
  const hariIni = keluar.filter(d => d.tanggal === tanggalLokal()).reduce((s, d) => s + d.jumlah, 0);
  $('ringkas').textContent = `${keluar.length} transaksi` + (bulan === tanggalLokal().slice(0, 7) ? ` · hari ini ${rp(hariIni)}` : '');

  gambarGrafik(keluar, total);

  gambarAnggaran(keluar);
  const tampil = saring(isi);
  $('list').replaceChildren(...tampil.map(d => el('div', { className: 'item row' },
    el('div', {},
      el('div', { textContent: d.ket }),
      el('div', { className: 'sub', textContent: new Date(d.tanggal + 'T00:00').toLocaleDateString('id-ID', { day: 'numeric', month: 'short', ...($('fRentang').value === 'semua' && { year: 'numeric' }) }) + ' · ' + d.kategori + (d.oleh ? ' · ' + d.oleh : '') })),
    el('div', {}, el('strong', { className: masuk(d) ? 'plus' : '', textContent: (masuk(d) ? '+' : '') + rp(d.jumlah) }),
      el('button', { className: 'x', textContent: '✎', ariaLabel: 'Ubah', onclick: () => ubah(d) })))));
}

function tambah(baru) {
  const ids = baru.map(x => { x.kirim = idBaru(); x.oleh = ambil('cd_nama', '') || undefined; return (x.id = idBaru()); });
  data.push(...baru);
  bulan = baru[0].tanggal.slice(0, 7);
  simpan();
  const ringkas = baru.length > 3 ? `${baru.length} transaksi dicatat` + [['keluar', baru.filter(x => !masuk(x))], ['masuk', baru.filter(masuk)]].filter(([, a]) => a.length).map(([n, a]) => `, ${n} ${rp(jumlahkan(a))}`).join('') : baru.map(x => `${x.ket} ${rp(x.jumlah)} → ${x.kategori}`).join('; ');
  info('✓ ' + ringkas + peringatan(baru), () => { hapus(ids); info('Dibatalkan.'); });
}

$('bSimpan').onclick = () => {
  const baru = uraikan($('teks').value, belajar);
  if (!baru.length) return info('Nominalnya belum ketemu. Contoh: 2000 parkir');
  baru.forEach(x => delete x.ditebak);
  $('teks').value = '';
  panel(false);
  tambah(baru);
};
$('teks').onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); $('bSimpan').click(); } };

// ---- Foto ----
async function kecilkan(file) {
  const img = await createImageBitmap(file);
  const s = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = el('canvas', { width: img.width * s, height: img.height * s });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85).split(',')[1];
}
async function bacaFoto(file) {
  info('Membaca foto…');
  try {
    const kategori = Object.keys(KATEGORI);
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { bukaMasuk(); return info('Masuk dulu untuk membaca foto.'); }
    const { data: h, error } = await sb.functions.invoke('baca', { body: { foto: await kecilkan(file) } });
    if (error) {
      const r = error.context;
      if (r?.status === 404) throw new Error('fungsi "baca" belum dipasang di Supabase');
      const isi = await r?.json?.().catch(() => null);
      throw new Error(isi?.error || isi?.message || error.message);
    }
    const tgl = /^\d{4}-\d{2}-\d{2}$/.test(h.tanggal) && h.tanggal <= tanggalLokal() ? h.tanggal : tanggalLokal();
    const item = (h.item || []).map(x => ({ ket: String(x.ket || 'struk'), jumlah: Math.round(+x.jumlah) || 0, kategori: kategori.includes(x.kategori) ? x.kategori : 'Lainnya', tanggal: tgl })).filter(x => x.jumlah > 0);
    if (!item.length) return info('Tidak ada pengeluaran yang terbaca dari foto itu.');
    info('');
    cek(item, +h.total || 0);
  } catch (e) {
    info(navigator.onLine ? 'Gagal membaca foto: ' + e.message : 'Sedang offline. Baca foto butuh internet.');
  }
}
function cek(item, total) {
  const hitung = () => {
    const s = item.reduce((a, x) => a + x.jumlah, 0);
    $('selisih').textContent = total && s !== total ? `Perhatian: jumlah item ${rp(s)}, total di struk ${rp(total)}.` : '';
  };
  $('cekList').replaceChildren(...item.map(x => el('div', { className: 'edit' },
    el('input', { value: x.ket, ariaLabel: 'Keterangan', oninput: e => x.ket = e.target.value }),
    el('input', { type: 'number', value: x.jumlah, ariaLabel: 'Jumlah', oninput: e => { x.jumlah = Math.round(+e.target.value) || 0; hitung(); } }),
    pilihKategori(x.kategori, k => x.kategori = k))));
  hitung();
  $('cekOk').onclick = () => { $('dCek').close(); const ok = item.filter(x => x.jumlah > 0); if (ok.length) tambah(ok); };
  $('dCek').showModal();
}
$('cekBatal').onclick = () => $('dCek').close();
function panel(buka) {
  $('dock').hidden = !buka; $('bBuka').hidden = buka;
  if (buka) $('teks').focus();
}
$('bBuka').onclick = () => panel(true);
$('bTutup').onclick = () => panel(false);
$('bKamera').onclick = () => { panel(false); $('kamera').click(); };
$('bGaleri').onclick = () => { panel(false); $('galeri').click(); };
for (const id of ['kamera', 'galeri']) $(id).onchange = e => { const f = e.target.files[0]; e.target.value = ''; if (f) bacaFoto(f); };

// ---- Pengaturan, ekspor, cadangan ----
$('bSet').onclick = () => $('dSet').showModal();
$('setOk').onclick = () => $('dSet').close();
$('bUnduh').onclick = () => $('dUnduh').showModal();
$('unduhTutup').onclick = () => $('dUnduh').close();
function unduh(nama, isi, tipe) {
  const a = el('a', { href: URL.createObjectURL(new Blob([isi], { type: tipe })), download: nama });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
$('bCsv').onclick = () => {
  const q = v => `"${String(v).replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
  unduh(`pengeluaran-${bulan}.csv`, '\ufefftanggal;keterangan;kategori;jumlah;dicatat oleh\n' + data.filter(d => d.tanggal.startsWith(bulan)).map(d => [d.tanggal, q(d.ket), q(d.kategori), d.jumlah, q(d.oleh || '')].join(';')).join('\n'), 'text/csv');
};
$('bCadang').onclick = () => unduh(`cadangan-catatduit-${tanggalLokal()}.json`, JSON.stringify({ data, belajar }), 'application/json');
$('bPulih').onclick = () => $('pulih').click();
$('pulih').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const j = JSON.parse(await f.text());
    const sah = j.data.filter(d => d && typeof d.id === 'string' && typeof d.ket === 'string' && Number.isFinite(d.jumlah) && /^\d{4}-\d{2}-\d{2}$/.test(d.tanggal) && d.kategori in KATEGORI);
    const ada = new Set(data.map(d => d.id));
    const baru = sah.filter(d => !ada.has(d.id));
    data.push(...baru.map(d => ({ ...d, jumlah: Math.round(d.jumlah), kirim: idBaru() }))); Object.assign(belajar, j.belajar); taruh('cd_belajar', belajar); taruh('cd_kamus_antre', { ...ambil('cd_kamus_antre', {}), ...j.belajar }); simpan();
    $('dUnduh').close(); info(`${baru.length} catatan dipulihkan.`);
  } catch { $('dUnduh').close(); info('File cadangan tidak valid.'); }
};
$('prev').onclick = () => geser(-1);
$('next').onclick = () => geser(1);
function geser(n) { const [y, m] = bulan.split('-').map(Number); bulan = tanggalLokal(new Date(y, m - 1 + n, 1)).slice(0, 7); gambar(); }

const IKON = { 'Makan & Minum':'🍜', 'Transportasi':'🛵', 'Belanja':'🛍️', 'Rumah Tangga':'🏠', 'Tagihan':'🧾', 'Kesehatan':'💊', 'Pendidikan':'📚', 'Hiburan':'🎮', 'Sosial & Sedekah':'🤝', 'Lainnya':'📦', 'Jajan':'🧋', 'Pemasukan':'💰' };
const masuk = d => d.kategori === 'Pemasukan';
const pengeluaran = () => data.filter(d => !masuk(d));
const jumlahkan = a => a.reduce((s, d) => s + d.jumlah, 0);
const singkat = n => n >= 1e6 ? (n / 1e6).toLocaleString('id-ID', { maximumFractionDigits: 1 }) + 'jt' : n >= 1e3 ? (n / 1e3).toLocaleString('id-ID', { maximumFractionDigits: n < 1e4 ? 1 : 0 }) + 'rb' : String(n);
const bulanKe = (b, n) => { const [y, m] = b.split('-').map(Number); return tanggalLokal(new Date(y, m - 1 + n, 1)).slice(0, 7); };
const namaBulan = (b, gaya = 'short') => new Date(b + '-01T00:00').toLocaleDateString('id-ID', { month: gaya });
const perKategori = a => a.reduce((o, d) => (o[d.kategori] = (o[d.kategori] || 0) + d.jumlah, o), {});

// Donat: porsi tiap kategori dan saldo dari uang yang tersedia
function gambarDonat(keluar, saldo) {
  const wadah = $('gDonat');
  const per = Object.entries(perKategori(pengeluaran().filter(d => d.tanggal.startsWith(bulan)))).sort((a, b) => b[1] - a[1]);
  const adaMasuk = data.some(masuk);
  const sisa = adaMasuk ? Math.max(0, saldo) : 0;
  const dasar = keluar + sisa;
  if (!dasar) return wadah.replaceChildren(el('div', { className: 'sub', textContent: 'Belum ada catatan untuk ditampilkan.' }));
  const persen = n => { const p = n / dasar * 100; return (p > 0 && p < 1 ? '<1' : Math.round(p)) + '%'; };
  // irisan sendiri untuk kategori 7% ke atas (maks. 5); sisanya digabung supaya label tidak bertumpuk
  const besar = per.filter(([, v]) => v / dasar >= .07).slice(0, 5);
  const kecil = per.filter(p => !besar.includes(p));
  const warnaKategori = Object.fromEntries([...besar.map(([k], i) => [k, `--k${i + 1}`]), ...kecil.map(([k]) => [k, '--k6'])]);
  const pendek = { 'Makan & Minum': 'Makan', 'Rumah Tangga': 'Rumah', 'Sosial & Sedekah': 'Sosial', 'Transportasi': 'Transport' };
  const label = k => `${IKON[k]} ${pendek[k] || k}`;
  const irisan = besar.map(([k, v]) => [warnaKategori[k], v, label(k)]);
  if (kecil.length) irisan.push(['--k6', kecil.reduce((t, [, v]) => t + v, 0), kecil.length === 1 ? label(kecil[0][0]) : '📦 Lain-lain']);
  if (sisa) irisan.push(['--acc', sisa, '💰 Saldo']);
  const svgEl = (tag, attr, teks) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attr) e.setAttribute(k, attr[k]); if (teks) e.textContent = teks; return e; };
  const cx = 179, cy = 135, r = 56, luar = r + 16;
  const svg = svgEl('svg', { viewBox: '0 0 358 270', role: 'img', 'aria-label': `Pengeluaran ${rp(keluar)}, sisa saldo ${rp(sisa)}. ` + irisan.map(([, v, n]) => `${n} ${persen(v)}`).join(', ') });
  let mulai = 0;
  const titik = irisan.map(([warna, v, nama]) => {
    const panjang = v / dasar * 100, sudut = (mulai + panjang / 2) / 100 * 2 * Math.PI - Math.PI / 2;
    svg.append(svgEl('circle', { cx, cy, r, pathLength: 100, transform: `rotate(-90 ${cx} ${cy})`, style: `stroke:var(${warna})`, 'stroke-dasharray': `${Math.max(.3, panjang - (irisan.length > 1 ? .8 : 0))} 100`, 'stroke-dashoffset': -mulai }));
    mulai += panjang;
    const cos = Math.cos(sudut), sin = Math.sin(sudut);
    return { v, nama, panjang, cos, sin, y: cy + (luar + 18) * sin };
  });
  // jarak antar label di sisi yang sama minimal 20, dan tetap di dalam bingkai
  for (const kanan of [true, false]) {
    const sisi = titik.filter(t => t.cos >= 0 === kanan).sort((a, b) => a.y - b.y);
    sisi.forEach((t, i) => { if (i) t.y = Math.max(t.y, sisi[i - 1].y + 20); });
    let batas = 260;
    for (let i = sisi.length - 1; i >= 0; i--) { sisi[i].y = Math.min(sisi[i].y, batas); batas = sisi[i].y - 20; }
  }
  for (const t of titik) {
    const kanan = t.cos >= 0, ex = cx + (kanan ? 1 : -1) * (luar + 12);
    svg.append(svgEl('polyline', { class: 'garis', points: `${cx + luar * t.cos},${cy + luar * t.sin} ${cx + (luar + 9) * t.cos},${t.y} ${ex},${t.y}` }),
      // persentase ikut di label hanya kalau irisannya terlalu sempit untuk angka di cincin
      svgEl('text', { class: 'label', x: ex + (kanan ? 3 : -3), y: t.y + 4, style: `text-anchor:${kanan ? 'start' : 'end'}` }, t.nama + (t.panjang < 7 ? ` ${persen(t.v)}` : '')));
    if (t.panjang >= 7) svg.append(svgEl('text', { class: 'pct', x: cx + r * t.cos, y: cy + r * t.sin + 4 }, persen(t.v)));
  }
  const minus = adaMasuk && saldo < 0;
  svg.append(svgEl('text', { x: cx, y: cy + 3, style: 'font-size:20px;font-weight:700' }, !adaMasuk ? singkat(keluar) : minus ? 'Minus' : persen(sisa)),
    svgEl('text', { x: cx, y: cy + 18, style: 'font-size:9px' }, !adaMasuk ? 'terpakai' : minus ? 'melebihi' : 'sisa saldo'));
  const baris = (warna, nama, v) => { const i = el('i'); i.style.background = `var(${warna})`; return el('div', { className: 'baris' }, i, el('span', {}, nama, el('br'), el('strong', { textContent: rp(v) })), el('b', { textContent: persen(v) })); };
  const ket = el('div', { className: 'ket' }, ...per.map(([k, v]) => baris(warnaKategori[k], `${IKON[k]} ${k}`, v)));
  if (adaMasuk) ket.append(baris('--acc', '💰 Sisa saldo', sisa));
  const catatan = !adaMasuk ? 'Persentase dihitung dari total pengeluaran. Catat pemasukan atau saldo awal untuk melihat persentase saldo.'
    : minus ? `Pengeluaran melebihi uang tercatat sebesar ${rp(-saldo)}. Persentase dihitung dari total pengeluaran.`
    : `Terpakai ${persen(keluar)} · sisa saldo ${rp(sisa)} (${persen(sisa)}) dari ${rp(dasar)}.`;
  const rincian = el('details', { open: ambil('cd_rincian', false) }, el('summary', { textContent: 'Rincian persentase' }), ket);
  rincian.ontoggle = () => taruh('cd_rincian', rincian.open);
  wadah.replaceChildren(svg, el('div', { className: 'sub', textContent: catatan }), rincian);
}

// ---- Batas anggaran ----
// Disimpan di tabel kamus (kunci berawalan __anggaran:) supaya ikut tersinkron tanpa ubah database
const AG = '__anggaran:';
const anggaranAktif = () => belajar[AG + 'aktif'] === '1';
const batasKategori = k => +belajar[AG + k] || 0;
const kategoriKeluar = () => Object.keys(KATEGORI).filter(k => k !== 'Pemasukan');
function simpanSetelan(isi) {
  Object.assign(belajar, isi); taruh('cd_belajar', belajar);
  taruh('cd_kamus_antre', { ...ambil('cd_kamus_antre', {}), ...isi });
  simpan();
}
function gambarAnggaran(keluar) {
  const aktif = anggaranAktif();
  $('agAktif').checked = aktif; $('agStatus').textContent = aktif ? 'Aktif' : 'Nonaktif'; $('agIsi').hidden = !aktif;
  const per = perKategori(keluar);
  const daftar = kategoriKeluar().filter(batasKategori).sort((a, b) => (per[b] || 0) / batasKategori(b) - (per[a] || 0) / batasKategori(a));
  $('agDaftar').replaceChildren(...daftar.map(k => {
    const v = per[k] || 0, b = batasKategori(k), p = v / b * 100;
    const i = el('i'); i.style.width = Math.min(100, p) + '%';
    return el('div', { className: 'ag' + (v > b ? ' lewat' : p >= 80 ? ' hampir' : '') },
      el('div', { className: 'row' }, el('span', { textContent: `${IKON[k]} ${k}` }), el('strong', { textContent: Math.round(p) + '%' })),
      el('div', { className: 'alur' }, i),
      el('div', { className: 'sub', textContent: `${rp(v)} dari ${rp(b)} · ` + (v > b ? `⛔ lewat ${rp(v - b)}` : (p >= 80 ? '⚠ hampir habis, ' : '') + `sisa ${rp(b - v)}`) }));
  }));
  if (!daftar.length) $('agDaftar').replaceChildren(el('p', { className: 'sub', textContent: 'Belum ada batas. Tekan "Atur batas".' }));
}
function peringatan(baru) {
  if (!anggaranAktif()) return '';
  const kena = [...new Set(baru.filter(x => !masuk(x)).map(x => x.kategori + '|' + x.tanggal.slice(0, 7)))].map(kunci => {
    const [k, b] = kunci.split('|'), batas = batasKategori(k);
    const v = jumlahkan(data.filter(d => d.kategori === k && d.tanggal.startsWith(b)));
    return !batas || v < batas * .8 ? '' : v > batas ? `⛔ ${k} lewat ${rp(v - batas)}` : `⚠ ${k} tinggal ${rp(batas - v)}`;
  }).filter(Boolean);
  return kena.length ? ' — ' + kena.join(', ') : '';
}
$('agAktif').onchange = e => simpanSetelan({ [AG + 'aktif']: e.target.checked ? '1' : '0' });
$('agAtur').onclick = () => {
  $('agGalat').textContent = '';
  $('agForm').replaceChildren(...kategoriKeluar().map(k => {
    const input = el('input', { inputMode: 'text', placeholder: 'tanpa batas', value: batasKategori(k) ? batasKategori(k).toLocaleString('id-ID') : '' });
    input.dataset.k = k;
    return el('label', { className: 'agBaris' }, `${IKON[k]} ${k}`, input);
  }));
  $('dAnggaran').showModal();
};
$('agBatal').onclick = () => $('dAnggaran').close();
$('fAnggaran').onsubmit = e => {
  e.preventDefault();
  const isi = {};
  for (const input of $('agForm').querySelectorAll('input')) {
    const teks = input.value.trim().toLowerCase();
    // hanya satu nominal utuh; "lima ratus" atau "500 rb x" ditolak
    if (teks && !/^(rp\.?\s*)?(\d{1,3}(\.\d{3})+|\d+([.,]\d+)?)\s*(ribu|rb|k|juta|jt)?$/.test(teks)) return $('agGalat').textContent = `Nominal ${input.dataset.k} tidak terbaca.`;
    isi[AG + input.dataset.k] = String(teks && teks !== '0' ? Math.round(cariNominal(teks).nilai) : 0);
  }
  $('dAnggaran').close();
  simpanSetelan(isi);
};

// ---- Cari & saring Riwayat ----
function saring(isiBulan) {
  const semua = $('fRentang').value === 'semua';
  const sumber = semua ? [...data].sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.id.localeCompare(a.id)) : isiBulan;
  const isiPilihan = (id, awal, nilai) => {
    const s = $(id), lama = s.value;
    if (lama && !nilai.includes(lama)) nilai = [...nilai, lama];
    s.replaceChildren(el('option', { value: '', textContent: awal }), ...nilai.map(v => el('option', { value: v, textContent: v })));
    s.value = lama;
  };
  isiPilihan('fKategori', 'Semua kategori', Object.keys(KATEGORI));
  const nama = [...new Set(data.map(d => d.oleh).filter(Boolean))].sort();
  isiPilihan('fOleh', 'Semua orang', nama);
  $('fOleh').hidden = nama.length < 2 && !$('fOleh').value;
  const cari = $('fCari').value.trim().toLowerCase(), k = $('fKategori').value, o = $('fOleh').value;
  const hasil = sumber.filter(d => (!cari || d.ket.toLowerCase().includes(cari)) && (!k || d.kategori === k) && (!o || d.oleh === o));
  const keluar = jumlahkan(hasil.filter(d => !masuk(d))), dapat = jumlahkan(hasil.filter(masuk));
  $('fRingkas').textContent = hasil.length ? `${hasil.length} catatan · keluar ${rp(keluar)}` + (dapat ? ` · masuk ${rp(dapat)}` : '') : 'Tidak ada catatan yang cocok.';
  return hasil;
}
$('fCari').oninput = () => gambar();
for (const id of ['fKategori', 'fOleh', 'fRentang']) $(id).onchange = () => gambar();

function gambarGrafik(isi, total) {
  // Bulan berjalan dibandingkan dengan rentang tanggal yang sama di bulan lalu
  const berjalan = bulan === tanggalLokal().slice(0, 7);
  const batas = berjalan ? +tanggalLokal().slice(8) : 31;
  const lalu = bulanKe(bulan, -1);
  const isiLalu = pengeluaran().filter(d => d.tanggal.startsWith(lalu) && +d.tanggal.slice(8) <= batas);
  const totalLalu = jumlahkan(isiLalu);
  const rentang = berjalan ? ` (tgl 1–${batas})` : '';
  const beda = total - totalLalu;
  $('delta').textContent = !totalLalu ? `Belum ada data ${namaBulan(lalu, 'long')} untuk dibandingkan`
    : beda === 0 ? `Sama dengan ${namaBulan(lalu, 'long')}${rentang}`
    : `${beda > 0 ? '▲ Lebih boros' : '▼ Lebih hemat'} ${rp(Math.abs(beda))} (${Math.round(Math.abs(beda) / totalLalu * 100)}%) dari ${namaBulan(lalu, 'long')}${rentang}`;

  // 6 bulan, berakhir di bulan terbaru yang relevan
  const kini = tanggalLokal().slice(0, 7);
  const akhir = bulanKe(bulan, 5) < kini ? bulanKe(bulan, 2) : kini > bulan ? kini : bulan;
  const enam = [-5, -4, -3, -2, -1, 0].map(n => bulanKe(akhir, n));
  const nilai = enam.map(b => jumlahkan(pengeluaran().filter(d => d.tanggal.startsWith(b))));
  const maks = Math.max(...nilai, 1);
  $('gBulan').replaceChildren(...enam.map((b, i) => {
    const batang = el('i'); batang.style.height = (nilai[i] / maks * 85) + '%';
    return el('button', { className: b === bulan ? 'pilih' : '', ariaLabel: `${namaBulan(b, 'long')} ${rp(nilai[i])}`, title: rp(nilai[i]), onclick: () => { bulan = b; gambar(); } },
      el('span', { textContent: nilai[i] ? singkat(nilai[i]) : '–' }), batang, el('small', { textContent: namaBulan(b) }));
  }));

  gambarKurva(isi, lalu, berjalan ? batas : null);

  const a = perKategori(isi), z = perKategori(isiLalu);
  const semua = Object.keys({ ...z, ...a }).sort((x, y) => (a[y] || 0) - (a[x] || 0) || z[y] - z[x]);
  const puncak = Math.max(...Object.values(a), ...Object.values(z), 1);
  $('lKini').textContent = namaBulan(bulan, 'long');
  $('lLalu').textContent = namaBulan(lalu, 'long') + rentang;
  $('kat').replaceChildren(...semua.map(k => {
    const v = a[k] || 0, w = z[k] || 0;
    const garis = (n, c) => { const i = el('i', { className: c, title: rp(n) }); i.style.width = (n / puncak * 100) + '%'; if (!n) i.style.visibility = 'hidden'; return i; };
    return el('div', { className: 'kat' },
      el('div', { className: 'row' }, el('span', { textContent: `${IKON[k]} ${k}` }), el('strong', { textContent: rp(v) })),
      garis(v, 'kini'), garis(w, 'lalu'),
      el('div', { className: 'sub', textContent: (total ? `${Math.round(v / total * 100)}% dari total` : '') + (totalLalu ? ` · ${v === w ? 'tetap' : (v > w ? '▲ naik ' : '▼ turun ') + rp(Math.abs(v - w))}` : '') }));
  }));
  if (!semua.length) $('kat').textContent = 'Belum ada catatan. Tekan ＋ Catat, lalu ketik misalnya: 2000 buat parkir';

  const [y, m] = bulan.split('-').map(Number);
  const hari = Array.from({ length: new Date(y, m, 0).getDate() }, () => 0);
  isi.forEach(d => hari[+d.tanggal.slice(8) - 1] += d.jumlah);
  const tinggi = Math.max(...hari, 1), boros = hari.indexOf(Math.max(...hari));
  const ket = i => `${i + 1} ${namaBulan(bulan, 'long')}: ${rp(hari[i])}`;
  $('ketHari').textContent = total ? `Paling boros ${ket(boros)}. Ketuk batang untuk detail.` : 'Belum ada pengeluaran.';
  $('tglAkhir').textContent = hari.length;
  $('gHari').replaceChildren(...hari.map((v, i) => {
    const batang = el('i'); batang.style.height = (v / tinggi * 100) + '%';
    const t = el('button', { className: total && i === boros ? 'pilih' : '', ariaLabel: ket(i), title: ket(i) }, batang);
    t.onclick = () => { $('ketHari').textContent = ket(i); [...$('gHari').children].forEach(c => c.classList.toggle('pilih', c === t)); };
    return t;
  }));
}
// Kurva akumulasi: total berjalan dari tanggal 1
function gambarKurva(isi, lalu, hariIni) {
  const jumlahHari = b => { const [y, m] = b.split('-').map(Number); return new Date(y, m, 0).getDate(); };
  const akumulasi = (daftar, n) => { let s = 0; return Array.from({ length: n }, (_, i) => s += jumlahkan(daftar.filter(d => +d.tanggal.slice(8) === i + 1))); };
  const isiLalu = pengeluaran().filter(d => d.tanggal.startsWith(lalu));
  const a = akumulasi(isi, hariIni || jumlahHari(bulan));
  const z = isiLalu.length ? akumulasi(isiLalu, jumlahHari(lalu)) : [];
  const n = Math.max(jumlahHari(bulan), z.length), maks = Math.max(...a, ...z, 1);
  const W = 320, H = 150;
  const x = i => i / (n - 1) * W, y = v => H - v / maks * (H - 8);
  // titik kontrol mendatar: kurva halus tanpa melewati nilai aslinya
  const jalur = d => d.map((v, i) => i ? `C${(x(i - 1) + x(i)) / 2} ${y(d[i - 1])} ${(x(i - 1) + x(i)) / 2} ${y(v)} ${x(i)} ${y(v)}` : `M0 ${y(v)}`).join('');
  const svgEl = (tag, attr) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in attr) e.setAttribute(k, attr[k]); return e; };
  const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Total berjalan ${rp(a.at(-1))}` });
  const grad = svgEl('linearGradient', { id: 'isi', x1: 0, y1: 0, x2: 0, y2: 1 });
  grad.append(svgEl('stop', { offset: 0, style: 'stop-color:var(--acc);stop-opacity:.3' }), svgEl('stop', { offset: 1, style: 'stop-color:var(--acc);stop-opacity:0' }));
  svg.append(grad);
  for (const f of [0, .5, 1]) svg.append(svgEl('line', { x1: 0, x2: W, y1: y(maks * f), y2: y(maks * f), style: 'stroke:var(--line)' }));
  if (z.length) svg.append(svgEl('path', { d: jalur(z), style: 'stroke:var(--muda)' }));
  svg.append(svgEl('path', { d: jalur(a) + `L${x(a.length - 1)} ${H}L0 ${H}Z`, style: 'fill:url(#isi);stroke:none' }));
  svg.append(svgEl('path', { d: jalur(a), style: 'stroke:var(--acc)' }));
  const garis = svgEl('line', { y1: 0, y2: H, style: 'stroke:var(--sub);stroke-dasharray:3 3;visibility:hidden' });
  const titik = svgEl('circle', { r: 4.5, style: 'fill:var(--acc);stroke:var(--card);stroke-width:2' });
  svg.append(garis, titik);
  const tunjuk = i => {
    const k = Math.min(i, a.length - 1);
    titik.setAttribute('cx', x(k)); titik.setAttribute('cy', y(a[k]));
    $('ketKurva').textContent = `Tgl ${i + 1}: ` + (i < a.length ? rp(a[i]) : 'belum berjalan') + (i < z.length ? ` · bulan lalu ${rp(z[i])}` : '');
    titik.style.visibility = i < a.length ? 'visible' : 'hidden';
  };
  tunjuk(a.length - 1);
  svg.onpointerdown = svg.onpointermove = e => {
    const r = svg.getBoundingClientRect();
    const i = Math.max(0, Math.min(n - 1, Math.round((e.clientX - r.left) / r.width * (n - 1))));
    garis.setAttribute('x1', x(i)); garis.setAttribute('x2', x(i)); garis.style.visibility = 'visible'; tunjuk(i);
  };
  $('gKurva').replaceChildren(svg);
  $('kKini').textContent = namaBulan(bulan, 'long');
  $('kLalu').textContent = namaBulan(lalu, 'long') + (z.length ? '' : ' (belum ada data)');
  $('tglKurva').textContent = `Tgl ${n}`;
}
const MENU = ['Ringkasan', 'Grafik', 'Riwayat'];
for (const nama of MENU) $('t' + nama).onclick = () => {
  MENU.forEach(n => { $('v' + n).hidden = n !== nama; $('t' + n).setAttribute('aria-pressed', n === nama); });
  scrollTo(0, 0);
};

// ---- Ubah catatan ----
let idUbah = null;
function ubah(d) {
  idUbah = d.id;
  $('eKategori').replaceChildren(...Object.keys(KATEGORI).map(k => el('option', { value: k, textContent: k })));
  $('eKet').value = d.ket; $('eJumlah').value = d.jumlah; $('eTanggal').value = d.tanggal; $('eKategori').value = d.kategori;
  $('dEdit').showModal();
}
$('eBatal').onclick = () => $('dEdit').close();
$('eHapus').onclick = () => {
  const d = data.find(x => x.id === idUbah);
  if (d && !confirm(`Hapus "${d.ket}" ${rp(d.jumlah)}?`)) return;
  $('dEdit').close();
  if (d) { hapus([d.id]); info('Catatan dihapus.'); }
};
$('fEdit').onsubmit = e => {
  e.preventDefault();
  // dicari ulang lewat id, karena daftar bisa diganti oleh sinkronisasi saat dialog terbuka
  const d = data.find(x => x.id === idUbah);
  $('dEdit').close();
  if (!d) return info('Catatan itu sudah dihapus di perangkat lain.');
  const jumlah = Math.round(+$('eJumlah').value), ket = $('eKet').value.trim();
  if (!(jumlah > 0) || !ket) return info('Keterangan dan nominal wajib diisi.');
  const kategori = $('eKategori').value;
  if (kategori !== d.kategori) {
    const kunci = ket.toLowerCase();
    belajar[kunci] = kategori; taruh('cd_belajar', belajar);
    taruh('cd_kamus_antre', { ...ambil('cd_kamus_antre', {}), [kunci]: kategori });
  }
  Object.assign(d, { ket, jumlah, tanggal: $('eTanggal').value, kategori, kirim: idBaru() });
  bulan = d.tanggal.slice(0, 7);
  info('✓ Catatan diperbarui.');
  simpan();
};

gambar();
if (navigator.storage?.persist) navigator.storage.persist();
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
