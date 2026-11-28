const MAX_DIMENSION = 1600;
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export class ImagePreparationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImagePreparationError";
  }
}

function isHeicFile(file: File): boolean {
  const lowerName = file.name.toLowerCase();
  const lowerType = file.type.toLowerCase();
  return (
    lowerType === "image/heic" ||
    lowerType === "image/heif" ||
    lowerName.endsWith(".heic") ||
    lowerName.endsWith(".heif")
  );
}

interface DecodedSource {
  source: CanvasImageSource;
  width: number;
  height: number;
  cleanup: () => void;
}

async function decodeImageFile(file: File): Promise<DecodedSource> {
  if (typeof createImageBitmap === "function") {
    try {
      const bitmap = await createImageBitmap(file, {
        imageOrientation: "from-image",
      });
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fall through to HTMLImageElement decoding
    }
  }

  const objectUrl = URL.createObjectURL(file);
  return new Promise<DecodedSource>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        source: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        cleanup: () => URL.revokeObjectURL(objectUrl),
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(
        new ImagePreparationError(
          "This file could not be read as an image. Please choose a JPEG, PNG, or WebP photo.",
        ),
      );
    };
    img.src = objectUrl;
  });
}

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new ImagePreparationError("Failed to compress the selected photo."));
          return;
        }
        resolve(blob);
      },
      "image/jpeg",
      quality,
    );
  });
}

export async function prepareUploadImage(file: File): Promise<File> {
  if (file.size === 0) {
    throw new ImagePreparationError("The selected file is empty.");
  }

  if (isHeicFile(file)) {
    throw new ImagePreparationError(
      "HEIC/HEIF photos are not supported directly. Please switch your camera format to JPEG or pick a JPEG, PNG, or WebP image.",
    );
  }

  if (file.type && !ALLOWED_MIME_TYPES.has(file.type)) {
    throw new ImagePreparationError(
      "Unsupported file format. Please upload a JPEG, PNG, or WebP photo.",
    );
  }

  const decoded = await decodeImageFile(file);
  try {
    if (decoded.width <= 0 || decoded.height <= 0) {
      throw new ImagePreparationError("The selected photo has invalid dimensions.");
    }

    const longestSide = Math.max(decoded.width, decoded.height);
    const scale = longestSide > MAX_DIMENSION ? MAX_DIMENSION / longestSide : 1;
    const targetWidth = Math.max(1, Math.round(decoded.width * scale));
    const targetHeight = Math.max(1, Math.round(decoded.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new ImagePreparationError("Could not initialize image processor in this browser.");
    }

    // Fill transparency with crisp white before JPEG export
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(decoded.source, 0, 0, targetWidth, targetHeight);

    const qualities = [0.85, 0.72, 0.58];
    let compressed: Blob | null = null;

    for (const quality of qualities) {
      const candidate = await canvasToJpegBlob(canvas, quality);
      if (candidate.size <= MAX_UPLOAD_BYTES) {
        compressed = candidate;
        break;
      }
    }

    if (!compressed || compressed.size > MAX_UPLOAD_BYTES) {
      throw new ImagePreparationError(
        "The photo is still larger than 5 MB after compression. Please choose a smaller image.",
      );
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "scan";
    return new File([compressed], `${baseName}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });
  } finally {
    decoded.cleanup();
  }
}
