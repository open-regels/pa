// Makes a screenshot small enough to send: at most 1600 px on the longest side and, as base64,
// at most the contract's 2 800 000 characters. A PNG stays a PNG while it fits; anything else
// becomes a JPEG at 0.85.
import type { FeedbackSchermafbeelding } from '../../api/feedback';

const MAX_LANGSTE_ZIJDE = 1600;
const MAX_INHOUD = 2_800_000;
const JPEG_KWALITEIT = 0.85;

type Type = FeedbackSchermafbeelding['mediatype'];

function codeer(bitmap: ImageBitmap, langste: number, type: Type): string {
  const schaal = Math.min(1, langste / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * schaal));
  canvas.height = Math.max(1, Math.round(bitmap.height * schaal));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('geen-afbeelding');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return type === 'image/png'
    ? canvas.toDataURL('image/png')
    : canvas.toDataURL('image/jpeg', JPEG_KWALITEIT);
}

const inhoudVan = (url: string) => url.slice(url.indexOf(',') + 1);

export async function verklein(bestand: File): Promise<FeedbackSchermafbeelding> {
  if (!bestand.type.startsWith('image/')) throw new Error('geen-afbeelding');

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(bestand);
  } catch {
    throw new Error('geen-afbeelding');
  }

  try {
    let langste = Math.min(MAX_LANGSTE_ZIJDE, Math.max(bitmap.width, bitmap.height));
    let type: Type = bestand.type === 'image/png' ? 'image/png' : 'image/jpeg';
    let url = codeer(bitmap, langste, type);

    if (inhoudVan(url).length > MAX_INHOUD && type === 'image/png') {
      type = 'image/jpeg';
      url = codeer(bitmap, langste, type);
    }
    while (inhoudVan(url).length > MAX_INHOUD && langste > 1) {
      langste = Math.floor(langste / 2);
      url = codeer(bitmap, langste, type);
    }

    return { bestandsnaam: bestand.name, mediatype: type, inhoud: inhoudVan(url) };
  } finally {
    bitmap.close();
  }
}
