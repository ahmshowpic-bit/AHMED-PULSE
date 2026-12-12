export function waDigits(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);else if (d.startsWith('0')) d = '20' + d.slice(1);
  return d;
}
