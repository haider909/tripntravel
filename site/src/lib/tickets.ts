// Ticket and document files of a booking: used by the staff portal, the customer pages, the data route and the emails.

export const MAX_TICKET_FILES = 5;

/** The files saved for a booking. Bookings from before several files were possible have only the one path. */
export function ticketPaths(offer: { ticket_path?: string | null; ticket_files?: string[] | null } | null | undefined): string[] {
  if (offer?.ticket_files?.length) return offer.ticket_files;
  return offer?.ticket_path ? [offer.ticket_path] : [];
}

/** True when a path is one file in this customer's own tickets folder. */
export function isTicketPath(path: unknown, userId: string): path is string {
  if (typeof path !== 'string') return false;
  const parts = path.split('/');
  return parts.length === 3 && parts[0] === userId && parts[1] === 'tickets' && /^[A-Za-z0-9][A-Za-z0-9_-]*\.(pdf|jpe?g|png|webp)$/i.test(parts[2]);
}

export const isPicture = (address: string) => /\.(jpe?g|png|webp)(\?|$)/i.test(address);

/** True for a booking that needs flight tickets: a flight, or a multi-city trip sent from the request page. */
export const needsTicket = (productType: string, title: string) =>
  productType === 'flight' || /^multi-city flight/i.test(title);
