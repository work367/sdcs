// Central runtime configuration shared by the Node and Worker targets.
// Deployment-specific identifiers live here (and in environment variables)
// rather than being repeated across adapters.
import { APP_VERSION } from './version.js';

/** Public origin of the deployment, used to identify this client to upstream services. */
export const PUBLIC_SITE_URL: string = (typeof process !== 'undefined' && process.env?.PUBLIC_SITE_URL) || 'https://nextradepro.top';

/** User-Agent sent to public map and geocoding services (Nominatim/Overpass usage policies require a contact URL). */
export const USER_AGENT = `LoadBeat/${APP_VERSION} (public contact research; +${PUBLIC_SITE_URL})`;
