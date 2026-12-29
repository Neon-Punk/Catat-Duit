// Pengurai teks santai -> transaksi. Jalan di perangkat, tanpa internet.
const KATEGORI = {
  'Makan & Minum': ['makan','minum','sarapan','teh','es','nasi','mie','bakso','soto','ayam','warteg','resto','gofood','grabfood','shopeefood','roti','air mineral','aqua','sate','gado','pecel','padang','kantin'],
  'Jajan': ['jajan','snack','cemilan','camilan','kopi','boba','chatime','chat time','mixue','starbucks','janji jiwa','kopi kenangan','es krim','eskrim','dessert','gorengan','martabak','seblak','cilok','cireng','siomay','batagor','nongkrong'],
  'Transportasi': ['parkir','bensin','pertalite','pertamax','solar','ojek','ojol','gojek','goride','gocar','grab','maxim','angkot','bus','busway','transjakarta','krl','mrt','lrt','kereta','tol','etoll','tambal ban','bengkel','service motor','servis motor','oli','taksi','travel','pak ogah'],
  'Belanja': ['belanja','baju','celana','sepatu','sandal','tas','shopee','tokopedia','lazada','tiktok shop','indomaret','alfamart','supermarket','skincare','kosmetik','potong rambut','cukur'],
  'Rumah Tangga': ['sabun','shampo','sampo','odol','deterjen','galon','gas','lpg','sayur','beras','minyak goreng','telur','bumbu','pasar','laundry','londri','iuran','sampah','keamanan','bayar gaji','gaji art','gaji pembantu'],
  'Tagihan': ['listrik','token','pln','pdam','air pam','wifi','indihome','internet','pulsa','kuota','paket data','kos','kost','kontrakan','sewa','cicilan','angsuran','bpjs','asuransi','pajak','langganan','admin bank'],
  'Kesehatan': ['obat','apotek','apotik','dokter','klinik','puskesmas','rumah sakit','vitamin','masker','periksa'],
  'Pendidikan': ['sekolah','spp','buku','kursus','les','kuliah','fotokopi','fotocopy','print','ngeprint','alat tulis','pulpen'],
  'Hiburan': ['nonton','bioskop','game','topup','top up','diamond','netflix','spotify','youtube','liburan','wisata','rokok','karaoke','futsal'],
  'Sosial & Sedekah': ['pengamen','ngamen','pengemis','sedekah','infaq','infak','zakat','sumbangan','kondangan','amplop','amal','masjid','kotak amal','kasih orang','donasi','santunan'],
  'Lainnya': [],
  'Pemasukan': ['gaji','gajian','bonus','thr','pemasukan','uang masuk','terima','nerima','dapat uang','dapet uang','dikasih','transferan','honor','upah','komisi','hasil jualan','refund','cashback','saldo awal']
};
const SLANG = { seceng:1000, noceng:2000, goceng:5000, ceban:10000, goban:50000, gocap:50000, cepek:100000, ceceng:1000, sejuta:1000000, seribu:1000, sepuluh:10 };
const SATUAN = { ribu:1e3, rb:1e3, k:1e3, juta:1e6, jt:1e6, perak:1 };

