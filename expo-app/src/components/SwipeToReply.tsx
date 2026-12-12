import React, { useMemo } from "react";
import {
  Animated,
  PanResponder,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import * as Haptics from "expo-haptics";
import { HugeiconsIcon } from "@hugeicons/react-native";
import CornerUpLeftIcon from "@hugeicons/core-free-icons/CornerUpLeftIcon";
import { withAlpha } from "@/lib/chatThemes";

/** Maximum distance the bubble travels while dragging. */
const MAX_SWIPE = 92;
/** Distance that arms the reply action. */
export const REPLY_SWIPE_THRESHOLD = 54;
/** Horizontal movement needed before the swipe takes over from scrolling. */
const START_SLOP = 10;

type SwipeDirection = "left" | "right";

interface SwipeToReplyProps {
  children: React.ReactNode;
  /**
   * Direction the finger drags: "right" for received messages (drag toward the
   * right edge) and "left" for your own messages (drag toward the left edge).
   */
  direction: SwipeDirection;
  onReply: () => void;
  enabled?: boolean;
  accentColor: string;
  iconColor: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Horizontal swipe-to-reply wrapper for a chat bubble. It only claims gestures
 * that are clearly horizontal, so vertical list scrolling and long-press
 * actions keep working. A light haptic fires when the swipe starts, a stronger
 * one confirms the reply, and the reply is committed on release.
 */
export function SwipeToReply({
  children,
  direction,
  onReply,
  enabled = true,
  accentColor,
  iconColor,
  style,
}: SwipeToReplyProps) {
  const translateX = useMemo(() => new Animated.Value(0), []);
  // Absolute drag distance, independent of direction, used for the icon's
  // opacity/scale so both swipe directions animate identically.
  const distanceValue = useMemo(() => new Animated.Value(0), []);

  const panResponder = useMemo(() => {
    const springBack = () => {
      const config = {
        toValue: 0,
        useNativeDriver: true,
        bounciness: 0,
        speed: 22,
      } as const;
      Animated.parallel([
        Animated.spring(translateX, config),
        Animated.spring(distanceValue, config),
      ]).start();
    };

    const signedDistance = (dx: number) =>
      direction === "right" ? dx : -dx;

    return PanResponder.create({
      onMoveShouldSetPanResponderCapture: (_, gesture) => {
        if (!enabled) return false;
        if (Math.abs(gesture.dx) < START_SLOP) return false;
        if (Math.abs(gesture.dx) <= Math.abs(gesture.dy) * 1.2) return false;
        return signedDistance(gesture.dx) > 0;
      },
      onPanResponderGrant: () => {
        // The gesture was only claimed once it was clearly horizontal, so a
        // light tap here confirms the swipe without firing on a scrolling tap.
        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
          () => {}
        );
      },
      onPanResponderMove: (_, gesture) => {
        if (!enabled) return;
        const nextDistance = Math.max(
          0,
          Math.min(MAX_SWIPE, signedDistance(gesture.dx))
        );
        translateX.setValue(
          direction === "right" ? nextDistance : -nextDistance
        );
        distanceValue.setValue(nextDistance);
      },
      onPanResponderRelease: (_, gesture) => {
        const releaseDistance = signedDistance(gesture.dx);
        const shouldReply =
          enabled && releaseDistance >= REPLY_SWIPE_THRESHOLD;
        springBack();
        if (shouldReply) {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(
            () => {}
          );
          onReply();
        }
      },
      onPanResponderTerminate: () => {
        springBack();
      },
      // Once a horizontal drag is claimed, finish it instead of handing it back
      // to the list mid-gesture.
      onPanResponderTerminationRequest: () => false,
    });
  }, [direction, enabled, onReply, translateX, distanceValue]);

  const iconOpacity = distanceValue.interpolate({
    inputRange: [0, REPLY_SWIPE_THRESHOLD * 0.6, REPLY_SWIPE_THRESHOLD],
    outputRange: [0, 0.55, 1],
    extrapolate: "clamp",
  });
  const iconScale = distanceValue.interpolate({
    inputRange: [0, REPLY_SWIPE_THRESHOLD],
    outputRange: [0.75, 1],
    extrapolate: "clamp",
  });

  return (
    <View style={[styles.wrapper, style]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.rail,
          direction === "right" ? styles.railLeft : styles.railRight,
          { opacity: iconOpacity },
        ]}
      >
        <Animated.View
          style={[
            styles.iconChip,
            {
              backgroundColor: withAlpha(accentColor, 0.16),
              transform: [{ scale: iconScale }],
            },
          ]}
        >
          <HugeiconsIcon
            icon={CornerUpLeftIcon}
            size={18}
            color={iconColor}
            strokeWidth={2}
          />
        </Animated.View>
      </Animated.View>
      <Animated.View
        style={{ transform: [{ translateX }] }}
        {...panResponder.panHandlers}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {},
  rail: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    justifyContent: "center",
  },
  railLeft: { alignItems: "flex-start", paddingLeft: 6 },
  railRight: { alignItems: "flex-end", paddingRight: 6 },
  iconChip: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: "center",
    justifyContent: "center",
  },
});
