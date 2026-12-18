/**
 * Helpers for sharing pre-filled bilingual Birthday & Wedding Anniversary wishes via WhatsApp.
 */

function cleanPhoneForWa(phone?: string | null): string {
  if (!phone) return '';
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits.length >= 10 ? digits : '';
}

export function buildBirthdayWishUrl(name: string, years: number, phone?: string | null): string {
  const num = cleanPhoneForWa(phone);
  const msg = `Happy ${years}th Birthday ${name}! Wishing you health, joy, and blessings from our Vamsha family!\nಹುಟ್ಟುಹಬ್ಬದ ಹಾರ್ದಿಕ ಶುಭಾಶಯಗಳು ${name} ಅವರಿಗೆ! 🎉🎂`;
  return `https://wa.me/${num}?text=${encodeURIComponent(msg)}`;
}

export function buildAnniversaryWishUrl(
  nameA: string,
  nameB: string,
  years: number,
  phone?: string | null
): string {
  const num = cleanPhoneForWa(phone);
  const msg = `Happy ${years}th Wedding Anniversary to ${nameA} & ${nameB}! Wishing you many more years of togetherness from our Vamsha family!\nವಿವಾಹ ವಾರ್ಷಿಕೋತ್ಸವದ ಹಾರ್ದಿಕ ಶುಭಾಶಯಗಳು! 💐❤️`;
  return `https://wa.me/${num}?text=${encodeURIComponent(msg)}`;
}
