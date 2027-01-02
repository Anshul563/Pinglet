import { memo, useState } from "react";
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Image, type ImageStyle } from "expo-image";
import { useTheme } from "@/context/ThemeContext";
import { toAbsoluteAvatarUrl } from "@/lib/avatars";

type AvatarProps = {
  uri?: string | null;
  initials?: string | null;
  size: number;
  backgroundColor?: string;
  textColor?: string;
  recyclingKey?: string;
  /** Cross-fade duration in ms when the image finishes loading. */
  transition?: number;
  style?: StyleProp<ViewStyle>;
  imageStyle?: StyleProp<ImageStyle>;
  textStyle?: StyleProp<TextStyle>;
};

export const Avatar = memo(function Avatar({
  uri,
  initials,
  size,
  backgroundColor,
  textColor,
  recyclingKey,
  transition = 120,
  style,
  imageStyle,
  textStyle,
}: AvatarProps) {
  const { theme } = useTheme();
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const avatarUri = toAbsoluteAvatarUrl(uri);
  const showImage = Boolean(avatarUri) && avatarUri !== failedUri;

  return (
    <View
      accessible={false}
      style={[
        styles.container,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: backgroundColor ?? theme.accentSoft,
        },
        style,
      ]}
    >
      {showImage && avatarUri ? (
        <Image
          source={{ uri: avatarUri }}
          style={[styles.image, imageStyle]}
          contentFit="cover"
          recyclingKey={recyclingKey ?? avatarUri}
          cachePolicy="memory-disk"
          transition={transition}
          onError={() => setFailedUri(avatarUri)}
        />
      ) : (
        <Text
          accessible={false}
          style={[
            styles.initials,
            {
              color: textColor ?? theme.accent,
              fontSize: size * 0.35,
            },
            textStyle,
          ]}
          maxFontSizeMultiplier={1.2}
          numberOfLines={1}
        >
          {initials?.trim() || "?"}
        </Text>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  initials: {
    fontFamily: "OutfitBold",
    textAlign: "center",
  },
});
