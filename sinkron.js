// Offline dulu: semua ditulis ke HP, lalu disinkronkan ke Supabase.
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
let sedang = false, ulang = false;
const status = t => { $('statusSync').textContent = t; };

async function periksa({ data: isi, error }) { if (error) throw error; return isi; }
async function ambilSemua(tabel, urut) {
  const semua = [];
  for (let i = 0; ; i += 1000) {
    const b = await periksa(await sb.from(tabel).select('*').order(urut).range(i, i + 999));
    semua.push(...b);
    if (b.length < 1000) return semua;
  }
}

async function sinkron() {
  if (sedang) { ulang = true; return; }
  sedang = true;
  try {
    const { data: { session } } = await sb.auth.getSession();
    if (!session) { status('Belum tersambung — masuk ulang untuk sinkron'); if (navigator.onLine) bukaMasuk(); return; }
    status('Menyinkronkan…');
    const hapusan = ambil('cd_hapus', []);
    if (hapusan.length) {
      for (let i = 0; i < hapusan.length; i += 100) await periksa(await sb.from('transaksi').delete().in('id', hapusan.slice(i, i + 100)));
      taruh('cd_hapus', ambil('cd_hapus', []).filter(id => !hapusan.includes(id)));
    }
    const antre = data.filter(d => d.kirim).map(d => ({ ...d }));
    if (antre.length) {
      await periksa(await sb.from('transaksi').upsert(antre.map(({ id, tanggal, ket, kategori, jumlah }) => ({ user_id: session.user.id, id, tanggal, ket, kategori, jumlah })), { onConflict: 'user_id,id' }));
      // tanda hanya dibuang kalau catatannya tidak berubah selama dikirim
      for (const k of antre) { const d = data.find(x => x.id === k.id); if (d && d.kirim === k.kirim) delete d.kirim; }
      taruh('cd_data', data);
    }
    const kamusAntre = ambil('cd_kamus_antre', {});
    const baris = Object.entries(kamusAntre).map(([ket, kategori]) => ({ user_id: session.user.id, ket, kategori }));
    if (baris.length) {
      await periksa(await sb.from('kamus').upsert(baris, { onConflict: 'user_id,ket' }));
      taruh('cd_kamus_antre', Object.fromEntries(Object.entries(ambil('cd_kamus_antre', {})).filter(([k, v]) => kamusAntre[k] !== v)));
    }
    const [server, kamus] = [await ambilSemua('transaksi', 'id'), await ambilSemua('kamus', 'ket')];
    const lokal = data.filter(d => d.kirim), dihapus = new Set(ambil('cd_hapus', []));
    const gabung = new Map(server.map(({ user_id, ...d }) => [d.id, { ...d, jumlah: +d.jumlah }]));
    lokal.forEach(d => gabung.set(d.id, d));
    data = [...gabung.values()].filter(d => !dihapus.has(d.id));
    belajar = { ...Object.fromEntries(kamus.map(k => [k.ket, k.kategori])), ...ambil('cd_kamus_antre', {}) };
    taruh('cd_data', data); taruh('cd_belajar', belajar);
    gambar();
    status('Tersinkron ✓ ' + new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }));
  } catch (e) {
    status(navigator.onLine ? 'Gagal sinkron: ' + e.message : 'Offline — akan dikirim nanti');
  } finally {
    sedang = false;
    if (ulang) { ulang = false; sinkron(); }
  }
}

function bukaMasuk() { if (!$('dMasuk').open) $('dMasuk').showModal(); }
$('dMasuk').oncancel = e => { if (!ambil('cd_pemilik', '')) e.preventDefault(); };
$('fMasuk').onsubmit = async e => {
  e.preventDefault();
  $('galatMasuk').textContent = 'Memeriksa…';
  const { data: h, error } = await sb.auth.signInWithPassword({ email: $('email').value.trim(), password: $('sandi').value });
  if (error) return $('galatMasuk').textContent = 'Gagal masuk: ' + error.message;
  const pemilik = ambil('cd_pemilik', '');
  if (pemilik && pemilik !== h.user.id) { bersihkan(); data = []; belajar = {}; gambar(); }
  taruh('cd_pemilik', h.user.id);
  $('sandi').value = ''; $('galatMasuk').textContent = '';
  $('dMasuk').close(); sinkron();
};
const bersihkan = () => ['cd_data', 'cd_belajar', 'cd_hapus', 'cd_kamus_antre', 'cd_pemilik'].forEach(k => localStorage.removeItem(k));
$('bKeluar').onclick = async () => {
  await sinkron();
  const belum = data.some(d => d.kirim) || ambil('cd_hapus', []).length;
  if (!confirm(belum ? 'Ada perubahan yang belum terkirim dan akan hilang. Tetap keluar?' : 'Keluar dari akun?')) return;
  await sb.auth.signOut({ scope: 'local' });
  bersihkan(); location.reload();
};
addEventListener('online', sinkron);
document.addEventListener('visibilitychange', () => { if (!document.hidden) sinkron(); });
if (ambil('cd_pemilik', '')) sinkron(); else bukaMasuk();
