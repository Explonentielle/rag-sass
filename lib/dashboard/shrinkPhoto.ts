import { MAX_LOGO_BYTES } from '@/lib/chat/widgetAppearance';

const MAX_SIDE = 1200;

/** Réduit une photo dans le navigateur (JPEG, 1200 px au plus) pour qu'elle passe sous la limite d'envoi ; null si elle est illisible. */
export async function shrinkPhoto(file: File): Promise<Blob | null> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) return null;
  const canvas = document.createElement('canvas');
  try {
    for (const [side, quality] of [[MAX_SIDE, 0.82], [MAX_SIDE, 0.6], [800, 0.6]]) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d');
      if (!context) return null;
      // Sans fond, les zones transparentes d'un PNG deviendraient noires en JPEG.
      context.fillStyle = 'white';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
      if (blob && blob.size <= MAX_LOGO_BYTES) return blob;
    }
    return null;
  } finally {
    bitmap.close();
  }
}
