const LEGAL_SUFFIXES = new Set([
  'LLC',
  'L L C',
  'INC',
  'INCORPORATED',
  'LTD',
  'LIMITED',
  'CO',
  'COMPANY',
  'CORP',
  'CORPORATION',
  'SA',
  'SAS',
  'NV',
  'BV',
  'GMBH',
  'AG',
  'PLC',
  'LP',
  'LLP',
  'PC',
  'PA',
])

export function normalizeName(value: string): string {
  const cleaned = value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/&/g, ' AND ')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ')

  if (!cleaned) return ''

  const parts = cleaned.split(' ')
  while (parts.length > 1 && LEGAL_SUFFIXES.has(parts[parts.length - 1])) {
    parts.pop()
  }
  return parts.join(' ')
}

export function tokens(value: string): string[] {
  return normalizeName(value)
    .split(' ')
    .filter((part) => part.length > 1)
}
