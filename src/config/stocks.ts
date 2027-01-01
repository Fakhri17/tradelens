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
