// Helpers for messages that are made up entirely of emoji. Messengers render
// these larger and without a bubble, so the chat screen needs to recognize
// them before it draws the message text.

// Matches a single emoji. Covers the common BMP emoji, every astral-plane
// character (all pictographs live there), regional indicators, skin-tone
// modifiers, variation selectors, keycaps and zero-width joiners. Property
// escapes (`\p{Emoji}`) are avoided because Hermes support varies by version.
const EMOJI_PATTERN =
  /(?:\u00a9|\u00ae|[\u203c\u2049\u2122\u2139\u2194-\u2199\u21a9\u21aa\u231a\u231b\u2328\u23cf\u23e9-\u23f3\u23f8-\u23fa\u24c2\u25aa\u25ab\u25b6\u25c0\u25fb-\u25fe\u2600-\u2604\u260e\u2611\u2614\u2615\u2618\u261d\u2620\u2622\u2623\u2626\u262a\u262e\u262f\u2638-\u263a\u2640\u2642\u2648-\u2653\u265f\u2660\u2663\u2665\u2666\u2668\u267b\u267e\u267f\u2692-\u2697\u2699\u269b\u269c\u26a0\u26a1\u26a7\u26aa\u26ab\u26b0\u26b1\u26bd\u26be\u26c4\u26c5\u26c8\u26ce\u26cf\u26d1\u26d3\u26d4\u26e9\u26ea\u26f0-\u26f5\u26f7-\u26fa\u26fd\u2702\u2705\u2708-\u270d\u270f\u2712\u2714\u2716\u271d\u2721\u2728\u2733\u2734\u2744\u2747\u274c\u274e\u2753-\u2755\u2757\u2763\u2764\u2795-\u2797\u27a1\u27b0\u27bf\u2934\u2935\u2b05-\u2b07\u2b1b\u2b1c\u2b50\u2b55\u3030\u303d\u3297\u3299]|[\ud800-\udbff][\udc00-\udfff]|[\ufe00-\ufe0f\u200d\u20e3])/g;

/** True when the text holds nothing but emoji and whitespace. */
export function isEmojiOnly(text: string): boolean {
  const trimmed = text.trim();
  if (!trimmed) return false;
  const remainder = trimmed
    .replace(EMOJI_PATTERN, "")
    .replace(/\s/g, "");
  return remainder.length === 0;
}

/**
 * Number of emoji in a text, ignoring joiners, skin tones and variation
 * selectors so a family emoji or a thumbs-up with a skin tone counts as one.
 */
export function emojiCount(text: string): number {
  const stripped = text
    .replace(/[\u200d\ufe0e\ufe0f]|\ud83c[\udffb-\udfff]/g, "")
    .replace(/\s/g, "");
  return Array.from(stripped).length;
}

/** Font size for a bubble-less emoji message: fewer emoji, bigger glyphs. */
export function emojiOnlyFontSize(text: string): number {
  const count = emojiCount(text);
  if (count <= 1) return 44;
  if (count === 2) return 38;
  if (count === 3) return 30;
  return 24;
}
