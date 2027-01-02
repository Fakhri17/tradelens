# IDX Trading Decision Support System

## 1. Ringkasan

Web analisis trading saham IDX dengan tiga mode:

- **Swing:** tahan 2–10 hari bursa
- **BPJS:** beli pagi, jual sore
- **BSJP:** beli sore, jual pagi

Tujuan: mencari kandidat saham, menguji profitabilitas lewat backtest (setelah biaya dan risiko), menyediakan trading plan, risk management, dan jurnal. Mudah dipahami awam dan responsif di HP.

Win rate 60–70% adalah target yang **diukur**, bukan dijanjikan. Aplikasi ini decision support, **bukan auto-trading**. Order dipasang manual lewat broker.

Project Vue 3 + Vite sudah ada. Jangan inisialisasi ulang.

## 2. Aturan Kerja AI Agent

- Sebelum coding: audit struktur, package.json, dependensi, config; pakai ulang yang ada; jelaskan rencana tahap berjalan.
- Kerjakan hanya tahap berjalan, tanpa perubahan di luar scope.
- Setelah tahap selesai: sebutkan file yang berubah, jalankan test dan build, beri cara tes manual, checklist, dan keterbatasan. Lalu **berhenti dan tunggu konfirmasi**.
- Jangan klaim test berhasil kalau belum dijalankan.
- Jangan mengarang data, kemampuan API, aturan BEI, atau hasil backtest. Jangan menjanjikan profit.
- Prioritas: correctness, security, maintainability, eksekusi realistis, transparansi hasil.

## 3. Stack

Vue 3 Composition API (`<script setup>`), Vite, Vue Router, Pinia, Tailwind CSS, Lightweight Charts, Lucide Vue Next, VueUse, Zod, Decimal.js, Dexie (IndexedDB), Vitest, Vue Test Utils, Netlify + Netlify Functions.

Pakai versi yang kompatibel. Jangan menambah library tanpa kebutuhan jelas. Ikuti JavaScript/TypeScript sesuai project. Kode berbahasa Inggris, UI berbahasa Indonesia.

## 4. Arsitektur

```text
src/
  components/ layouts/ views/ router/ composables/ stores/
  services/ (api, providers)
  repositories/
  lib/indexeddb/
  core/ (indicators, strategies, screener, backtest, metrics, risk, market)
  config/ (stocks, strategies, exchange)
  schemas/ utils/ tests/
netlify/functions/
netlify.toml
```

Alur: Views → Pinia/Composables → Core/Repositories → Providers → Dexie / Netlify Function.

- `core/` berupa pure functions, tidak bergantung pada Vue, Pinia, atau browser.
- Zod untuk validasi API, config, dan data tersimpan. Decimal.js untuk harga, fee, P/L, dan sizing.
- Hindari abstraksi berlebihan, duplikasi, overengineering.

### Pinia (setup stores, hanya state antarhalaman)

`market`, `settings`, `screener`, `watchlist`, `backtest`, `journal`. Store memanggil core dan repository, tidak berisi business logic.

### Penyimpanan

Tanpa backend database dan tanpa login.

- **Dexie:** cache OHLCV (bisa dibuat ulang), settings, watchlist, jurnal, snapshot backtest. Pakai index, schema versioning, cache expiration, dan batas ukuran cache.
- **localStorage:** hanya theme, filter terakhir, preferensi UI (try/catch).
- Export/import JSON untuk backup. Error storage tidak boleh membuat aplikasi crash.

## 5. Data Pasar

`GET /api/saham?kode=BBCA` (Netlify Function) → `https://query1.finance.yahoo.com/v8/finance/chart/BBCA.JK?range=2y&interval=1d`

Yahoo tidak resmi dan bisa delay. Provider harus mudah diganti.

