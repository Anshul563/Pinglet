import { useState } from "react";
import {
  FlatList,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from "react-native";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/context/ThemeContext";

/**
 * A lightweight, dependency-free emoji keyboard shown in place of the system
 * keyboard. Tapping the composer's smile button opens this panel; tapping the
 * text field brings the real keyboard back.
 */
const COLUMNS = 8;
const PANEL_HEIGHT = 208;

type EmojiColors = {
  background: string;
  surface: string;
  border: string;
  text: string;
  muted: string;
  accent: string;
};

const CATEGORIES: { key: string; icon: string; emojis: string[] }[] = [
  {
    key: "smileys",
    icon: "😀",
    emojis: [
      "😀", "😃", "😄", "😁", "😆", "😅", "🤣", "😂",
      "🙂", "🙃", "🫠", "😉", "😊", "😇", "🥰", "😍",
      "🤩", "😘", "😗", "😚", "😙", "🥲", "😋", "😛",
      "😜", "🤪", "😝", "🤑", "🤗", "🤭", "🫢", "🫣",
      "🤫", "🤔", "🫡", "🤐", "🤨", "😐", "😑", "😶",
      "🫥", "😏", "😒", "🙄", "😬", "😮‍💨", "🤥", "😌",
      "😔", "😪", "🤤", "😴", "😷", "🤒", "🤕", "🤢",
      "🤮", "🤧", "🥵", "🥶", "🥴", "🤠", "🥳", "🥸",
      "😎", "🤓", "🧐", "😕", "🫤", "😟", "🙁", "☹️",
      "😮", "😯", "😲", "😳", "🥺", "🥹", "😦", "😧",
      "😨", "😰", "😥", "😢", "😭", "😱", "😖", "😣",
      "😞", "😓", "😩", "😫", "🥱", "😤", "😡", "😠",
      "🤬", "😈", "👿", "💀", "☠️", "💩", "🤡", "👻",
      "👽", "👾", "🤖", "😺", "😸", "😹", "😻", "😼",
      "😽", "🙀", "😿", "😾",
    ],
  },
  {
    key: "people",
    icon: "🙌",
    emojis: [
      "👋", "🤚", "🖐️", "✋", "🖖", "🫱", "🫲", "🫳",
      "🫴", "👌", "🤌", "🤏", "✌️", "🤞", "🫰", "🤟",
      "🤘", "🤙", "👈", "👉", "👆", "🖕", "👇", "☝️",
      "🫵", "👍", "👎", "✊", "👊", "🤛", "🤜", "👏",
      "🙌", "🫶", "👐", "🤲", "🤝", "🙏", "✍️", "💅",
      "🤳", "💪", "🦾", "🦵", "🦶", "👂", "🦻", "👃",
      "🧠", "🫀", "🫁", "🦷", "🦴", "👀", "👁️", "👅",
      "👄", "🫦", "👶", "🧒", "👦", "👧", "🧑", "👨",
      "👩", "🧓", "👴", "👵", "🙍", "🙎", "🙅", "🙆",
      "💁", "🙋", "🧏", "🙇", "🤦", "🤷", "👮", "🕵️",
      "💂", "🥷", "👷", "🫅", "🤴", "👸", "👳", "👲",
      "🧕", "🤵", "👰", "🤰", "🫃", "🫄", "🤱", "👼",
    ],
  },
  {
    key: "animals",
    icon: "🐻",
    emojis: [
      "🐶", "🐱", "🐭", "🐹", "🐰", "🦊", "🐻", "🐼",
      "🐨", "🐯", "🦁", "🐮", "🐷", "🐸", "🐵", "🙈",
      "🙉", "🙊", "🐔", "🐧", "🐦", "🐤", "🦆", "🦅",
      "🦉", "🦇", "🐺", "🐗", "🐴", "🦄", "🐝", "🐛",
      "🦋", "🐌", "🐞", "🐜", "🐢", "🐍", "🦎", "🐙",
      "🦑", "🦐", "🦀", "🐡", "🐠", "🐟", "🐬", "🐳",
      "🦈", "🐊", "🐅", "🐆", "🦓", "🦍", "🐘", "🦛",
      "🦏", "🐪", "🐫", "🦒", "🦘", "🐃", "🐂", "🐄",
      "🐎", "🐖", "🐏", "🐑", "🦙", "🐐", "🦌", "🐕",
      "🐩", "🐈", "🐓", "🦃", "🦚", "🦜", "🦢", "🦩",
      "🕊️", "🐇", "🦝", "🦨", "🦡", "🦦", "🦥", "🐁",
      "🐀", "🐿️", "🦔", "🌵", "🎄", "🌲", "🌳", "🌴",
      "🌱", "🌿", "☘️", "🍀", "🎍", "🪴", "🌾", "🌷",
      "🌹", "🥀", "🌺", "🌸", "🌼", "🌻", "🌞", "🌝",
    ],
  },
  {
    key: "food",
    icon: "🍕",
    emojis: [
      "🍏", "🍎", "🍐", "🍊", "🍋", "🍌", "🍉", "🍇",
      "🍓", "🫐", "🍈", "🍒", "🍑", "🥭", "🍍", "🥥",
      "🥝", "🍅", "🥑", "🥦", "🥬", "🥒", "🌶️", "🫑",
      "🌽", "🥕", "🫒", "🧄", "🧅", "🥔", "🍠", "🥐",
      "🥯", "🍞", "🥖", "🥨", "🧀", "🥚", "🍳", "🧈",
      "🥞", "🧇", "🥓", "🥩", "🍗", "🍖", "🦴", "🌭",
      "🍔", "🍟", "🍕", "🥪", "🥙", "🧆", "🌮", "🌯",
      "🫔", "🥗", "🥘", "🫕", "🥫", "🍝", "🍜", "🍲",
      "🍛", "🍣", "🍱", "🥟", "🦪", "🍤", "🍙", "🍚",
      "🍘", "🍥", "🥠", "🥮", "🍢", "🍡", "🍧", "🍨",
      "🍦", "🥧", "🧁", "🍰", "🎂", "🍮", "🍭", "🍬",
      "🍫", "🍿", "🍩", "🍪", "🌰", "🥜", "🍯", "🥛",
      "🍼", "☕", "🍵", "🧃", "🥤", "🧋", "🍶", "🍺",
      "🍻", "🥂", "🍷", "🥃", "🍸", "🍹", "🧉", "🍾",
    ],
  },
  {
    key: "activities",
    icon: "⚽",
    emojis: [
      "⚽", "🏀", "🏈", "⚾", "🥎", "🎾", "🏐", "🏉",
      "🥏", "🎱", "🪀", "🏓", "🏸", "🏒", "🥍", "🏏",
      "🪃", "🥅", "⛳", "🪁", "🏹", "🎣", "🤿", "🥊",
      "🥋", "🎽", "🛹", "🛼", "🛷", "⛸️", "🥌", "🎿",
      "⛷️", "🏂", "🪂", "🏋️", "🤼", "🤸", "⛹️", "🤺",
      "🤾", "🏌️", "🏇", "🧘", "🏄", "🏊", "🤽", "🚣",
      "🧗", "🚴", "🚵", "🎪", "🎭", "🎨", "🎬", "🎤",
      "🎧", "🎼", "🎹", "🥁", "🪘", "🎷", "🎺", "🎸",
      "🪕", "🎻", "🎲", "♟️", "🎯", "🎳", "🎮", "🎰",
      "🧩", "🎉", "🎊", "🎈", "🎁", "🎀", "🎗️", "🎟️",
      "🎫", "🎖️", "🏆", "🏅", "🥇", "🥈", "🥉", "🏵️",
      "🎗️", "🎃", "🎄", "🎆", "🎇", "🧨", "✨", "🎋",
    ],
  },
  {
    key: "travel",
    icon: "✈️",
    emojis: [
      "🚗", "🚕", "🚙", "🚌", "🚎", "🏎️", "🚓", "🚑",
      "🚒", "🚐", "🛻", "🚚", "🚛", "🚜", "🦯", "🦽",
      "🦼", "🛴", "🚲", "🛵", "🏍️", "🛺", "🚨", "🚔",
      "🚍", "🚘", "🚖", "🚡", "🚠", "🚟", "🚃", "🚋",
      "🚞", "🚝", "🚄", "🚅", "🚈", "🚂", "🚆", "🚇",
      "🚊", "🚉", "✈️", "🛫", "🛬", "🛩️", "💺", "🛰️",
      "🚀", "🛸", "🚁", "🛶", "⛵", "🚤", "🛥️", "🛳️",
      "⛴️", "🚢", "⚓", "🪝", "⛽", "🚧", "🚦", "🚥",
      "🚏", "🗺️", "🗿", "🗽", "🗼", "🏰", "🏯", "🏟️",
      "🎡", "🎢", "🎠", "⛲", "⛱️", "🏖️", "🏝️", "🏜️",
      "🌋", "⛰️", "🏔️", "🗻", "🏕️", "⛺", "🏠", "🏡",
      "🏘️", "🏚️", "🏗️", "🏭", "🏢", "🏬", "🏣", "🏤",
      "🏥", "🏦", "🏨", "🏪", "🏫", "🏩", "💒", "🏛️",
      "⛪", "🕌", "🕍", "🛕", "🕋", "⛩️", "🛤️", "🛣️",
    ],
  },
  {
    key: "objects",
    icon: "💡",
    emojis: [
      "⌚", "📱", "📲", "💻", "⌨️", "🖥️", "🖨️", "🖱️",
      "🖲️", "🕹️", "🗜️", "💽", "💾", "💿", "📀", "📼",
      "📷", "📸", "📹", "🎥", "📽️", "🎞️", "📞", "☎️",
      "📟", "📠", "📺", "📻", "🎙️", "🎚️", "🎛️", "🧭",
      "⏱️", "⏲️", "⏰", "🕰️", "⌛", "⏳", "📡", "🔋",
      "🪫", "🔌", "💡", "🔦", "🕯️", "🪔", "🧯", "🛢️",
      "💸", "💵", "💰", "💳", "🪙", "💴", "💶", "💷",
      "💎", "⚖️", "🪜", "🧰", "🪛", "🔧", "🔨", "⚒️",
      "🛠️", "⛏️", "🧲", "🔩", "⚙️", "🧱", "⛓️", "🧪",
      "🧫", "🧬", "🦠", "🔬", "🔭", "💉", "💊", "🩸",
      "🩹", "🩺", "🩻", "🚪", "🛏️", "🛋️", "🪑", "🚽",
      "🪠", "🚿", "🛁", "🪤", "🧴", "🧷", "🧹", "🧺",
      "🧻", "🧼", "🫧", "🪥", "🧽", "🗑️", "🔑", "🗝️",
      "🔐", "🔒", "🔓", "📚", "📖", "📝", "✏️", "🖊️",
    ],
  },
  {
    key: "symbols",
    icon: "❤️",
    emojis: [
      "❤️", "🧡", "💛", "💚", "💙", "💜", "🖤", "🤍",
      "🤎", "💔", "❣️", "💕", "💞", "💓", "💗", "💖",
      "💘", "💝", "💟", "☮️", "✝️", "☪️", "🕉️", "☸️",
      "✡️", "🔯", "🕎", "☯️", "☦️", "🛐", "⛎", "♈",
      "♉", "♊", "♋", "♌", "♍", "♎", "♏", "♐",
      "♑", "♒", "♓", "🆔", "⚛️", "🉑", "☢️", "☣️",
      "📴", "📳", "📵", "🚭", "❗", "❕", "❓", "❔",
      "‼️", "⁉️", "🔅", "🔆", "〽️", "⚠️", "🚸", "🔱",
      "⚜️", "🔰", "♻️", "✅", "💠", "🎴", "🎐", "🎏",
      "🔴", "🟠", "🟡", "🟢", "🔵", "🟣", "🟤", "⚫",
      "⚪", "🟥", "🟧", "🟨", "🟩", "🟦", "🟪", "🟫",
      "⬛", "⬜", "◼️", "◻️", "▪️", "▫️", "🔶", "🔷",
      "🔸", "🔹", "🔺", "🔻", "💯", "🔢", "🔤", "🔠",
      "🔡", "🔣", "🔣", "🔤", "🔠", "🔡", "🔣", "🆗",
    ],
  },
];

export function EmojiPicker({
  onSelect,
  onBackspace,
  colors,
}: {
  onSelect: (emoji: string) => void;
  onBackspace: () => void;
  colors?: EmojiColors;
}) {
  const { theme } = useTheme();
  const { width } = useWindowDimensions();
  const [category, setCategory] = useState(0);

  const background = colors?.background ?? theme.background;
  const surface = colors?.surface ?? theme.surface;
  const border = colors?.border ?? theme.border;
  const muted = colors?.muted ?? theme.muted;
  const accent = colors?.accent ?? theme.accent;

  const itemSize = Math.floor((width - 24) / COLUMNS);
  const active = CATEGORIES[category];

  return (
    <View
      style={[
        styles.panel,
        { backgroundColor: background, borderTopColor: border },
      ]}
    >
      <View style={[styles.tabs, { borderBottomColor: border }]}>
        {CATEGORIES.map((item, index) => {
          const selected = index === category;
          return (
            <TouchableOpacity
              key={item.key}
              onPress={() => {
                Haptics.selectionAsync();
                setCategory(index);
              }}
              activeOpacity={0.7}
              style={[
                styles.tab,
                selected && { backgroundColor: surface },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={`${item.key} emojis`}
            >
              <Text style={styles.tabIcon}>{item.icon}</Text>
            </TouchableOpacity>
          );
        })}
        <View style={styles.tabSpacer} />
        <TouchableOpacity
          onPress={onBackspace}
          activeOpacity={0.7}
          style={styles.backspace}
          accessibilityRole="button"
          accessibilityLabel="Delete last character"
          hitSlop={6}
        >
          <HugeiconsIcon
            icon={Delete02Icon}
            size={19}
            color={muted}
            strokeWidth={2}
          />
        </TouchableOpacity>
      </View>

      <FlatList
        key={active.key}
        data={active.emojis}
        numColumns={COLUMNS}
        keyExtractor={(emoji, index) => `${active.key}-${index}-${emoji}`}
        style={{ height: PANEL_HEIGHT }}
        contentContainerStyle={styles.grid}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <TouchableOpacity
            onPress={() => {
              Haptics.selectionAsync();
              onSelect(item);
            }}
            activeOpacity={0.6}
            style={{
              width: itemSize,
              height: itemSize,
              alignItems: "center",
              justifyContent: "center",
            }}
            accessibilityRole="button"
            accessibilityLabel={`Insert ${item}`}
          >
            <Text style={[styles.emoji, { fontSize: itemSize * 0.56 }]}>
              {item}
            </Text>
          </TouchableOpacity>
        )}
      />
      <View style={[styles.accentLine, { backgroundColor: accent }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 4,
  },
  tabs: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  tab: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  tabIcon: { fontSize: 18 },
  tabSpacer: { flex: 1 },
  backspace: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  grid: {
    paddingHorizontal: 12,
    paddingTop: 4,
    paddingBottom: 12,
  },
  emoji: {
    textAlign: "center",
  },
  accentLine: {
    height: StyleSheet.hairlineWidth,
    opacity: 0.35,
  },
});
