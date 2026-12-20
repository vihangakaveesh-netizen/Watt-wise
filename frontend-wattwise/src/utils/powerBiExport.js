import { computeTariffBreakdown } from './cebTariff.js';

/**
 * Power BI friendly CSV export.
 *
 * Produces one "long" (tidy) table with a `record_type` column so a single file can be
 * loaded in Power BI and split with a slicer / filter:
 *   - appliance_usage   one row per user appliance (city, appliance, hours/day if recorded)
 *   - monthly_forecast  one row per forecast horizon (this_month / next_month)
 *   - tariff_breakdown  one row per CEB tariff block used by each this_month forecast,
 *                       plus a "Fixed charge" row per forecast
 */
export const POWER_BI_COLUMNS = [
  'record_type',
  'user_id',
  'user_name',
  'city',
  'period',
  'forecast_horizon',
  'appliance',
  'hours_per_day',
  'tariff_block',
  'block_kwh',
  'rate_lkr_per_kwh',
  'energy_cost_lkr',
  'fixed_charge_lkr',
  'predicted_kwh',
  'predicted_bill_lkr',
  'model_version',
  'created_at',
];

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

/** Escape one CSV cell (RFC 4180) and neutralise spreadsheet formula injection in text cells. */
export function toCsvCell(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  let text = String(value);
  if (FORMULA_PREFIX.test(text)) text = `'${text}`;
  if (/[",\r\n]/.test(text)) text = `"${text.replace(/"/g, '""')}"`;
  return text;
}

const toPeriod = (year, month) => {
  const y = Number(year);
  const m = Number(month);
  if (!Number.isInteger(y) || !Number.isInteger(m) || m < 1 || m > 12) return '';
  return `${y}-${String(m).padStart(2, '0')}`;
};

const nextPeriod = (year, month) => {
  const m = Number(month);
  const y = Number(year);
  if (!Number.isInteger(y) || !Number.isInteger(m)) return '';
  return m >= 12 ? toPeriod(y + 1, 1) : toPeriod(y, m + 1);
};

const numberOrBlank = (value) => (Number.isFinite(Number(value)) && value !== null && value !== '' ? Number(value) : '');

/**
 * @param {Array} userAppliances records from GET /api/user-appliances/user-appliances
 * @param {Array} forecasts records from GET /api/forecasts (user populated)
 * @returns {Array<Object>} rows keyed by POWER_BI_COLUMNS
 */
export function buildPowerBiRows(userAppliances = [], forecasts = []) {
  const cityByUser = new Map();
  userAppliances.forEach((record) => {
    if (record?.userId) cityByUser.set(String(record.userId), record.location || 'Unknown');
  });

  const rows = [];

  userAppliances.forEach((record) => {
    const userId = record?.userId ? String(record.userId) : '';
    (record?.appliances || []).forEach((appliance) => {
      rows.push({
        record_type: 'appliance_usage',
        user_id: userId,
        city: record.location || 'Unknown',
        appliance: appliance?.name || '',
        hours_per_day: numberOrBlank(appliance?.hoursPerDay),
        created_at: record.updatedAt || record.createdAt || '',
      });
    });
  });

  forecasts.forEach((forecast) => {
    const rawUser = forecast?.user;
    const userId = typeof rawUser === 'string' ? rawUser : rawUser?._id ? String(rawUser._id) : '';
    const base = {
      user_id: userId,
      user_name: forecast?.user?.name || '',
      city: cityByUser.get(userId) || 'Unknown',
      model_version: forecast?.modelVersion || '',
      created_at: forecast?.createdAt || '',
    };
    const horizons = [
      { key: 'this_month', period: toPeriod(forecast?.year, forecast?.month) },
      { key: 'next_month', period: nextPeriod(forecast?.year, forecast?.month) },
    ];

    horizons.forEach(({ key, period }) => {
      const prediction = forecast?.predictions?.[key];
      if (!prediction) return;
      rows.push({
        ...base,
        record_type: 'monthly_forecast',
        period,
        forecast_horizon: key,
        predicted_kwh: numberOrBlank(prediction.predicted_kwh),
        predicted_bill_lkr: numberOrBlank(prediction.predicted_bill_lkr),
      });
    });

    const thisMonthKwh = forecast?.predictions?.this_month?.predicted_kwh;
    if (thisMonthKwh === undefined || thisMonthKwh === null) return;

    const breakdown = computeTariffBreakdown(thisMonthKwh);
    const tariffBase = {
      ...base,
      record_type: 'tariff_breakdown',
      period: horizons[0].period,
      forecast_horizon: 'this_month',
    };
    breakdown.blocks.forEach((block) => {
      rows.push({
        ...tariffBase,
        tariff_block: block.label,
        block_kwh: block.kwh,
        rate_lkr_per_kwh: block.rateLkrPerKwh,
        energy_cost_lkr: block.energyCostLkr,
      });
    });
    rows.push({
      ...tariffBase,
      tariff_block: 'Fixed charge',
      fixed_charge_lkr: breakdown.fixedChargeLkr,
      predicted_kwh: numberOrBlank(thisMonthKwh),
      predicted_bill_lkr: breakdown.totalBillLkr,
    });
  });

  return rows;
}

export function rowsToCsv(rows, columns = POWER_BI_COLUMNS) {
  const header = columns.join(',');
  const body = rows.map((row) => columns.map((col) => toCsvCell(row[col])).join(','));
  return [header, ...body].join('\r\n');
}

/** Trigger a browser download. A UTF-8 BOM is added so Power BI / Excel read "–" etc. correctly. */
export function downloadCsv(csv, filename) {
  const blob = new Blob(['\uFEFF', csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function exportPowerBiCsv(userAppliances, forecasts, now = new Date()) {
  const rows = buildPowerBiRows(userAppliances, forecasts);
  const stamp = now.toISOString().slice(0, 10);
  downloadCsv(rowsToCsv(rows), `wattwise-powerbi-${stamp}.csv`);
  return rows.length;
}
