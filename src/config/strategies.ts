import type { StrategyName } from '../schemas/strategy'

export const strategyLabels: Record<StrategyName, { name: string; hint: string }> = {
  swing: { name: 'Swing', hint: 'ditahan beberapa hari' },
  bpjs: { name: 'BPJS', hint: 'beli pagi, jual sore' },
  bsjp: { name: 'BSJP', hint: 'beli sore, jual pagi' },
}
