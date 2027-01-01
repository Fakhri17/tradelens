export const terms = {
  ihsg: {
    name: 'IHSG',
    meaning:
      'Indeks Harga Saham Gabungan, ukuran naik turunnya harga semua saham di Bursa Efek Indonesia.',
  },
  lq45: {
    name: 'LQ45',
    meaning:
      'Daftar 45 saham besar yang ramai diperdagangkan, dipilih bursa dan diperbarui berkala.',
  },
  ema: {
    name: 'EMA',
    meaning:
      'Rata-rata harga yang lebih memperhitungkan hari-hari terbaru. Harga di atas EMA berarti sedang di atas rata-ratanya.',
  },
  rsi: {
    name: 'RSI',
    meaning:
      'Perbandingan kenaikan dan penurunan harga belakangan ini, dari 0 sampai 100. Di atas 50 berarti kenaikannya lebih besar.',
  },
  atr: {
    name: 'ATR',
    meaning: 'Rata-rata lebar gerak harga dalam sehari, dalam rupiah. Dipakai untuk jarak stop.',
  },
  ara: {
    name: 'ARA',
    meaning:
      'Auto rejection atas, harga tertinggi yang diizinkan bursa untuk hari itu. Saham yang menyentuhnya biasanya sulit dibeli.',
  },
}

export type TermName = keyof typeof terms
