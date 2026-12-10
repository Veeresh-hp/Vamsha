/**
 * Date formatting and conversion utilities for Vamsha.
 * UI displays and accepts DD/MM/YYYY (auto-formatting continuous `ddmmyyyy` digits)
 * while preserving year-only strings (`YYYY`) and converting to ISO `YYYY-MM-DD`
 * for relational storage and annual birthday/anniversary matching.
 */

/**
 * Auto-formats user keystrokes into `DD/MM/YYYY` as digits are typed.
 * If the user pastes an ISO date (`YYYY-MM-DD`), converts it immediately to `DD/MM/YYYY`.
 */
export function formatDmyInput(raw: string): string {
  const trimmed = raw.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }

  // Strip everything except digits and limit to 8 digits (ddmmyyyy)
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/**
 * Converts stored `YYYY-MM-DD` (or existing `DD/MM/YYYY` or `YYYY`) to display string.
 */
export function toDisplayDmy(stored: string | null | undefined): string {
  if (!stored) return '';
  const v = stored.trim();
  if (!v) return '';
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(v);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(v);
  if (dmyMatch) {
    return `${dmyMatch[1].padStart(2, '0')}/${dmyMatch[2].padStart(2, '0')}/${dmyMatch[3]}`;
  }
  return v;
}

/**
 * Converts user-entered `DD/MM/YYYY`, `DDMMYYYY`, `DD-MM-YYYY`, `YYYY-MM-DD`, or `YYYY`
 * into ISO storage format (`YYYY-MM-DD` or `YYYY`).
 */
export function toStorageIso(input: string | null | undefined): string | null {
  if (!input) return null;
  const v = input.trim();
  if (!v) return null;

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v);
  if (isoMatch) return v;

  const dmyMatch = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(v);
  if (dmyMatch) {
    const day = dmyMatch[1].padStart(2, '0');
    const month = dmyMatch[2].padStart(2, '0');
    const year = dmyMatch[3];
    return `${year}-${month}-${day}`;
  }

  const compactMatch = /^(\d{2})(\d{2})(\d{4})$/.exec(v);
  if (compactMatch) {
    return `${compactMatch[3]}-${compactMatch[2]}-${compactMatch[1]}`;
  }

  return v;
}

/**
 * Extracts a 4-digit year from either `DD/MM/YYYY`, `YYYY-MM-DD`, or `YYYY`.
 */
export function extractYearFromDate(val: string | null | undefined): string | null {
  if (!val) return null;
  const v = val.trim();
  const dmyMatch = /^\d{1,2}[/-]\d{1,2}[/-](\d{4})$/.exec(v);
  if (dmyMatch) return dmyMatch[1];
  const isoOrYear = /^(\d{4})/.exec(v);
  if (isoOrYear) return isoOrYear[1];
  const trailingYear = /(\d{4})$/.exec(v);
  return trailingYear ? trailingYear[1] : null;
}
