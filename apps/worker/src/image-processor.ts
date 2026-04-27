import sharp from "sharp";
import { MAX_IMAGE_SIDE, WEBP_QUALITY } from "@cfactory/shared";

export class ImageProcessingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ImageProcessingError";
  }
}

export async function processImage(inputPath: string, outputPath: string): Promise<void> {
  try {
    await sharp(inputPath)
      .rotate()
      .resize({
        width: MAX_IMAGE_SIDE,
        height: MAX_IMAGE_SIDE,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: WEBP_QUALITY })
      .toFile(outputPath);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unknown image processing error";
    throw new ImageProcessingError(`unable to process image: ${detail}`);
  }
}
