// The server's time as this browser last heard it. A laptop's own clock can be minutes or hours wrong, and then
// calls would look too old to ring and people in the voice room would look gone.
let ahead = 0;

/** Call with every answer from our server. */
export function noteServerTime(res: Response): void {
  const at = Date.parse(res.headers.get('date') || '');
  if (Number.isFinite(at)) ahead = at - Date.now();
}

export const serverNow = (): number => Date.now() + ahead;
