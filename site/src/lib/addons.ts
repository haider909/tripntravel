// Extras a customer can ask for while booking. They have no fixed price: staff add it to the quote.
export const FLIGHT_ADDONS = [
  'Extra baggage',
  'Travel insurance',
  'Airport pick and drop',
  'Hotel at destination',
  'Seat selection',
  'Wheelchair help at the airport',
] as const;

export const PACKAGE_ADDONS = ['Travel insurance', 'Airport pick and drop', 'Wheelchair help at the airport'] as const;

/** The line saved with the booking, or nothing when no extra was ticked. */
export const addOnLine = (chosen: readonly string[]) => (chosen.length ? `Add-ons asked: ${chosen.join(', ')}` : '');
