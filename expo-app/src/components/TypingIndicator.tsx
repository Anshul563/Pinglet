import React, { useEffect, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  StyleSheet,
  View,
} from "react-native";

interface TypingIndicatorProps {
  backgroundColor: string;
  dotColor: string;
  radius: number;
}

const DOT_COUNT = 3;
const DOT_DURATION_MS = 320;
const STAGGER_MS = 130;

/**
 * The three-dot bubble shown in place of the peer's next message while they are
 * typing. The animation runs only while this component is mounted.
 */
export function TypingIndicator({
  backgroundColor,
  dotColor,
  radius,
}: TypingIndicatorProps) {
  const [reduceMotion, setReduceMotion] = useState(false);
  const [dots] = useState(() =>
    Array.from({ length: DOT_COUNT }, () => new Animated.Value(0))
  );

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (mounted) setReduceMotion(enabled);
    });
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduceMotion
    );
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      dots.forEach((dot) => dot.setValue(0));
      return;
    }

    const animations = dots.map((dot, index) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(index * STAGGER_MS),
          Animated.timing(dot, {
            toValue: 1,
            duration: DOT_DURATION_MS,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(dot, {
            toValue: 0,
            duration: DOT_DURATION_MS,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.delay((DOT_COUNT - 1 - index) * STAGGER_MS),
        ])
      )
    );

    animations.forEach((animation) => animation.start());
    return () => animations.forEach((animation) => animation.stop());
  }, [dots, reduceMotion]);

  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="text"
      accessibilityLabel="Typing"
    >
      <View
        style={[
          styles.bubble,
          {
            backgroundColor,
            borderTopLeftRadius: radius,
            borderTopRightRadius: radius,
            borderBottomLeftRadius: 4,
            borderBottomRightRadius: radius,
          },
        ]}
      >
        {dots.map((dot, index) => (
          <Animated.View
            key={index}
            style={[
              styles.dot,
              {
                backgroundColor: dotColor,
                opacity: dot.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.45, 1],
                }),
                transform: [
                  {
                    translateY: dot.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, -4],
                    }),
                  },
                ],
              },
            ]}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { marginVertical: 4, flexDirection: "row", justifyContent: "flex-start" },
  bubble: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  dot: { width: 7, height: 7, borderRadius: 4 },
});
