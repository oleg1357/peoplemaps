// Client-side photo downscaling. Spot photos are stored and posted as data
// URLs, so a phone photo (4-8 MB) must be shrunk before it reaches the demo
// store's localStorage or a request body: at 1280 px on the long edge and JPEG
// quality 0.8 it lands around 150 KB, which is both readable and cheap.
// (A real deployment would upload the bytes to object storage instead.)

const MAX_INPUT_BYTES = 20 * 1024 * 1024; // refuse anything over 20 MB
const MAX_EDGE_PX = 1280;
const JPEG_QUALITY = 0.8;

export interface CompressOptions {
  maxEdge?: number;
  quality?: number;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("That image could not be read."));
    img.src = src;
  });
}

export async function compressImageFile(
  file: File,
  { maxEdge = MAX_EDGE_PX, quality = JPEG_QUALITY }: CompressOptions = {}
): Promise<string> {
  if (!file.type.startsWith("image/")) {
    throw new Error("Only image files can be added to a spot.");
  }
  if (file.size > MAX_INPUT_BYTES) {
    throw new Error("That image is too large (max 20 MB).");
  }
  if (typeof document === "undefined") {
    throw new Error("Adding a photo needs a browser.");
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(objectUrl);
    const scale = Math.min(1, maxEdge / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * scale));
    const height = Math.max(1, Math.round(image.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("That image could not be read.");
    ctx.drawImage(image, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

// Rough byte size of a base64 data URL, for the "N of M photos" budget.
export function dataUrlBytes(dataUrl: string): number {
  const base64 = dataUrl.split(",")[1] ?? "";
  return Math.round((base64.length * 3) / 4);
}