- Validasi kode saham dan upstream host.
- Tangani timeout, rate limit, HTTP error, respons tidak valid; retry terbatas dengan exponential backoff.
- Cache respons sukses 5 menit, jangan cache error, deduplikasi request.
- Normalisasi OHLCV; tangani null, timestamp duplikat, candle tidak valid, corporate action; bedakan adjusted price dan harga eksekusi.
- Tanpa data dummy di production.
- Zona waktu Asia/Jakarta. Tampilkan sumber, waktu data, waktu pembaruan.
- Bedakan data penutupan, sementara, tertunda, basi, tidak tersedia. Data hari bursa terakhir tidak basi saat libur.
- Data IHSG untuk kondisi pasar.
- Daftar semua saham: `GET /api/daftar-saham` → `https://query1.finance.yahoo.com/v7/finance/spark` (20 kode per permintaan, hanya harga penutupan setahun).
- Universe sinyal dan backtest: LQ45 di satu config dengan tanggal berlaku. Waspadai survivorship bias di backtest.
- Scan maksimal 5 saham bersamaan, ada progress; yang gagal tidak menghentikan lainnya.
- Ringkasan broker: `GET /api/broker?kode=BBCA&periode=bulan` → IndexAlpha, API key hanya di server (`INDEXALPHA_API_KEY`), diambil hanya saat pengguna meminta karena jatahnya terbatas.
- Di luar scope: Stockbit MCP dan provider tambahan lainnya.

## 6. Aturan BEI

Config jam/sesi, kalender bursa, pra-pembukaan/penutupan, fraksi harga, ARA/ARB, dan lot, beserta sumber dan tanggal berlaku. Beri label **BELUM DIVERIFIKASI** sampai pemilik project mengecek di idx.co.id.

- 1 lot = 100 lembar.
- Bulatkan harga secara konservatif sesuai fraksi dan arah transaksi.
- Pakai aturan historis untuk periode backtest kalau ada; kalau tidak, tampilkan keterbatasannya.
- Hitungan hari memakai hari bursa.
- Swing dan BPJS hanya memakai candle yang sudah tutup. BSJP boleh candle sementara.

## 7. Indikator dan Filter

EMA20, EMA50, RSI14, ATR14, SMA volume 20, relative volume, rata-rata nilai transaksi 20 hari, price change, opening gap, range position.

```text
Range Position  = (Close - Low) / (High - Low)   // tidak valid jika High = Low
Relative Volume = Volume / rata-rata 20 candle SEBELUMNYA
Nilai transaksi = Close x Volume (estimasi)
```

Filter umum: nilai transaksi rata-rata 20 hari ≥ Rp10 miliar, data valid dan tidak basi, histori cukup, memenuhi aturan BEI.

Filter IHSG opsional (EMA20, EMA50, perubahan harga): Bullish, Sideways, Bearish, Tidak Diketahui, dengan aturan transparan.

## 8. Strategi (semua parameter bisa diubah)

### Swing

Sinyal: Close > EMA50; EMA20 > EMA50; RSI14 crossover 45 (sebelumnya ≤ 45, sekarang > 45); volume > rata-rata 20 hari; lolos filter umum.

- Entry di open hari bursa berikutnya (hari ke-1).
- Stop = Entry − 1,5 × ATR14 candle sinyal.
- Target = Entry + 1,5 × (Entry − Stop).
- **Stop aktif sejak hari ke-1.** Target dan exit lain mulai hari ke-2.
- Exit paling lambat di close hari ke-10.
- Open melompati stop/target: exit di open.

### BPJS

Sinyal: Close > EMA20; range position ≥ 0,75; volume > 1,5 × rata-rata 20 hari; lolos filter umum.

- Entry di open hari bursa berikutnya; batal jika gap naik > 2%.
- Stop −2%, target +3%; kalau tidak kena, exit di close hari itu.
- Urutan harga intraday tidak diketahui; jangan pakai informasi setelah open untuk entry.

### BSJP

Sinyal menjelang tutup: close sementara > EMA20; range position ≥ 0,75; volume sementara > 1,5 × rata-rata 20 hari; belum menyentuh ARA; lolos filter umum.

