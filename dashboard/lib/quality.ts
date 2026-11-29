import "server-only";
import { engineHelpers } from "./engine";
import { dataVersion, memo, readTable } from "./store";
import { getLedger } from "./ledger";
import { buildQuality, type Quality } from "./quality-core";

/** Search quality for the ledger's period (quality-core.ts), kept until the data or "checked up to" day changes. */
export function getQuality(toParam?: string | null): Quality | null {
  const led = getLedger(toParam);
  if (!led) return null;
  return memo(`quality:${led.to}`, `${dataVersion()}|${led.to}`, () => buildQuality(engineHelpers(), led, readTable("search_terms")));
}