const reKata = k => new RegExp('(^|[^a-z0-9])' + k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&') + '(nya)?(?=$|[^a-z0-9])');

function tebakKategori(ket, belajar = {}) {
  const t = ket.toLowerCase();
  if (belajar[t]) return belajar[t];
  let hasil = 'Lainnya', panjang = 0;
  for (const [kat, kata] of Object.entries(KATEGORI))
    for (const k of kata)
      if (k.length > panjang && reKata(k).test(t)) { hasil = kat; panjang = k.length; }
  return hasil;
}

function cariNominal(s) {
  const calon = [];
  const re = /(?:rp\.?\s*)?(?<![a-z0-9])(\d{1,3}(?:\.\d{3})+|\d+(?:[.,]\d+)?)\s*(ribu|rb|k|juta|jt|perak)?(?![a-z0-9])/g;
  let m;
  while ((m = re.exec(s))) {
    const [teks, angka, satuan] = m;
    const n = /^\d{1,3}(\.\d{3})+$/.test(angka) ? +angka.replace(/\./g,'') : +angka.replace(',','.');
    calon.push({ teks, nilai: n * (satuan ? SATUAN[satuan] : 1), jelas: !!satuan || n >= 100 || /rp/.test(teks) });
  }
  for (const [k, v] of Object.entries(SLANG))
    if (v >= 1000 && reKata(k).test(s)) calon.push({ teks: k, nilai: v, jelas: true });
  if (!calon.length) return null;
  const jelas = calon.filter(c => c.jelas);
  const pilih = (jelas.length ? jelas : calon).reduce((a, b) => b.nilai > a.nilai ? b : a);
  // angka kecil tanpa satuan ("parkir 2") dianggap ribuan
  if (!pilih.jelas) return { ...pilih, nilai: pilih.nilai * 1000, ditebak: true };
  return pilih;
}

function tanggalLokal(d = new Date()) {
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
function cariTanggal(s) {
  const d = new Date();
  if (/kemar[ie]n lusa/.test(s)) d.setDate(d.getDate() - 2);
  else if (/\bkemar[ie]n\b|\btadi malam\b|\bsemalam\b/.test(s)) d.setDate(d.getDate() - 1);
  else return null;
  return tanggalLokal(d);
}

const BULAN = ['jan(?:uari)?','feb(?:ruari)?','mar(?:et)?','apr(?:il)?','mei','jun[i]?','jul[i]?','(?:agustus|agu|ags|agt)','sep(?:tember)?','okt(?:ober)?','nov(?:ember)?','des(?:ember)?'];
// "tgl 5", "tanggal 5/12", "tgl 5 desember", "5 des" -> diganti penanda supaya angkanya tidak dibaca sebagai nominal
function tandaiTanggal(s, daftar) {
  const nama = BULAN.join('|');
  const re = new RegExp(`(?<![a-z0-9.,])(?:(?:tgl|tanggal)\\.?\\s*(\\d{1,2})(?:\\s*[/-]\\s*(\\d{1,2})|\\s+(${nama})(?![a-z]))?(?:(?:\\s*[/-]\\s*|\\s+)(20\\d\\d))?|(\\d{1,2})\\s+(${nama})(?![a-z])(?:\\s+(20\\d\\d))?)(?![a-z0-9]|[.,]\\d)`, 'g');
  return s.replace(re, (asli, h1, bAngka, bNama, th1, h2, bNama2, th2) => {
    const hari = +(h1 || h2), kata = bNama || bNama2, kini = new Date();
    let bln = bAngka ? bAngka - 1 : kata ? BULAN.findIndex(b => new RegExp(`^${b}$`).test(kata)) : null;
    let thn = +(th1 || th2) || kini.getFullYear();
    // tanpa bulan/tahun: ambil yang terdekat di masa lalu
    if (bln === null) bln = kini.getMonth() - (hari > kini.getDate() ? 1 : 0);
    else if (!th1 && !th2 && new Date(thn, bln, hari) > kini) thn--;
    const d = new Date(thn, bln, hari);
    if (d.getDate() !== hari || (bAngka && (bAngka < 1 || bAngka > 12))) return asli;
    daftar.push(tanggalLokal(d));
    return ` xtgl${daftar.length - 1}x `;
  });
}

function uraikan(teks, belajar = {}) {
  const daftarTgl = [];
  const semua = tandaiTanggal(teks.toLowerCase().trim(), daftarTgl);
  const potong = semua.split(/\n|;|\+|,(?!\d)|\s+(?:dan|sama|terus|trus|lalu)\s+/).map(x => x.trim()).filter(Boolean);
  // potongan tanpa angka digabung ke sebelahnya ("nasi sama ayam 15rb")
  const bagian = []; let sisa = '';
  for (const p of potong) {
    const q = (sisa + ' ' + p).trim();
    if (cariNominal(q)) { bagian.push(q); sisa = ''; } else sisa = q;
  }
  if (sisa && bagian.length) bagian[bagian.length - 1] += ' ' + sisa;
  let tanggal = tanggalLokal();
  return bagian.map(b => {
    const tanda = b.match(/xtgl(\d+)x/);
    tanggal = tanda ? daftarTgl[tanda[1]] : cariTanggal(b) || tanggal;
    b = b.replace(/xtgl\d+x/g, ' ');
    const n = cariNominal(b);
    const ket = b.replace(n.teks, ' ')
      .replace(/\b(kemar[ie]n lusa|kemar[ie]n|tadi malam|semalam|hari ini|tadi|barusan|rp|buat|untuk|utk|bwt)\b/g, ' ')
      .replace(/\s+/g, ' ').trim() || 'tanpa keterangan';
    return { jumlah: Math.round(n.nilai), ket, kategori: tebakKategori(ket, belajar), tanggal, ditebak: !!n.ditebak };
  }).filter(x => x.jumlah > 0);
}
if (typeof module !== 'undefined') module.exports = { uraikan, KATEGORI, tanggalLokal };
