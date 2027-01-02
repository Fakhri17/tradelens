import type { FlowLevel, FlowPhase } from '../core/flow/moneyFlow'
import type { Stance } from '../core/flow/verdict'
import type { FlowPeriod } from '../schemas/broker'

export const levelLabels: Record<FlowLevel, string> = {
  strongIn: 'Akumulasi kuat',
  in: 'Akumulasi',
  neutral: 'Netral',
  out: 'Distribusi',
  strongOut: 'Distribusi kuat',
}

export const phaseLabels: Record<FlowPhase, { name: string; meaning: string }> = {
  quietBuying: {
    name: 'Akumulasi senyap',
    meaning: 'Harganya belum naik, tapi volumenya lebih banyak di sisi beli.',
  },
  backedRise: {
    name: 'Naik didukung volume',
    meaning: 'Harga naik dan volumenya ikut di sisi beli.',
  },
  unclear: {
    name: 'Belum jelas',
    meaning: 'Sisi beli dan sisi jual masih seimbang.',
  },
  quietSelling: {
    name: 'Distribusi terselubung',
    meaning: 'Harganya belum turun, tapi volumenya lebih banyak di sisi jual.',
  },
  backedFall: {
    name: 'Turun ditekan jual',
    meaning: 'Harga turun dan volumenya ikut di sisi jual.',
  },
}

export const stanceLabels: Record<Stance, string> = {
  ready: 'Boleh dipertimbangkan',
  wait: 'Tunggu dulu',
  avoid: 'Lewati dulu',
}

export const periodLabels: Record<FlowPeriod, string> = {
  minggu: '1 minggu',
  bulan: '1 bulan',
  kuartal: '3 bulan',
}
