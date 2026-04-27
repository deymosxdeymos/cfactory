import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import sharp from "sharp";
import { processImage } from "../src/image-processor";

let tempDir = "";

beforeEach(async () => {
  tempDir = await mkdtemp(join(tmpdir(), "cfactory-worker-"));
});

afterEach(async () => {
  await rm(tempDir, { recursive: true, force: true });
});

describe("processImage", () => {
  test("converts image to WebP and caps the longest side at 1280px", async () => {
    const input = join(tempDir, "large.png");
    const output = join(tempDir, "large.webp");
    await sharp({
      create: {
        width: 2000,
        height: 1000,
        channels: 3,
        background: "#3b82f6",
      },
    })
      .png()
      .toFile(input);

    await processImage(input, output);

    const metadata = await sharp(output).metadata();
    expect(metadata.format).toBe("webp");
    expect(metadata.width).toBe(1280);
    expect(metadata.height).toBe(640);
  });

  test("does not upscale small images", async () => {
    const input = join(tempDir, "small.jpg");
    const output = join(tempDir, "small.webp");
    await sharp({
      create: {
        width: 320,
        height: 180,
        channels: 3,
        background: "#16a34a",
      },
    })
      .jpeg()
      .toFile(input);

    await processImage(input, output);

    const metadata = await sharp(output).metadata();
    expect(metadata.format).toBe("webp");
    expect(metadata.width).toBe(320);
    expect(metadata.height).toBe(180);
  });

  test("corrupt image fails with a controlled error", async () => {
    const input = join(tempDir, "corrupt.png");
    const output = join(tempDir, "corrupt.webp");
    await writeFile(input, "not an image");

    expect(processImage(input, output)).rejects.toThrow("unable to process image");
  });
});
