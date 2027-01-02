import { Directory, File, Paths } from "expo-file-system";
import { Image } from "expo-image";
import { create } from "zustand";
import {
  compressChatImage,
  persistSentChatImage,
  uploadChatImage,
} from "@/lib/chatImages";
import { generateImageBlurhash } from "@/lib/blurhash";
import { sendChatMessage } from "@/lib/chat";

const SHARE_DIRECTORY = "pinglet-shared-images";

export type IncomingSharedFile = {
  path?: string | null;
  fileName?: string | null;
  mimeType?: string | null;
  width?: number | null;
  height?: number | null;
};

export type SharedImage = {
  id: string;
  uri: string;
  fileName: string | null;
  mimeType: string | null;
  width: number;
  height: number;
};

type ShareIntentState = {
  images: SharedImage[];
  preparing: boolean;
  setPreparing: (preparing: boolean) => void;
  setImages: (images: SharedImage[]) => void;
  removeImage: (id: string) => void;
  clearImages: () => void;
};

function deleteFileQuietly(uri: string) {
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Cache cleanup is best-effort.
  }
}

function clearImagesQuietly(images: SharedImage[]) {
  for (const image of images) deleteFileQuietly(image.uri);
}

export const useShareIntentStore = create<ShareIntentState>((set, get) => ({
  images: [],
  preparing: false,
  setPreparing: (preparing) => set({ preparing }),
  setImages: (images) => {
    clearImagesQuietly(get().images);
    set({ images });
  },
  removeImage: (id) => {
    const target = get().images.find((image) => image.id === id);
    if (target) deleteFileQuietly(target.uri);
    set((state) => ({ images: state.images.filter((image) => image.id !== id) }));
  },
  clearImages: () => {
    clearImagesQuietly(get().images);
    set({ images: [] });
  },
}));

/** True while a share from another app is waiting to be sent. */
export function hasPendingSharedImages(): boolean {
  return useShareIntentStore.getState().images.length > 0;
}

/** Where an auth flow should land when it finishes. */
export function postAuthRoute(): "/share" | "/(tabs)" {
  return hasPendingSharedImages() ? "/share" : "/(tabs)";
}

function safeExtension(file: IncomingSharedFile): string {
  const fromName = file.fileName?.split(".").pop()?.toLowerCase() ?? "";
  if (/^[a-z0-9]{2,5}$/.test(fromName)) return fromName;
  const mime = file.mimeType?.toLowerCase() ?? "";
  if (mime.includes("png")) return "png";
  if (mime.includes("webp")) return "webp";
  if (mime.includes("gif")) return "gif";
  if (mime.includes("heic") || mime.includes("heif")) return "heic";
  return "jpg";
}

function normalizeDimension(value: number | null | undefined): number | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return Math.round(value);
}

async function readImageDimensions(uri: string): Promise<{
  width: number;
  height: number;
} | null> {
  try {
    const image = await Image.loadAsync(uri);
    const scale = image.scale || 1;
    const width = Math.round(image.width * scale);
    const height = Math.round(image.height * scale);
    if (width > 0 && height > 0) return { width, height };
  } catch (error) {
    console.warn("Could not read shared image dimensions", error);
  }
  return null;
}

/**
 * Copy files handed over by the OS share sheet into app-owned cache storage
 * and resolve each image's pixel size. The originals live in temporary
 * provider folders that can disappear when the share activity closes.
 */
export async function prepareSharedImages(
  files: IncomingSharedFile[]
): Promise<SharedImage[]> {
  const directory = new Directory(Paths.cache, SHARE_DIRECTORY);
  directory.create({ intermediates: true, idempotent: true });
  const batchId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const prepared: SharedImage[] = [];

  for (const [index, file] of files.entries()) {
    if (!file.path) continue;
    const mimeType = file.mimeType?.toLowerCase() ?? null;
    if (mimeType && !mimeType.startsWith("image/")) continue;

    try {
      const source = new File(file.path);
      if (!source.exists) continue;

      const destination = new File(
        directory,
        `shared-${batchId}-${index}.${safeExtension(file)}`
      );
      source.copy(destination, { overwrite: true });

      const fallback = await readImageDimensions(destination.uri);
      // Prefer the decoded size: it accounts for EXIF rotation, unlike the
      // raw bounds reported by some share providers.
      const width = fallback?.width ?? normalizeDimension(file.width);
      const height = fallback?.height ?? normalizeDimension(file.height);
      if (!width || !height) {
        deleteFileQuietly(destination.uri);
        continue;
      }

      prepared.push({
        id: `${batchId}-${index}`,
        uri: destination.uri,
        fileName: file.fileName ?? null,
        mimeType: mimeType ?? "image/jpeg",
        width,
        height,
      });
    } catch (error) {
      console.warn("Could not copy a shared image", error);
    }
  }

  return prepared;
}

function makeClientMessageId(): string {
  return `cm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Compress, upload and send one shared image through the normal chat flow. */
export async function sendSharedImage(
  conversationId: string,
  image: SharedImage
): Promise<void> {
  const compressed = await compressChatImage(
    image.uri,
    image.width,
    image.height
  );
  const blurHash = await generateImageBlurhash(compressed.uri);

  const attachment = await uploadChatImage(conversationId, {
    ...compressed,
    blurHash,
  });
  if (!attachment) throw new Error("Chat image upload failed");

  // Keep the device-local copy just like a photo picked inside the chat.
  try {
    await persistSentChatImage(compressed.uri, attachment.id);
  } catch (error) {
    console.warn("Could not keep a local copy of the shared image", error);
  }

  const saved = await sendChatMessage(conversationId, {
    clientMessageId: makeClientMessageId(),
    attachmentId: attachment.id,
  });
  if (!saved) throw new Error("Could not send the shared photo");
}
