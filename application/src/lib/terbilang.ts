const WORDS = [
  '',
  'Satu',
  'Dua',
  'Tiga',
  'Empat',
  'Lima',
  'Enam',
  'Tujuh',
  'Delapan',
  'Sembilan',
  'Sepuluh',
  'Sebelas',
];

function convertInt(n: bigint): string {
  if (n < 0n) return `Minus ${convertInt(-n)}`;
  if (n < 12n) return WORDS[Number(n)];
  if (n < 20n) return `${convertInt(n - 10n)} Belas`;
  if (n < 100n) {
    const tens = convertInt(n / 10n);
    const rem = n % 10n;
    return rem === 0n ? `${tens} Puluh` : `${tens} Puluh ${convertInt(rem)}`;
  }
  if (n < 200n) {
    const rem = n - 100n;
    return rem === 0n ? 'Seratus' : `Seratus ${convertInt(rem)}`;
  }
  if (n < 1000n) {
    const hundreds = convertInt(n / 100n);
    const rem = n % 100n;
    return rem === 0n ? `${hundreds} Ratus` : `${hundreds} Ratus ${convertInt(rem)}`;
  }
  if (n < 2000n) {
    const rem = n - 1000n;
    return rem === 0n ? 'Seribu' : `Seribu ${convertInt(rem)}`;
  }
  if (n < 1_000_000n) {
    const thousands = convertInt(n / 1000n);
    const rem = n % 1000n;
    return rem === 0n ? `${thousands} Ribu` : `${thousands} Ribu ${convertInt(rem)}`;
  }
  if (n < 1_000_000_000n) {
    const millions = convertInt(n / 1_000_000n);
    const rem = n % 1_000_000n;
    return rem === 0n ? `${millions} Juta` : `${millions} Juta ${convertInt(rem)}`;
  }
  if (n < 1_000_000_000_000n) {
    const billions = convertInt(n / 1_000_000_000n);
    const rem = n % 1_000_000_000n;
    return rem === 0n ? `${billions} Miliar` : `${billions} Miliar ${convertInt(rem)}`;
  }
  const trillions = convertInt(n / 1_000_000_000_000n);
  const rem = n % 1_000_000_000_000n;
  return rem === 0n ? `${trillions} Triliun` : `${trillions} Triliun ${convertInt(rem)}`;
}

export function terbilang(amount: number | string | bigint, currencySuffix = 'Rupiah'): string {
  const numeric = typeof amount === 'bigint' ? amount : BigInt(Math.round(Number(amount)));
  if (numeric === 0n) return `Nol ${currencySuffix}`.trim();
  return `${convertInt(numeric)} ${currencySuffix}`.replace(/\s+/g, ' ').trim();
}