- Entry menjelang tutup, exit di open hari bursa berikutnya.
- Label **DATA SEMENTARA**, tampilkan jam data dan risiko overnight gap.
- Sinyal hanya jika delay data ≤ 15 menit (configurable) dan data tersedia.
- Backtest hanya **proxy**: entry di close, exit di open berikutnya. Jelaskan execution bias-nya; ini bukan backtest intraday yang valid.

### Bandarmologi

- **Jejak volume** (semua saham): perkiraan dari posisi harga tutup dan volume. Wajib dilabeli perkiraan, tidak boleh disebut data broker.
- **Ringkasan broker**: hanya dari data asli IndexAlpha. Kalau tidak ada, tampilkan belum diambil, jangan diisi perkiraan.
- **Kesimpulan** (boleh dipertimbangkan, tunggu, lewati): aturan transparan yang menampilkan alasan mendukung dan alasan waspada. Belum diuji, jadi tidak boleh ditampilkan sebagai peluang untung.

## 9. Screener

Tab Swing, BPJS, BSJP. Tampilkan kode, nama, sektor, harga, perubahan, volume, relative volume, likuiditas, indikator, kriteria lolos/gagal, skor, trading plan, waktu data.

Status: Memenuhi Kriteria, Watchlist, Tidak Memenuhi, Data Tidak Mencukupi, Data Tidak Tersedia.

Skor 0–100 (tren, momentum, volume, likuiditas, kondisi pasar, kualitas sinyal), bobot transparan dan configurable. Skor bukan probabilitas untung dan tidak boleh mengalahkan filter wajib.

Ada search, sort, filter sektor/skor, watchlist, refresh. Kalau tidak ada kandidat, tampilkan "Belum ada yang cocok" dan jangan dorong pengguna untuk tetap membeli.

## 10. Backtest

Pure dan deterministik.

- Tanpa data masa depan. Satu posisi per saham per mode.
- Sinyal tanpa candle eksekusi tidak diperdagangkan; pisahkan posisi selesai dan terbuka.
- Stop dan target di candle yang sama: anggap stop dulu.
- Tangani gap, corporate action, suspensi, ARB, likuiditas. Jangan anggap semua order terisi atau mengarang harga fill.
- Default: fee beli 0,15%, fee jual 0,25%, slippage 1 fraksi per sisi, lot 100.

Validasi: 70% data awal untuk tuning, 30% akhir untuk out-of-sample, dipisah berdasarkan tanggal dengan cut-off sama untuk semua mode. Warm-up indikator tidak dihitung sebagai hasil. Posisi yang melewati batas ditangani eksplisit. Kunci parameter sebelum menguji. Waspadai look-ahead, survivorship, selection bias, overfitting.

Cakupan: satu saham atau agregat LQ45 (agregat statistik, bukan simulasi portofolio).

### Metrik (setelah biaya)

Total trades/win/loss/breakeven, win rate, gross dan net profit, net return, average win/loss, expectancy, profit factor, max drawdown, risk/reward aktual, total biaya, rata-rata holding, win/loss beruntun, exposure time.

```text
Win Rate      = Winning Trades / Closed Trades x 100%
Expectancy    = (P_win x Avg Win) - (P_loss x |Avg Loss|)
Profit Factor = total P&L positif / |total P&L negatif|
```

Tangani pembagian nol dan trade kosong.

Visual: equity curve, drawdown, performa bulanan, distribusi dan riwayat trade, perbandingan strategi, in-sample vs out-of-sample, buy and hold (periode dan biaya sebanding).

Peringatan: trade < 30, expectancy negatif, profit factor < 1, net profit negatif, drawdown melewati batas, data kurang. 30 trade bukan bukti kecukupan statistik. Utamakan net profit, expectancy, drawdown, profit factor, konsistensi daripada win rate.

## 11. Lot Calculator

Input: modal, cash, entry, stop, target, % risiko (default 1%), fee, slippage, alokasi maksimum.

```text
Risk Budget = Modal x % Risiko
Lot = floor(Risk Budget / risiko per lembar / 100)
```

Risiko per lembar termasuk jarak stop, fee, slippage. Lot dibatasi juga oleh cash dan alokasi maksimum.

