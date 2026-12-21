// The site font for pictures drawn on a canvas (e-tickets and receipts). The pages' own copy has a
// generated name a canvas cannot rely on, so globals.css declares this one as 'TT Ticket'.
export const CANVAS_FONT = '"TT Ticket", Arial, Helvetica, sans-serif';

/** Wait for the font before drawing: a canvas silently uses the fallback if it is not there yet. */
export async function loadCanvasFont(): Promise<void> {
  try {
    await Promise.all(['400', '700', '800'].map((weight) => document.fonts.load(`${weight} 20px "TT Ticket"`)));
  } catch {
    // font could not be fetched: the picture is drawn in Arial
  }
}
