// The feedback form's requests (acc only). The shape of the report mirrors the contract
// (`FeedbackMelding` in api/openapi.yaml).
import { API_BASIS, apiPost } from './client';
import { FeedbackOntvangen } from './schemas';

/** Where the ALTCHA widget fetches its challenge; it does so through `altchaFetch`. */
export const FEEDBACK_UITDAGING_URL = `${API_BASIS}/feedback/uitdaging`;

export type FeedbackSchermafbeelding = {
  bestandsnaam: string;
  mediatype: 'image/png' | 'image/jpeg';
  /** The image as base64, without a `data:` prefix. */
  inhoud: string;
};

export type FeedbackContext = {
  pagina: string;
  scenario: string;
  build: string;
  site: string;
  browser: string;
};

export type FeedbackMelding = {
  /** Left out when empty: the API refuses an empty string. */
  naam?: string;
  /** Left out when empty: the API refuses an empty string. */
  email?: string;
  beschrijving: string;
  schermafbeeldingen?: FeedbackSchermafbeelding[];
  context: FeedbackContext;
  altcha?: string;
};

// The API takes up to 40 seconds (uploads, then the issue); Static Web Apps stops at 45. Giving
// up sooner would show an error for a report that still becomes an issue, and a retry a second.
const FEEDBACK_TIMEOUT_MS = 45_000;

/** Sends the report. Resolves with the number of the issue it became. */
export const stuurFeedback = (melding: FeedbackMelding): Promise<FeedbackOntvangen> =>
  apiPost('/feedback', melding, FeedbackOntvangen, FEEDBACK_TIMEOUT_MS);
