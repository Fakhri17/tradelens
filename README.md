# TradeLens

Web untuk membantu menganalisis saham IDX: mencari kandidat, menguji aturan lewat backtest, menghitung lot, dan mencatat trade. Ada tiga strategi:

- **Swing:** ditahan beberapa hari, paling lama 10 hari bursa
- **BPJS:** beli pagi, jual sore
- **BSJP:** beli sore, jual pagi

Setiap saham juga punya panel bandarmologi: jejak akumulasi dan distribusi, siapa broker yang beli dan jual, lalu kesimpulan apakah sahamnya boleh dipertimbangkan, ditunggu, atau dilewati.

TradeLens tidak mengirim order dan tidak menjanjikan untung. Order tetap dipasang sendiri lewat broker.

## Menjalankan di komputer

Butuh Node.js 24.12 atau lebih baru (Node 22 juga bisa, mulai 22.18).

```sh
npm install
npm run dev
```

Buka alamat yang muncul di terminal. Harga saham diambil langsung dari internet, tanpa API key. Hanya ringkasan broker yang butuh API key, lihat [Bandarmologi](#bandarmologi).

| Perintah             | Kegunaan                                                                      |
| -------------------- | ----------------------------------------------------------------------------- |
| `npm run dev`        | Menjalankan aplikasi beserta API harga                                        |
| `npm test`           | Menjalankan semua test, tanpa internet                                        |
| `npm run type-check` | Memeriksa tipe TypeScript                                                     |
| `npm run lint`       | Memeriksa kode, sekaligus memperbaiki yang bisa diperbaiki otomatis           |
| `npm run build`      | Memeriksa tipe, lalu membuat versi production di `dist/`                      |
| `npm run preview`    | Membuka isi `dist/`. API harga tidak ikut jalan, jadi data saham gagal dimuat |

## Deploy ke Netlify

`netlify.toml` sudah mengatur perintah build, folder hasil, versi Node, dan pengalihan halaman. Environment variable hanya perlu diisi kalau mau memakai ringkasan broker, lihat [Bandarmologi](#bandarmologi).

1. Push branch yang mau dipakai ke GitHub.
2. Di Netlify, tambahkan project baru dari repository GitHub ini.
3. Pastikan production branch-nya benar, lalu deploy.

Setelah deploy, periksa:

- `/api/saham?kode=BBCA` menampilkan JSON berisi `"source":"Yahoo Finance"`, bukan halaman web.
- `/screener` tetap terbuka setelah di-refresh.
- `/api/daftar-saham` menampilkan JSON berisi ratusan saham.
- Halaman awal (Daftar saham) menampilkan harga, termasuk untuk saham di luar LQ45.

Kalau API membalas `RATE_LIMITED` atau `UPSTREAM_ERROR` di Netlify tapi normal di komputer, kemungkinan Yahoo membatasi server Netlify. Aplikasi akan menampilkan pesan gagal, bukan data palsu.

## Sumber data

Harga harian 2 tahun terakhir berasal dari Yahoo Finance, lewat function di `netlify/functions/saham.ts`. Sumber ini **tidak resmi**, bisa terlambat, dan bisa berubah tanpa pemberitahuan. Untuk mengganti sumber, ubah `src/services/providers/yahoo.ts` dengan bentuk hasil yang sama (`marketDataSchema`).

Halaman awal memakai `/api/daftar-saham`: harga penutupan setahun terakhir untuk semua saham di daftar, diambil 20 saham per permintaan. Volume rata-rata dan sinyal beli butuh data harian lengkap per saham, jadi hanya dihitung untuk LQ45 dan favorit.

Kode dan bidang usaha saham berasal dari [Daftar perusahaan yang tercatat di Bursa Efek Indonesia](https://id.wikipedia.org/wiki/Daftar_perusahaan_yang_tercatat_di_Bursa_Efek_Indonesia) di Wikipedia (CC BY-SA 4.0), ditambah IPO baru dari berita. Sumber lengkapnya tercatat di `src/config/stocks.ts`.

Respons yang berhasil disimpan 5 menit. Error tidak disimpan.

## Bandarmologi

Isi panelnya berasal dari dua data yang berbeda:

| Bagian           | Sumber                         | Catatan                                                              |
| ---------------- | ------------------------------ | -------------------------------------------------------------------- |
| Jejak volume     | Harga dan volume Yahoo Finance | **Perkiraan**, bukan data broker. Tersedia untuk semua saham         |
| Ringkasan broker | IndexAlpha                     | Transaksi asli per broker. Butuh API key, diambil hanya saat diminta |

**Jejak volume** menilai setiap hari dari posisi harga tutupnya: tutup dekat harga tertinggi dihitung sebagai volume beli, dekat harga terendah sebagai volume jual. Kalau harga belum naik tapi volumenya condong beli, tandanya disebut akumulasi senyap. Kebalikannya distribusi terselubung. Rumus dan batasnya ada di `src/core/flow/moneyFlow.ts`.

**Ringkasan broker** membandingkan 3 pembeli bersih terbesar dengan 3 penjual bersih terbesar. Pembelian yang terkumpul di sedikit broker dianggap akumulasi. Broker cuma perantara, jadi kodenya bukan bukti siapa pembeli aslinya.

**Kesimpulan** menggabungkan sinyal strategi, tren, jejak volume, broker, jarak harga dari rata-rata beli, IHSG, dan likuiditas. Aturannya ada di `src/core/flow/verdict.ts` dan **belum pernah diuji untung-ruginya**.

### Memasang API key broker

1. Buat akun dan API key di [indexalpha.id](https://indexalpha.id). Per Januari 2027 paket gratisnya 5 permintaan per hari.
2. Di komputer: buat file `.env` di folder project, isi `INDEXALPHA_API_KEY=YOUR_API_KEY`, lalu jalankan ulang `npm run dev`. File ini sudah diabaikan Git.
3. Di Netlify: tambahkan `INDEXALPHA_API_KEY` di Environment variables, lalu deploy ulang.

Key hanya dibaca di server. Tapi `/api/broker` terbuka untuk siapa pun yang tahu alamat webmu, jadi orang lain bisa menghabiskan jatahmu. Kalau webnya publik, lindungi dulu dengan password atau jangan pasang key-nya di sana.

## Data yang harus diperbarui

Daftar saham dan aturan bursa ditulis di kode. Semuanya **BELUM DIVERIFIKASI** ke idx.co.id. Setelah dicek, ubah `verified` menjadi `true` di file yang sama.

| Data                       | File                     | Berlaku sampai                  |
| -------------------------- | ------------------------ | ------------------------------- |
| Daftar saham LQ45          | `src/config/stocks.ts`   | 29 Januari 2027                 |
| Daftar semua saham         | `src/config/stocks.ts`   | Tambah kode setiap ada IPO      |
| Batas ARA dan ARB          | `src/config/exchange.ts` | 30 Juni 2027                    |
| Hari libur bursa           | `src/config/exchange.ts` | 31 Desember 2027                |
| Daftar broker ritel        | `src/config/brokers.ts`  | Cek kalau ada broker baru       |
| Sektor saham               | `src/config/stocks.ts`   | Cek setiap daftar LQ45 berganti |
| Jam bursa dan fraksi harga | `src/config/exchange.ts` | Cek kalau BEI mengubah aturan   |

Lewat dari tanggal itu, aplikasi tetap memakai data lama. Tahun tanpa daftar libur hanya mengenal Sabtu dan Minggu sebagai hari tutup.

## Penyimpanan

Tidak ada akun dan tidak ada database di server. Jurnal, favorit beserta catatannya, pengaturan, riwayat uji, dan ringkasan broker tersimpan di browser yang dipakai. Artinya:

- Data tidak berpindah antar perangkat, antar browser, atau antar alamat web. Data di `localhost` juga tidak ikut ke alamat Netlify.
- Data hilang kalau data browser dihapus.

Simpan cadangan secara rutin lewat **Pengaturan > Cadangan data**. File yang sama dipakai untuk memindahkan data.

## Keterbatasan backtest

Hasil backtest adalah gambaran masa lalu, bukan perkiraan keuntungan.

- **Hanya data harian.** Urutan harga dalam sehari tidak diketahui. Kalau stop dan target kena di hari yang sama, dianggap kena stop.
- **BSJP hanya pendekatan.** Sinyal dan harga beli memakai harga penutupan, padahal keputusan aslinya dibuat sebelum bursa tutup.
- **Survivorship bias.** Saham yang diuji adalah anggota LQ45 sekarang. Yang sudah keluar tidak ikut, jadi hasilnya cenderung terlihat lebih bagus.
- **Bukan simulasi portofolio.** Setiap saham diuji dengan modal sendiri, lalu hasilnya digabung.
- **Datanya pendek.** Sekitar 2 tahun. Jumlah trade yang sedikit tidak cukup untuk menyimpulkan apa pun.
- **Harga isi order adalah perkiraan.** Fee, slippage, ARA, ARB, dan batas likuiditas dihitung, tapi antrean order tidak.

Data dibagi menjadi 70% awal untuk mencoba pengaturan dan 30% akhir untuk uji akhir. Tentukan pengaturan dari data awal saja. Kalau pengaturan diubah setelah melihat uji akhir, atau setelah melihat titik sinyal di bagian akhir grafik saham, uji itu tidak lagi murni.

## Struktur kode

| Folder                                         | Isi                                                                                                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `src/core/`                                    | Perhitungan: indikator, strategi, bandarmologi, backtest, metrik, lot. Tidak bergantung pada Vue atau browser |
| `src/config/`                                  | Daftar saham dan aturan bursa                                                                                 |
| `src/services/`                                | Pengambilan data harga                                                                                        |
| `src/repositories/`                            | Penyimpanan di browser                                                                                        |
| `src/stores/`, `src/views/`, `src/components/` | State dan tampilan                                                                                            |
| `netlify/functions/`                           | API harga                                                                                                     |

Hurufnya Plus Jakarta Sans, disimpan di `public/fonts/` beserta lisensinya (SIL Open Font License).

Spesifikasi lengkap ada di [project-context.md](project-context.md).
