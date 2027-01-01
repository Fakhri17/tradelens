export const INDEX_CODE = 'COMPOSITE'

// Using today's constituents for past dates introduces survivorship bias in backtests.
export const lq45 = {
  source: 'Peng-00218/BEI.POP/11-2026',
  effectiveFrom: '2026-11-18',
  effectiveTo: '2027-01-29',
  verified: false,
  codes:
    'AADI ADMR ADRO AKRA AMMN AMRT ANTM ASII BBCA BBNI BBRI BBTN BMRI BRPT BUMI CPIN DEWA ELSA EMTK ERAA ESSA EXCL GGRM GOTO HRTA ICBP INCO INDF INDY INKP ISAT ITMG JPFA KLBF MBMA MDKA MEDC PGAS PTBA PWON SMGR TLKM UNTR UNVR WIFI'.split(
      ' ',
    ),
}

// BEI can move a stock to another sector, check this list on idx.co.id after every LQ45 change.
export const sectorList = {
  source: 'Klasifikasi IDX-IC di jejakbandar.com per 30 Desember 2026, bukan dokumen BEI',
  verified: false,
  sectors: {
    Energi: 'AADI ADMR ADRO AKRA BUMI DEWA ELSA INDY ITMG MEDC PGAS PTBA',
    'Barang baku': 'AMMN ANTM BRPT ESSA INCO INKP MBMA MDKA SMGR',
    Perindustrian: 'ASII UNTR',
    'Barang konsumen primer': 'AMRT CPIN GGRM ICBP INDF JPFA UNVR',
    'Barang konsumen non-primer': 'ERAA HRTA',
    Kesehatan: 'KLBF',
    Keuangan: 'BBCA BBNI BBRI BBTN BMRI',
    'Properti dan real estat': 'PWON',
    Teknologi: 'EMTK GOTO WIFI',
    Infrastruktur: 'EXCL ISAT TLKM',
  },
}

const sectorByCode = new Map(
  Object.entries(sectorList.sectors).flatMap(([sector, codes]) =>
    codes.split(' ').map((code) => [code, sector] as const),
  ),
)

export const getSector = (code: string) => sectorByCode.get(code) ?? null
