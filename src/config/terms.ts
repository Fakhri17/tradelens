export const terms = {
  ihsg: {
    name: 'IHSG',
    meaning:
      'Angka gabungan dari harga semua saham di Bursa Efek Indonesia. Kalau IHSG turun, kebanyakan saham biasanya ikut turun.',
  },
  lq45: {
    name: 'LQ45',
    meaning:
      'Daftar 45 saham besar yang ramai diperdagangkan. Bursa yang memilih dan memperbaruinya secara berkala.',
  },
  lot: {
    name: 'Lot',
    meaning: 'Satuan beli saham. 1 lot isinya 100 lembar, jadi modal 1 lot adalah harga kali 100.',
  },
  volume: {
    name: 'Volume',
    meaning:
      'Jumlah lembar saham yang berpindah tangan dalam sehari. Di sini dibandingkan dengan rata-rata 20 hari terakhir.',
  },
  ema: {
    name: 'Rata-rata harga (EMA)',
    meaning:
      'Rata-rata harga yang lebih memperhitungkan hari-hari terbaru. Harga di atas garis ini berarti sedang lebih mahal dari biasanya, tandanya lagi naik.',
  },
  rsi: {
    name: 'Tenaga beli (RSI)',
    meaning:
      'Membandingkan kenaikan dan penurunan harga belakangan ini, dari 0 sampai 100. Di atas 50 berarti kenaikannya lebih besar.',
  },
  atr: {
    name: 'Gerak harian (ATR)',
    meaning:
      'Seberapa lebar harga biasanya naik turun dalam sehari, dalam rupiah. Dipakai untuk menentukan jarak batas rugi.',
  },
  ara: {
    name: 'ARA',
    meaning:
      'Batas kenaikan harga dalam sehari yang dipasang bursa. Saham yang sudah mentok di sini biasanya susah dibeli.',
  },
}

export type TermName = keyof typeof terms
