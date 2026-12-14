// The two GitLab calls behind POST /feedback: upload a screenshot to the project, and create
// the issue. Node 22's own fetch, FormData and Blob, so no client library. The token goes in
// the PRIVATE-TOKEN header only, never in a URL.

const UPLOAD_TIMEOUT_MS = 15_000;
const ISSUE_TIMEOUT_MS = 10_000;

/**
 * GitLab refused or answered something unusable. Carries the HTTP status only: GitLab's
 * message is never kept, so nothing from the request can reach a log through it.
 */
export class GitlabFout extends Error {
  constructor(status) {
    super(`GitLab answered ${status}`);
    this.name = 'GitlabFout';
    this.status = status;
  }
}

// The call's own timeout, or the caller's overall deadline (`config.signal`) if that comes first.
const signaal = (config, ms) =>
  config.signal
    ? AbortSignal.any([AbortSignal.timeout(ms), config.signal])
    : AbortSignal.timeout(ms);

const projectUrl = ({ basisUrl, projectPad }, pad) =>
  `${basisUrl.replace(/\/+$/, '')}/api/v4/projects/${encodeURIComponent(projectPad)}/${pad}`;

// The file name ends up in the markdown GitLab returns (`![naam](/uploads/...)`), so only
// characters that cannot break it are kept.
const veiligeNaam = (bestandsnaam) =>
  (bestandsnaam ?? '').replace(/[^A-Za-z0-9._-]/g, '_') || 'schermafbeelding';

async function leesJson(response) {
  if (!response.ok) throw new GitlabFout(response.status);
  try {
    return await response.json();
  } catch {
    throw new GitlabFout(response.status);
  }
}

/**
 * Uploads one image to the project (POST /projects/:id/uploads) and returns the markdown
 * GitLab gives for it, to put in the issue.
 *
 * @param {{ token: string, projectPad: string, basisUrl: string, signal?: AbortSignal }} config
 * @param {{ bestandsnaam: string, mediatype: string, bytes: Uint8Array }} afbeelding
 * @returns {Promise<string>}
 */
export async function uploadAfbeelding(config, { bestandsnaam, mediatype, bytes }) {
  const form = new FormData();
  form.append('file', new Blob([bytes], { type: mediatype }), veiligeNaam(bestandsnaam));
  const response = await fetch(projectUrl(config, 'uploads'), {
    method: 'POST',
    headers: { 'PRIVATE-TOKEN': config.token },
    body: form,
    signal: signaal(config, UPLOAD_TIMEOUT_MS),
  });
  const { markdown } = (await leesJson(response)) ?? {};
  if (typeof markdown !== 'string') throw new GitlabFout(response.status);
  return markdown;
}

/**
 * Creates an issue (POST /projects/:id/issues) and returns its number in the project (iid).
 *
 * @param {{ token: string, projectPad: string, basisUrl: string, signal?: AbortSignal }} config
 * @param {{ titel: string, beschrijving: string, labels: string[] }} issue
 * @returns {Promise<number>}
 */
export async function maakIssue(config, { titel, beschrijving, labels }) {
  const response = await fetch(projectUrl(config, 'issues'), {
    method: 'POST',
    headers: { 'PRIVATE-TOKEN': config.token, 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: titel, description: beschrijving, labels: labels.join(',') }),
    signal: signaal(config, ISSUE_TIMEOUT_MS),
  });
  const { iid } = (await leesJson(response)) ?? {};
  if (!Number.isInteger(iid)) throw new GitlabFout(response.status);
  return iid;
}
