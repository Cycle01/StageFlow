// Display helpers: every category, tag and chip label starts with a capital letter.

/** "gluten_free" → "Gluten free", "drink" → "Drink". */
export function sentence(value: string | null | undefined): string {
  if (!value) return '';
  const text = value.replace(/_/g, ' ').trim();
  return text.charAt(0).toLocaleUpperCase('ro-RO') + text.slice(1);
}

/** Acronyms and brand codes that stay upper case. */
const KEEP_UPPER = new Set(['BT', 'KFC', 'LIDL', 'MAI', 'ATM', 'VIP', 'FDA', 'KAF', 'BBQ', 'DJ', 'UV', 'TV', 'XL', 'NBR', 'POV', 'SUP', 'NIBIRU']);

/**
 * Official map names come in ALL CAPS ("TOP-UP", "ACCES RAPID", "MUZEUL PLANETELOR").
 * Turn those into Title Case for panels and lists; mixed-case names are kept as they are.
 */
export function displayName(value: string | null | undefined): string {
  if (!value) return '';
  if (value !== value.toUpperCase() || !/[A-ZĂÂÎȘȚ]/.test(value)) return sentence(value);
  return value.split(/(\s+|-|\/|:)/).map((part) => {
    if (!part.trim() || /^[-/:]$/.test(part) || KEEP_UPPER.has(part)) return part;
    const lower = part.toLocaleLowerCase('ro-RO');
    return lower.charAt(0).toLocaleUpperCase('ro-RO') + lower.slice(1);
  }).join('');
}
