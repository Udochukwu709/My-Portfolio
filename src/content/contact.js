// Contact details for the closing call to action and the footer.
// Only what appears in the portfolio artwork's footer — nothing invented.

export const CONTACT = {
  // As shown in the artwork's footer ("08037241201"). Used for a tel: link.
  phone: '08037241201',

  // WhatsApp: the same number in international form (+234, leading 0
  // dropped), confirmed by the owner. Set to null to fall back to the phone.
  whatsapp: 'https://wa.me/2348037241201',

  // Instagram, supplied by the owner. Shown in the footer as @handle.
  instagram: { handle: 'UdoPrime01', url: 'https://www.instagram.com/udoprime01/' },
};

// The single destination of the "Let's bring it to life" call to action:
// WhatsApp when it is configured, otherwise the phone number.
export function ctaDestination(c = CONTACT) {
  if (c.whatsapp && /^https:\/\//.test(c.whatsapp)) return { href: c.whatsapp, label: 'Message me on WhatsApp', external: true };
  if (c.phone) return { href: `tel:${c.phone.replace(/[^\d+]/g, '')}`, label: `Call ${c.phone}`, external: false };
  return null;
}
