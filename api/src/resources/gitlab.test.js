import { afterEach, describe, expect, it, vi } from 'vitest';

import { GitlabFout, maakIssue, uploadAfbeelding } from './gitlab.js';

const CONFIG = {
  token: 'glpat-test',
  projectPad: 'showcases/pa',
  basisUrl: 'https://git.open-regels.nl',
};

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

const stub = (antwoord) => {
  const fetchMock = vi.fn(async () => antwoord);
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('uploadAfbeelding', () => {
  it('posts the file as multipart to the project uploads, and returns the markdown', async () => {
    const fetchMock = stub(
      Response.json({ markdown: '![a.png](/uploads/1/a.png)' }, { status: 201 })
    );

    const markdown = await uploadAfbeelding(CONFIG, {
      bestandsnaam: 'a.png',
      mediatype: 'image/png',
      bytes: PNG,
    });

    expect(markdown).toBe('![a.png](/uploads/1/a.png)');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://git.open-regels.nl/api/v4/projects/showcases%2Fpa/uploads');
    expect(init).toMatchObject({ method: 'POST', headers: { 'PRIVATE-TOKEN': 'glpat-test' } });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const bestand = init.body.get('file');
    expect(bestand.name).toBe('a.png');
    expect(bestand.type).toBe('image/png');
    expect(Buffer.from(await bestand.arrayBuffer())).toEqual(PNG);
  });

  it('keeps the file name to safe characters, so it cannot break the markdown', async () => {
    const fetchMock = stub(Response.json({ markdown: '![x](/uploads/1/x)' }, { status: 201 }));

    await uploadAfbeelding(CONFIG, {
      bestandsnaam: 'mijn ](scherm)\n[1].png',
      mediatype: 'image/png',
      bytes: PNG,
    });

    expect(fetchMock.mock.calls[0][1].body.get('file').name).toBe('mijn___scherm___1_.png');
  });

  it('drops a trailing slash from the base URL', async () => {
    const fetchMock = stub(Response.json({ markdown: 'm' }, { status: 201 }));

    await uploadAfbeelding(
      { ...CONFIG, basisUrl: 'https://gitlab.example/' },
      { bestandsnaam: 'a.png', mediatype: 'image/png', bytes: PNG }
    );

    expect(fetchMock.mock.calls[0][0]).toBe(
      'https://gitlab.example/api/v4/projects/showcases%2Fpa/uploads'
    );
  });

  it('throws a GitlabFout with the status when GitLab refuses', async () => {
    stub(new Response('{"message":"403 Forbidden"}', { status: 403 }));

    const fout = await uploadAfbeelding(CONFIG, {
      bestandsnaam: 'a.png',
      mediatype: 'image/png',
      bytes: PNG,
    }).catch((error) => error);

    expect(fout).toBeInstanceOf(GitlabFout);
    expect(fout.status).toBe(403);
    expect(fout.message).not.toContain('Forbidden');
  });

  it('throws a GitlabFout when the answer has no markdown', async () => {
    stub(Response.json({}, { status: 201 }));

    await expect(
      uploadAfbeelding(CONFIG, { bestandsnaam: 'a.png', mediatype: 'image/png', bytes: PNG })
    ).rejects.toBeInstanceOf(GitlabFout);
  });
});

describe('maakIssue', () => {
  it('posts the issue as JSON with the labels joined, and returns its iid', async () => {
    const fetchMock = stub(Response.json({ iid: 12, web_url: 'https://x' }, { status: 201 }));

    const iid = await maakIssue(CONFIG, {
      titel: '[Feedback] Iets',
      beschrijving: 'Tekst',
      labels: ['Feedback', 'acc'],
    });

    expect(iid).toBe(12);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('https://git.open-regels.nl/api/v4/projects/showcases%2Fpa/issues');
    expect(init).toMatchObject({
      method: 'POST',
      headers: { 'PRIVATE-TOKEN': 'glpat-test', 'Content-Type': 'application/json' },
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(init.body)).toEqual({
      title: '[Feedback] Iets',
      description: 'Tekst',
      labels: 'Feedback,acc',
    });
  });

  it('throws a GitlabFout with the status when GitLab refuses', async () => {
    stub(new Response('{}', { status: 500 }));

    const fout = await maakIssue(CONFIG, { titel: 't', beschrijving: 'b', labels: [] }).catch(
      (error) => error
    );

    expect(fout).toBeInstanceOf(GitlabFout);
    expect(fout.status).toBe(500);
  });

  it('throws a GitlabFout when the answer has no whole-number iid', async () => {
    stub(Response.json({ iid: 'twaalf' }, { status: 201 }));

    await expect(
      maakIssue(CONFIG, { titel: 't', beschrijving: 'b', labels: [] })
    ).rejects.toBeInstanceOf(GitlabFout);
  });
});

describe('the overall deadline', () => {
  it('aborts a call when the signal in the config aborts, before its own timeout', async () => {
    const fetchMock = vi.fn(
      (url, init) =>
        new Promise((_, reject) => {
          init.signal.addEventListener('abort', () => reject(init.signal.reason));
        })
    );
    vi.stubGlobal('fetch', fetchMock);

    const fout = await maakIssue(
      { ...CONFIG, signal: AbortSignal.timeout(20) },
      { titel: 't', beschrijving: 'b', labels: [] }
    ).catch((error) => error);

    expect(fout.name).toBe('TimeoutError');
  });
});
