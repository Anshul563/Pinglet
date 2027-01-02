export type ImageViewerItem = {
  messageId: string;
  uri: string;
  blurHash?: string | null;
  width?: number | null;
  height?: number | null;
  sizeBytes?: number | null;
  mimeType?: string | null;
  caption?: string;
  senderLabel: string;
  createdAt?: number | null;
};

export type ImageViewerGallery = {
  nonce: string;
  items: ImageViewerItem[];
  index: number;
};

let activeGallery: ImageViewerGallery | null = null;
let replyHandler: ((messageId: string) => void) | null = null;

/**
 * Pass a chat's image gallery to the full-screen viewer without stuffing a
 * potentially large list into navigation params. The viewer checks the nonce
 * so a stale gallery can never be shown for a different open request.
 */
export function setImageViewerGallery(gallery: ImageViewerGallery) {
  activeGallery = gallery;
}

export function getImageViewerGallery(): ImageViewerGallery | null {
  return activeGallery;
}

/** The chat screen registers this so the viewer can jump to Reply. */
export function setImageViewerReplyHandler(
  handler: ((messageId: string) => void) | null
): () => void {
  replyHandler = handler;
  return () => {
    if (replyHandler === handler) replyHandler = null;
  };
}

export function requestImageViewerReply(messageId: string) {
  replyHandler?.(messageId);
}
