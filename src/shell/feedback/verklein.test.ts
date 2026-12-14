// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { verklein } from './verklein';

function stub(
  breedte: number,
  hoogte: number,
  uitvoer: (type: string, kwaliteit?: number) => string
) {
  vi.stubGlobal(
    'createImageBitmap',
    vi.fn(() => Promise.resolve({ width: breedte, height: hoogte, close: vi.fn() }))
  );
  const tekenen = vi.fn();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
    drawImage: tekenen,
  } as unknown as CanvasRenderingContext2D);
  const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (
    this: HTMLCanvasElement,
    type?: string,
    kwaliteit?: number
  ) {
    return uitvoer(type ?? 'image/png', kwaliteit);
  });
  return { tekenen, toDataURL };
}

const klein = (type: string) => `data:${type};base64,QUJD`;
const groot = (type: string) => `data:${type};base64,${'A'.repeat(2_800_001)}`;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('verklein', () => {
  it('draws a wide PNG at 1600 px and keeps it a PNG', async () => {
    const { tekenen } = stub(3200, 1000, klein);
    const bestand = new File(['x'], 'foto.png', { type: 'image/png' });

    const resultaat = await verklein(bestand);

    expect(tekenen).toHaveBeenCalledWith(expect.anything(), 0, 0, 1600, 500);
    expect(resultaat).toEqual({
      bestandsnaam: 'foto.png',
      mediatype: 'image/png',
      inhoud: 'QUJD',
    });
  });

  it('does not enlarge a small image', async () => {
    const { tekenen } = stub(400, 300, klein);
    await verklein(new File(['x'], 'a.png', { type: 'image/png' }));
    expect(tekenen).toHaveBeenCalledWith(expect.anything(), 0, 0, 400, 300);
  });

  it('turns a WEBP into a JPEG at 0.85', async () => {
    const { toDataURL } = stub(800, 600, klein);

    const resultaat = await verklein(new File(['x'], 'a.webp', { type: 'image/webp' }));

    expect(resultaat.mediatype).toBe('image/jpeg');
    expect(toDataURL).toHaveBeenCalledWith('image/jpeg', 0.85);
  });

  it('retries an oversized PNG as JPEG, then at half size', async () => {
    const { tekenen, toDataURL } = stub(2000, 1000, (type, kwaliteit) => {
      // Too big until the image is drawn at half size.
      const halveGrootte = tekenen.mock.calls.at(-1)?.[3] === 800;
      return type === 'image/jpeg' && halveGrootte && kwaliteit === 0.85
        ? klein(type)
        : groot(type);
    });

    const resultaat = await verklein(new File(['x'], 'a.png', { type: 'image/png' }));

    expect(toDataURL.mock.calls.map(([type]) => type)).toEqual([
      'image/png',
      'image/jpeg',
      'image/jpeg',
    ]);
    expect(tekenen.mock.calls.map((c: unknown[]) => c[3] as number)).toEqual([1600, 1600, 800]);
    expect(resultaat.mediatype).toBe('image/jpeg');
    expect(resultaat.inhoud).toBe('QUJD');
  });

  // A phone photo: 4000x3000 px, about 6 MB. The canvas output gets smaller as the drawing does.
  it('brings a 4000x3000 photo of about 6 MB under 1600 px and the size cap', async () => {
    const { tekenen } = stub(4000, 3000, (type) => {
      const breedte = (tekenen.mock.calls.at(-1)?.[3] as number | undefined) ?? 4000;
      // Base64 size in proportion to the number of pixels drawn: 6 MB at full size.
      const tekens = Math.round(6_000_000 * (breedte / 4000) ** 2);
      return `data:${type};base64,${'A'.repeat(tekens)}`;
    });
    const foto = new File([new Uint8Array(6_000_000)], 'IMG_0001.jpg', { type: 'image/jpeg' });

    const resultaat = await verklein(foto);

    const [, , , breedte, hoogte] = tekenen.mock.calls.at(-1) as number[];
    expect(Math.max(breedte!, hoogte!)).toBeLessThanOrEqual(1600);
    expect(resultaat.mediatype).toBe('image/jpeg');
    expect(resultaat.inhoud.length).toBeLessThanOrEqual(2_800_000);
  });

  it('rejects a file that is not an image', async () => {
    stub(10, 10, klein);
    await expect(verklein(new File(['x'], 'a.txt', { type: 'text/plain' }))).rejects.toThrow(
      'geen-afbeelding'
    );
  });
});
