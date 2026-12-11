export type Millimes = number;

export function addMillimes(a: Millimes, b: Millimes): Millimes {
  return a + b;
}

export function subtractMillimes(a: Millimes, b: Millimes): Millimes {
  return a - b;
}

export function remainingInvoiceMillimes(ttcMillimes: Millimes, receivedMillimes: Millimes, withholdingMillimes = 0): Millimes {
  return ttcMillimes - receivedMillimes - withholdingMillimes;
}

export function formatMillimes(value: Millimes): string {
  const sign = value < 0 ? "-" : "";
  const absolute = Math.abs(value);
  const whole = Math.floor(absolute / 1000);
  const decimal = String(absolute % 1000).padStart(3, "0");
  return `${sign}${whole}.${decimal} DT`;
}
