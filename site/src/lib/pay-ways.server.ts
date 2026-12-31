import { PAY_METHODS, payMethodsIn } from './pay-details';
import { IS_LOCAL_MODE } from './site';

/** The ways to pay that the owner has saved details for. Bank transfer only while nothing is saved. */
export async function savedPayWays(): Promise<string[]> {
  if (!IS_LOCAL_MODE) return ['Bank transfer'];
  try {
    const { getLocalDb } = await import('./local-db');
    const row = getLocalDb().prepare("SELECT details FROM payment_settings WHERE details <> ''").get() as { details: string } | undefined;
    return row ? payMethodsIn(row.details, PAY_METHODS) : ['Bank transfer'];
  } catch {
    return ['Bank transfer'];
  }
}
