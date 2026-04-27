export function cleanFilename(name: string): string {
  return (
    name
      .replace(/[/\\"\r\n]/g, "_")
      .replace(/\s+/g, " ")
      .trim() || "image"
  );
}

export function processedAttachmentName(originalFilename: string): string {
  const base = cleanFilename(originalFilename).replace(/\.[^.]+$/, "") || "image";
  return `${base}-processed.webp`;
}
