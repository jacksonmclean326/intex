// Prepares field photos before they are saved with an offline report.
import type { DraftPhoto } from './field-draft';

export async function prepareFieldPhoto(file: File): Promise<DraftPhoto> {
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode();
    const ratio = Math.min(
      1,
      1280 / Math.max(image.naturalWidth, image.naturalHeight)
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Unable to prepare photo');

    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const compressed = await new Promise<Blob | null>(resolve => {
      canvas.toBlob(resolve, 'image/jpeg', 0.8);
    });
    if (!compressed) throw new Error('Unable to compress photo');
    return {
      id: crypto.randomUUID(),
      name: file.name,
      image: compressed,
      altText: '',
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}
