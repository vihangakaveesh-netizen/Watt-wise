/**
 * 2025 CEB domestic progressive block tariff.
 *
 * Mirrors `compute_bill_lkr()` in backend-wattwise/src/services/ml_service.py so the
 * per-block breakdown in the Power BI export adds up to the bill the ML service returns.
 * If the tariff changes, update both places.
 */
export const CEB_TARIFF_BLOCKS = [
  { label: '0-30 kWh', low: 0, high: 30, rateLkrPerKwh: 4, fixedChargeLkr: 75 },
  { label: '31-60 kWh', low: 30, high: 60, rateLkrPerKwh: 6, fixedChargeLkr: 200 },
  { label: '61-90 kWh', low: 60, high: 90, rateLkrPerKwh: 14, fixedChargeLkr: 400 },
  { label: '91-120 kWh', low: 90, high: 120, rateLkrPerKwh: 20, fixedChargeLkr: 1000 },
  { label: '121-180 kWh', low: 120, high: 180, rateLkrPerKwh: 33, fixedChargeLkr: 1500 },
  { label: '180+ kWh', low: 180, high: Infinity, rateLkrPerKwh: 52, fixedChargeLkr: 2000 },
];

const DEFAULT_FIXED_CHARGE_LKR = 75;

const round = (value, digits = 2) => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

/**
 * Split a monthly kWh value into tariff blocks.
 * @param {number} kwh monthly consumption
 * @returns {{ blocks: Array<{label:string, kwh:number, rateLkrPerKwh:number, energyCostLkr:number}>,
 *             energyCostLkr:number, fixedChargeLkr:number, totalBillLkr:number }}
 */
export function computeTariffBreakdown(kwh) {
  const usage = Number(kwh);
  if (!Number.isFinite(usage) || usage <= 0) {
    return {
      blocks: [],
      energyCostLkr: 0,
      fixedChargeLkr: DEFAULT_FIXED_CHARGE_LKR,
      totalBillLkr: DEFAULT_FIXED_CHARGE_LKR,
    };
  }

  const blocks = [];
  let energyCost = 0;
  let fixedCharge = DEFAULT_FIXED_CHARGE_LKR;

  for (const block of CEB_TARIFF_BLOCKS) {
    if (usage <= block.low) break;
    const used = Math.min(usage, block.high) - block.low;
    const cost = used * block.rateLkrPerKwh;
    energyCost += cost;
    fixedCharge = block.fixedChargeLkr;
    blocks.push({
      label: block.label,
      kwh: round(used, 3),
      rateLkrPerKwh: block.rateLkrPerKwh,
      energyCostLkr: round(cost),
    });
  }

  return {
    blocks,
    energyCostLkr: round(energyCost),
    fixedChargeLkr: fixedCharge,
    totalBillLkr: round(energyCost + fixedCharge),
  };
}
