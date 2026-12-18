import { dec, Decimal, money4 } from '@/lib/decimal';

export interface TradeCostingInputSku {
  key: string; // company:ba:plant:material
  obQty: string | number;
  obValue: string | number;
  purchaseQty: string | number;
  purchaseValue: string | number;
  transfersIn: Array<{ fromKey: string; qty: string | number }>;
  mixInputs?: Array<{ fromKey: string; qty: string | number }>;
  outflowQty: string | number;
  borrowPrice?: string | number;
  marketPrice?: string | number;
}

export interface TradeCostingSkuResult {
  key: string;
  unitCost: string;
  closingQty: string;
  closingValue: string;
  outflowValue: string;
  usedFallbackPrice: 'NONE' | 'BORROW' | 'MARKET';
}

/**
 * Deterministic Trade Costing V5 iterative weighted-average solver with multi-hop transfers,
 * commodity mixing (BMIXING->MIXIN->MIXOUT->AMIXING), and Borrow/Market fallback.
 */
export function runTradeCostingV5(
  skus: TradeCostingInputSku[],
  maxIterations = 50,
  epsilon = new Decimal('0.0001')
): { iterations: number; converged: boolean; results: TradeCostingSkuResult[] } {
  const unitCosts = new Map<string, Decimal>();
  for (const s of skus) {
    const baseQty = dec(s.obQty).plus(dec(s.purchaseQty));
    const baseVal = dec(s.obValue).plus(dec(s.purchaseValue));
    unitCosts.set(s.key, baseQty.greaterThan(0) ? baseVal.dividedBy(baseQty) : dec(s.borrowPrice ?? s.marketPrice ?? 0));
  }

  let iterations = 0;
  let converged = false;

  while (iterations < maxIterations) {
    iterations++;
    let maxDelta = dec(0);

    for (const s of skus) {
      let totalQty = dec(s.obQty).plus(dec(s.purchaseQty));
      let totalVal = dec(s.obValue).plus(dec(s.purchaseValue));

      for (const trf of s.transfersIn) {
        const srcRate = unitCosts.get(trf.fromKey) ?? dec(0);
        const q = dec(trf.qty);
        totalQty = totalQty.plus(q);
        totalVal = totalVal.plus(q.times(srcRate));
      }

      for (const mix of s.mixInputs ?? []) {
        const srcRate = unitCosts.get(mix.fromKey) ?? dec(0);
        const q = dec(mix.qty);
        totalQty = totalQty.plus(q);
        totalVal = totalVal.plus(q.times(srcRate));
      }

      const prev = unitCosts.get(s.key) ?? dec(0);
      const next = totalQty.greaterThan(0)
        ? totalVal.dividedBy(totalQty)
        : dec(s.borrowPrice ?? s.marketPrice ?? 0);

      const delta = next.minus(prev).abs();
      if (delta.greaterThan(maxDelta)) maxDelta = delta;
      unitCosts.set(s.key, next);
    }

    if (maxDelta.lessThanOrEqualTo(epsilon)) {
      converged = true;
      break;
    }
  }

  const results: TradeCostingSkuResult[] = skus.map((s) => {
    let totalInQty = dec(s.obQty).plus(dec(s.purchaseQty));
    for (const t of s.transfersIn) totalInQty = totalInQty.plus(dec(t.qty));
    for (const m of s.mixInputs ?? []) totalInQty = totalInQty.plus(dec(m.qty));

    const outQty = dec(s.outflowQty);
    let usedFallbackPrice: 'NONE' | 'BORROW' | 'MARKET' = 'NONE';
    let rate = unitCosts.get(s.key) ?? dec(0);

    if (totalInQty.lessThan(outQty) || rate.isZero()) {
      if (s.borrowPrice && dec(s.borrowPrice).greaterThan(0)) {
        rate = dec(s.borrowPrice);
        usedFallbackPrice = 'BORROW';
      } else if (s.marketPrice && dec(s.marketPrice).greaterThan(0)) {
        rate = dec(s.marketPrice);
        usedFallbackPrice = 'MARKET';
      }
    }

    const closingQty = totalInQty.minus(outQty);
    return {
      key: s.key,
      unitCost: rate.toDecimalPlaces(6).toFixed(6),
      closingQty: closingQty.toDecimalPlaces(4).toFixed(4),
      closingValue: money4(closingQty.times(rate)),
      outflowValue: money4(outQty.times(rate)),
      usedFallbackPrice,
    };
  });

  return { iterations, converged, results };
}

/**
 * Inventory Aging classifier (DS01 = DEATH STOCK, >=360d = SLOW MOVING, 6 bands, USD conversion)
 */
export function classifyInventoryAging(params: {
  idleDays: number;
  slocOrFlag: string;
  valueIdr: string | number;
  usdRate: string | number;
}) {
  const d = params.idleDays;
  const classification =
    params.slocOrFlag === 'DS01'
      ? 'DEATH STOCK'
      : d >= 360
        ? 'SLOW MOVING'
        : 'ACTIVE';

  const bucket =
    d < 360
      ? '<360d'
      : d < 730
        ? '1-2Y'
        : d < 1095
          ? '2-3Y'
          : d < 1460
            ? '3-4Y'
            : d < 1825
              ? '4-5Y'
              : '>5Y';

  const valueUsd = money4(dec(params.valueIdr).dividedBy(dec(params.usdRate)));
  return { classification, bucket, valueUsd };
}

/**
 * Commercial & Fiscal Fixed Asset Monthly Depreciation (SL / DDB) replacing 5 legacy stp* procs
 */
export function calculateMonthlyDepreciation(params: {
  acqCost: string | number;
  currentNbv: string | number;
  method: 'SL' | 'DDB';
  lifeMonths: number;
}): { deprAmount: string; newNbv: string } {
  const nbv = dec(params.currentNbv);
  if (nbv.lessThanOrEqualTo(0) || params.lifeMonths <= 0) {
    return { deprAmount: '0.0000', newNbv: money4(nbv) };
  }

  const raw =
    params.method === 'SL'
      ? dec(params.acqCost).dividedBy(params.lifeMonths)
      : nbv.times(2).dividedBy(params.lifeMonths);

  const depr = raw.greaterThan(nbv) ? nbv : raw;
  return {
    deprAmount: money4(depr),
    newNbv: money4(nbv.minus(depr)),
  };
}

/**
 * Actual/360 daily loan interest accrual + 15% PPh 23 WHT (24-102-01)
 */
export function calculateLoanAccrualActual360(params: {
  principal: string | number;
  annualRatePercent: string | number;
  days: number;
}) {
  const interest = dec(params.principal)
    .times(dec(params.annualRatePercent).dividedBy(100))
    .times(params.days)
    .dividedBy(360);
  const wht15 = interest.times('0.15');
  return {
    interestAmount: money4(interest),
    wht15Amount: money4(wht15),
    netPayable: money4(interest.minus(wht15)),
  };
}
