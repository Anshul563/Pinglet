import { Image } from "expo-image";

/**
 * Generate a compact BlurHash for an image file. The native helper is absent
 * on web, and a hash is only a visual nicety, so failures degrade to null.
 */
export async function generateImageBlurhash(
  uri: string
): Promise<string | null> {
  try {
    const blurhash = await Image.generateBlurhashAsync(uri, [4, 3]);
    return typeof blurhash === "string" && blurhash.length > 0 ? blurhash : null;
  } catch (error) {
    console.warn("Could not generate image blurhash", error);
    return null;
  }
}