Output: lot, lembar, modal terpakai, estimasi risiko, potensi untung bersih dan rugi, risk/reward, break-even. BSJP memakai skenario gap overnight (configurable). Tampilkan bahwa rugi aktual bisa melebihi estimasi.

## 12. Jurnal

Simbol, strategi, waktu dan harga entry/exit, lot, fee aktual, stop/target rencana, alasan, catatan, status. Hitung modal, gross/net P&L, return, holding period. Statistik global, per strategi, bulanan. CRUD, filter, export CSV, backup/restore JSON. Pakai angka yang diinput pengguna, bukan hasil backtest.

## 13. Halaman

Daftar saham (halaman awal: IHSG, status pasar, sinyal, lalu semua saham BEI dengan filter sekali klik; sinyal dan volume rata-rata hanya untuk LQ45 dan favorit), Sinyal beli (screener), Detail Saham (candlestick, volume, EMA, RSI, ATR, trading plan, marker sinyal), Uji strategi (backtest), Hitung lot, Jurnal, Favorit (watchlist: tabel kesimpulan, catatan, dan panel bandarmologi), Pengaturan. Panel bandarmologi juga ada di Detail Saham.

Bahasa tampilan: santai dan mudah dipahami, memakai "kamu". Istilah teknis cukup disebut di keterangan, misalnya "turun terdalam (drawdown)".

## 14. Settings

- Umum: modal, fee, slippage, risiko, alokasi maksimum, batas likuiditas, filter pasar, batas kesegaran data.
- Strategi: periode EMA/RSI/ATR, level RSI, ATR multiplier, risk/reward, holding period, volume multiplier, range position, gap maksimum, stop/target, jam screening BSJP, skenario gap, filter ARA.
- Ranking: bobot tren, momentum, volume, likuiditas, kondisi pasar.

Validasi Zod, reset default, snapshot config. Perubahan setting tidak mengubah hasil historis yang tersimpan.

## 15. UI dan Performa

Mobile-first, minimalis, gelap sebagai bawaan dengan pilihan light/dark/system, sidebar desktop dan navigasi mobile, format Rupiah, tooltip istilah. State loading, empty, error, retry, basi. Status tidak hanya dibedakan warna. Hindari visual mirip judi.

Lazy route, batch 5, cache Dexie, pagination, hindari hitung ulang dan deep reactivity pada data besar, bersihkan chart dan listener, progress dan cancel bila memungkinkan.

## 16. Testing

Vitest untuk indikator, strategi, backtest (entry, exit, konflik stop/target, gap, fee, slippage, holding, posisi belum selesai), metrik, risk, pembulatan fraksi, kalender, validasi, cache, repository, store. Fixture sintetis hanya untuk test. Core bisa diuji tanpa internet dan framework.

## 17. Deployment

Netlify: `netlify.toml`, route `/api/saham`, SPA redirect yang tidak menimpa API, README (instalasi, test, build, deploy, sumber data, keterbatasan backtest). Jangan andalkan filesystem/memory Functions sebagai penyimpanan.

## 18. Roadmap

- [x] **1a** Audit project, router, Pinia, Netlify Function, validasi data, chart dasar
- [x] **1b** Cache Dexie dan config BEI/LQ45
- [x] **2** Indikator, filter likuiditas, sinyal Swing, settings, unit test
- [x] **3** Backtest Swing, biaya, metrik, equity curve, 70/30
- [x] **4** Screener Swing, ranking, filter IHSG, watchlist
- [x] **5** BPJS: sinyal, backtest, screener, test
- [x] **6** BSJP: sinyal sementara, filter ARA, backtest proxy
- [x] **7** Lot calculator, jurnal, backup/export
- [x] **8** Dashboard, responsif, theme, aksesibilitas, performa
- [x] **8b** Bandarmologi: jejak volume, ringkasan broker, kesimpulan, tema baru
- [ ] **9** Final test, build, deploy, dokumentasi

**Ditunda (di luar MVP):** Supabase/Auth, portfolio backtest, walk-forward, sensitivity analysis, paper trading, Web Worker.

**Mulai dari 1a saja.**
