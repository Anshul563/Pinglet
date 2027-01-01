import { Directory, File, Paths, UploadType } from "expo-file-system";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { Album, Asset, requestPermissionsAsync } from "expo-media-library";
import {
  API_BASE_URL,
  apiRequest,
  getAccessToken,
  refreshAccessToken,
} from "@/lib/api";
import type { ChatAttachment } from "@/lib/chat";

/** Album on the device where received chat pictures are kept. */
export const PINGLET_IMAGE_ALBUM = "Pinglet Images";
const IMAGE_DIRECTORY = "pinglet-images";
const MAX_DIMENSION = 1600;
const JPEG_QUALITY = 0.72;

let imageDirectory: Directory | null = null;
function getImageDirectory(): Directory {
  if (!imageDirectory) {
    imageDirectory = new Directory(Paths.document, IMAGE_DIRECTORY);
    imageDirectory.create({ intermediates: true, idempotent: true });
  }
  return imageDirectory;
}

/**
 * Downscale and re-encode a picked photo before it leaves the device. The
 * result is a JPEG capped at 1600px on its longest side, which keeps chat
 * images small without looking blurry on phones.
 */
export async function compressChatImage(
  uri: string,
  sourceWidth: number,
  sourceHeight: number
): Promise<{
  uri: string;
  width: number;
  height: number;
}> {
  const scale = Math.min(
    1,
    MAX_DIMENSION / Math.max(sourceWidth, sourceHeight)
  );
  const width = Math.max(1, Math.round(sourceWidth * scale));
  const height = Math.max(1, Math.round(sourceHeight * scale));
  const context = ImageManipulator.manipulate(uri).resize({ width, height });
  const rendered = await context.renderAsync();
  const result = await rendered.saveAsync({
    compress: JPEG_QUALITY,
    format: SaveFormat.JPEG,
  });
  return { uri: result.uri, width: result.width, height: result.height };
}

type UploadResponse = {
  success?: boolean;
  data?: {
    id: string;
    mimeType: string;
    sizeBytes: number;
    width: number | null;
    height: number | null;
    blurHash: string | null;
  } | null;
};

async function uploadOnce(
  conversationId: string,
  file: {
    uri: string;
    width: number;
    height: number;
    blurHash?: string | null;
  },
  token: string | null
) {
  const localFile = new File(file.uri);
  return localFile.upload(
    `${API_BASE_URL}/api/chats/${encodeURIComponent(conversationId)}/images`,
    {
      uploadType: UploadType.MULTIPART,
      fieldName: "image",
      mimeType: "image/jpeg",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      parameters: {
        width: String(file.width),
        height: String(file.height),
        ...(file.blurHash ? { blurHash: file.blurHash } : {}),
      },
    }
  );
}

/** Upload a compressed image and return the server attachment summary. */
export async function uploadChatImage(
  conversationId: string,
  file: {
    uri: string;
    width: number;
    height: number;
    blurHash?: string | null;
  }
): Promise<ChatAttachment | null> {
  let result = await uploadOnce(
    conversationId,
    file,
    await getAccessToken()
  );

  if (result.status === 401 && (await refreshAccessToken())) {
    result = await uploadOnce(conversationId, file, await getAccessToken());
  }

  if (result.status < 200 || result.status >= 300) return null;

  try {
    const parsed = JSON.parse(result.body) as UploadResponse;
    if (!parsed.success || !parsed.data) return null;
    return {
      id: parsed.data.id,
      mimeType: parsed.data.mimeType,
      sizeBytes: parsed.data.sizeBytes,
      width: parsed.data.width,
      height: parsed.data.height,
      blurHash: parsed.data.blurHash ?? null,
    };
  } catch {
    return null;
  }
}

/** True when a cached local image path still points at a real file. */
export function chatImageLocalFileExists(uri: string | null | undefined): boolean {
  if (!uri) return false;
  try {
    return new File(uri).exists;
  } catch {
    return false;
  }
}

function chatImageUrl(conversationId: string, imageId: string): string {
  return `${API_BASE_URL}/api/chats/${encodeURIComponent(
    conversationId
  )}/images/${encodeURIComponent(imageId)}`;
}

async function downloadOnce(
  conversationId: string,
  imageId: string,
  destination: File,
  token: string | null
): Promise<File> {
  return File.downloadFileAsync(
    chatImageUrl(conversationId, imageId),
    destination,
    {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      idempotent: true,
    }
  );
}

/**
 * Download an image into the app's documents folder. This copy survives the
 * server dropping the R2 object after the recipient views it.
 */
export async function downloadChatImage(
  conversationId: string,
  imageId: string
): Promise<string> {
  const directory = getImageDirectory();
  const destination = new File(directory, `${imageId}.jpg`);
  if (destination.exists && destination.size > 0) return destination.uri;

  try {
    const downloaded = await downloadOnce(
      conversationId,
      imageId,
      destination,
      await getAccessToken()
    );
    return downloaded.uri;
  } catch (error) {
    // Access tokens are short lived; one refresh covers a stale token on a
    // chat that was opened from a long-running background session.
    if (await refreshAccessToken()) {
      const downloaded = await downloadOnce(
        conversationId,
        imageId,
        destination,
        await getAccessToken()
      );
      return downloaded.uri;
    }
    throw error;
  }
}

/**
 * Keep a sent photo in the app's documents folder. The picker hands us a
 * temporary file and the compressed copy lives in the cache directory, both of
 * which the OS may purge. Persisting it keeps sent photos visible even after
 * the recipient has caused the R2 copy to be deleted.
 */
export async function persistSentChatImage(
  uri: string,
  imageId: string
): Promise<string> {
  const directory = getImageDirectory();
  const destination = new File(directory, `${imageId}.jpg`);
  if (destination.exists && destination.size > 0) return destination.uri;
  await new File(uri).copy(destination, { overwrite: true });
  return destination.uri;
}

/** Copy a downloaded image into the "Pinglet Images" album on the device. */
export async function saveChatImageToGallery(uri: string): Promise<boolean> {
  try {
    const permission = await requestPermissionsAsync(true, ["photo"]);
    if (!permission.granted) return false;

    const asset = await Asset.create(uri);
    const album = await Album.get(PINGLET_IMAGE_ALBUM);
    if (album) {
      await album.add(asset);
    } else {
      await Album.create(PINGLET_IMAGE_ALBUM, [asset], false);
    }
    return true;
  } catch (error) {
    console.warn("Could not save chat image to the gallery", error);
    return false;
  }
}

/** Tell the server the recipient has seen an image so R2 can drop it. */
export async function markChatImageSeen(
  conversationId: string,
  imageId: string
): Promise<boolean> {
  const result = await apiRequest(
    "POST",
    `/api/chats/${encodeURIComponent(conversationId)}/images/${encodeURIComponent(
      imageId
    )}/seen`,
    {},
    { authenticated: true }
  );
  return result.success;
}
