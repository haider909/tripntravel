/** Saved values such as "payment_review", written for people. */
export const words = (s: string) => s.replace(/_/g, ' ');
export const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
