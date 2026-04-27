import { ALLOWED_IMAGE_TYPES } from "./constants";
import type { SupportedImageMimeType } from "./types";

const allowedImageTypeSet = new Set<string>(ALLOWED_IMAGE_TYPES);

export function isSupportedImageMimeType(value: string): value is SupportedImageMimeType {
  return allowedImageTypeSet.has(value);
}
