import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  Easing,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { router } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { File } from "expo-file-system";
import { Image } from "expo-image";
import * as ImageManipulator from "expo-image-manipulator";
import { LinearGradient } from "expo-linear-gradient";
import { VideoView, useVideoPlayer } from "expo-video";
import { SafeAreaView } from "react-native-safe-area-context";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Cancel01Icon from "@hugeicons/core-free-icons/Cancel01Icon";
import Camera01Icon from "@hugeicons/core-free-icons/Camera01Icon";
import CameraVideoIcon from "@hugeicons/core-free-icons/CameraVideoIcon";
import ChevronDownIcon from "@hugeicons/core-free-icons/ChevronDownIcon";
import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
import CursorTextIcon from "@hugeicons/core-free-icons/CursorTextIcon";
import Image01Icon from "@hugeicons/core-free-icons/Image01Icon";
import Mic01Icon from "@hugeicons/core-free-icons/Mic01Icon";
import SentIcon from "@hugeicons/core-free-icons/SentIcon";
import Square01Icon from "@hugeicons/core-free-icons/Square01Icon";
import Timer01Icon from "@hugeicons/core-free-icons/Timer01Icon";
import UserMultipleIcon from "@hugeicons/core-free-icons/UserMultipleIcon";
import { Avatar } from "@/components/Avatar";
import { useTheme } from "@/context/ThemeContext";
import { generateImageBlurhash } from "@/lib/blurhash";
import {
  createPing,
  createPingUpload,
  getPingFriends,
  uploadPingMedia,
  uploadPingThumbnail,
  type PingFriend,
  type PingType,
} from "@/lib/pings";

type SelectedMedia = {
  uri: string;
  type: "image" | "video";
  mimeType: string;
  durationMs?: number;
  width?: number;
  height?: number;
};

const TEXT_BACKGROUNDS = [
  "#6D4AFF",
  "#E34B6F",
  "#FF9F43",
  "#21A179",
  "#1D9BF0",
  "#8B5CF6",
];

const DURATIONS = [
  { hours: 1, label: "1h", hint: "1 hour" },
  { hours: 6, label: "6h", hint: "6 hours" },
  { hours: 24, label: "24h", hint: "24 hours" },
] as const;

const TYPE_OPTIONS: { type: PingType; label: string; icon: any }[] = [
  { type: "image", label: "Photo", icon: Image01Icon },
  { type: "video", label: "Video", icon: CameraVideoIcon },
  { type: "text", label: "Text", icon: CursorTextIcon },
  { type: "voice", label: "Voice", icon: Mic01Icon },
];

// Deterministic heights so the voice waveform looks organic without measuring
// real audio samples.
const VOICE_BARS = [
  10, 18, 26, 14, 30, 22, 12, 34, 24, 16, 38, 28, 18, 32, 20, 26, 14, 36, 24,
  30, 16, 22, 34, 12, 28, 20, 32, 18, 26, 14,
];

function friendName(friend: PingFriend): string {
  return `${friend.firstName} ${friend.lastName}`.trim() || friend.username || "Friend";
}

function initials(friend: PingFriend): string {
  return `${friend.firstName.slice(0, 1)}${friend.lastName.slice(0, 1)}`.toUpperCase();
}

function formatSeconds(ms: number): string {
  const total = Math.max(0, Math.round(ms / 1000));
  return `0:${String(total).padStart(2, "0")}`;
}

async function compressImage(
  uri: string,
  width: number | undefined,
  height: number | undefined,
  maxDimension: number,
  quality: number
): Promise<ImageManipulator.ImageResult> {
  const scale =
    width && height
      ? Math.min(1, maxDimension / Math.max(width, height))
      : 1;
  const actions =
    scale < 1 && width && height
      ? [
          {
            resize: {
              width: Math.max(1, Math.round(width * scale)),
              height: Math.max(1, Math.round(height * scale)),
            },
          },
        ]
      : [];
  return ImageManipulator.manipulateAsync(uri, actions, {
    compress: quality,
    format: ImageManipulator.SaveFormat.JPEG,
  });
}

/** A muted, looping preview of the video the user picked. */
function VideoPreview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (videoPlayer) => {
    videoPlayer.muted = true;
    videoPlayer.loop = true;
    videoPlayer.play();
  });
  return (
    <VideoView
      player={player}
      style={StyleSheet.absoluteFill}
      contentFit="cover"
      nativeControls={false}
      pointerEvents="none"
    />
  );
}

/** Big mic tap target with a soft pulse while recording. */
function RecordingOrb({
  recording,
  accent,
  disabled,
  onPress,
}: {
  recording: boolean;
  accent: string;
  disabled: boolean;
  onPress: () => void;
}) {
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!recording) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.out(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 900,
          easing: Easing.in(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, recording]);

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={recording ? "Stop recording" : "Start recording"}
      style={styles.recordingOrb}
      hitSlop={10}
    >
      {recording ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.recordingPulse,
            {
              backgroundColor: accent,
              opacity: pulse.interpolate({
                inputRange: [0, 1],
                outputRange: [0.32, 0],
              }),
              transform: [
                {
                  scale: pulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, 1.55],
                  }),
                },
              ],
            },
          ]}
        />
      ) : null}
      <View style={[styles.recordingButton, { backgroundColor: accent }]}>
        <HugeiconsIcon
          icon={recording ? Square01Icon : Mic01Icon}
          size={28}
          color="#FFFFFF"
          strokeWidth={2}
        />
      </View>
    </Pressable>
  );
}

export default function CreatePingScreen() {
  const { theme } = useTheme();
  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const recorderState = useAudioRecorderState(recorder, 250);
  const [type, setType] = useState<PingType>("image");
  const [media, setMedia] = useState<SelectedMedia | null>(null);
  const [voiceUri, setVoiceUri] = useState<string | null>(null);
  const [voiceDurationMs, setVoiceDurationMs] = useState(0);
  const [body, setBody] = useState("");
  const [background, setBackground] = useState(TEXT_BACKGROUNDS[0]);
  const [friends, setFriends] = useState<PingFriend[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(true);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [audienceType, setAudienceType] = useState<"selected" | "friends">(
    "selected"
  );
  const [audienceOpen, setAudienceOpen] = useState(false);
  const [durationHours, setDurationHours] = useState<1 | 6 | 24>(24);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const stopVoiceRecording = useCallback(async () => {
    try {
      if (recorder.isRecording) await recorder.stop();
      const current = recorder.getStatus();
      const uri = recorder.uri ?? current.url;
      const duration = Math.min(15_000, current.durationMillis || recorderState.durationMillis);
      if (!uri || duration < 1_000) {
        setError("Record at least one second of audio.");
        return;
      }
      setVoiceUri(uri);
      setVoiceDurationMs(duration);
    } catch (recordingError) {
      setError(
        recordingError instanceof Error
          ? recordingError.message
          : "Could not save your voice recording"
      );
    } finally {
      // Leaving the recorder's audio session active would keep the microphone
      // route selected after the user finishes a voice ping.
      void setAudioModeAsync({ allowsRecording: false });
    }
  }, [recorder, recorderState.durationMillis]);

  const cancelVoiceRecording = useCallback(async () => {
    try {
      if (recorder.isRecording) await recorder.stop();
    } finally {
      void setAudioModeAsync({ allowsRecording: false });
    }
    setVoiceUri(null);
    setVoiceDurationMs(0);
  }, [recorder]);

  useEffect(
    () => () => {
      if (recorder.isRecording) void recorder.stop();
      void setAudioModeAsync({ allowsRecording: false });
    },
    [recorder]
  );

  useEffect(() => {
    let active = true;
    getPingFriends()
      .then((result) => {
        if (active) setFriends(result);
      })
      .catch((friendError: unknown) => {
        if (active) {
          setError(
            friendError instanceof Error
              ? friendError.message
              : "Could not load friends"
          );
        }
      })
      .finally(() => {
        if (active) setFriendsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (recorderState.durationMillis < 15_000 || !recorderState.isRecording) return;
    void stopVoiceRecording();
  }, [recorderState.durationMillis, recorderState.isRecording, stopVoiceRecording]);

  const pickMedia = async (source: "camera" | "gallery") => {
    try {
      const permission =
        source === "camera"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          source === "camera" ? "Camera permission needed" : "Photos permission needed",
          source === "camera"
            ? "Allow Pinglet to use your camera to capture a ping."
            : "Allow Pinglet to access your library to choose a ping."
        );
        return;
      }
      const options: ImagePicker.ImagePickerOptions = {
        mediaTypes: ["images", "videos"],
        allowsEditing: false,
        quality: 1,
        videoMaxDuration: 15,
      };
      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync(options)
          : await ImagePicker.launchImageLibraryAsync(options);
      if (result.canceled || !result.assets[0]) return;
      const asset = result.assets[0];
      const isVideo = asset.type === "video";
      if (isVideo && (!asset.duration || asset.duration > 15_000)) {
        Alert.alert("Video too long", "Ping videos must be 15 seconds or shorter.");
        return;
      }
      setType(isVideo ? "video" : "image");
      setVoiceUri(null);
      setVoiceDurationMs(0);
      setMedia({
        uri: asset.uri,
        type: isVideo ? "video" : "image",
        mimeType: isVideo ? "video/mp4" : "image/jpeg",
        durationMs: asset.duration ?? undefined,
        width: asset.width,
        height: asset.height,
      });
      setError(null);
    } catch (pickerError) {
      setError(
        pickerError instanceof Error
          ? pickerError.message
          : "Could not open your photo library"
      );
    }
  };

  const startVoiceRecording = async () => {
    try {
      const permission = await requestRecordingPermissionsAsync();
      if (!permission.granted) {
        Alert.alert(
          "Microphone permission needed",
          "Allow microphone access to record a voice ping."
        );
        return;
      }
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      setError(null);
      setMedia(null);
      setVoiceUri(null);
      setVoiceDurationMs(0);
      setType("voice");
      await recorder.prepareToRecordAsync();
      // The 15 second cap is enforced by the recorder-state effect above. The
      // native `forDuration` limit is deliberately not used: when the native
      // recorder stops itself the JS state never sees an `isRecording -> false`
      // transition with a duration, so the finished clip would be dropped.
      recorder.record();
    } catch (recordingError) {
      setError(
        recordingError instanceof Error
          ? recordingError.message
          : "Could not start voice recording"
      );
    }
  };

  const toggleFriend = (id: string) => {
    setSelectedIds((current) =>
      current.includes(id)
        ? current.filter((selectedId) => selectedId !== id)
        : current.length < 100
          ? [...current, id]
          : current
    );
  };

  const selectType = (nextType: PingType) => {
    if (recorder.isRecording) void cancelVoiceRecording();
    setType(nextType);
    setMedia(null);
    if (nextType !== "voice") {
      setVoiceUri(null);
      setVoiceDurationMs(0);
    }
  };

  const sharePing = async () => {
    if (uploading) return;
    setError(null);
    if (type === "text" && !body.trim()) {
      setError("Write a message for your text ping.");
      return;
    }
    if (audienceType === "selected" && selectedIds.length === 0) {
      setError("Choose at least one friend to share this ping with.");
      return;
    }
    if (audienceType === "friends" && !friendsLoading && friends.length === 0) {
      setError("Add an accepted friend before sharing with everyone.");
      return;
    }
    if ((type === "image" || type === "video") && !media) {
      setError("Choose a photo or video first.");
      return;
    }
    if (type === "voice" && !voiceUri) {
      setError("Record a voice ping first.");
      return;
    }

    setUploading(true);
    setProgress(0);
    try {
      let attachmentId: string | undefined;
      if (type !== "text") {
        let uri: string;
        let mimeType: string;
        let sizeBytes: number;
        let width: number | undefined;
        let height: number | undefined;
        let durationMs: number | undefined;
        let blurHash: string | null = null;

        if (type === "image" && media) {
          const compressed = await compressImage(
            media.uri,
            media.width,
            media.height,
            1600,
            0.78
          );
          uri = compressed.uri;
          mimeType = "image/jpeg";
          width = compressed.width;
          height = compressed.height;
          sizeBytes = new File(uri).size;
          blurHash = await generateImageBlurhash(uri);
        } else if (type === "video" && media) {
          if (!media.durationMs || media.durationMs > 15_000) {
            throw new Error("Video pings must be 15 seconds or shorter.");
          }
          let compressor: typeof import("react-native-compressor");
          try {
            compressor = await import("react-native-compressor");
          } catch (loadError) {
            console.warn("Could not load the native video compressor", loadError);
            throw new Error(
              "Video compression needs a Pinglet development build; it is unavailable in Expo Go."
            );
          }
          uri = await compressor.Video.compress(
            media.uri,
            { compressionMethod: "auto", maxSize: 1280, bitrate: 2_500_000, preserveMetadata: false },
            (value) => setProgress(Math.round(value * 20))
          );
          const videoInfo = await compressor.getVideoMetaData(uri);
          if (videoInfo.duration > 15) {
            throw new Error("Video pings must be 15 seconds or shorter.");
          }
          mimeType = "video/mp4";
          width = videoInfo.width;
          height = videoInfo.height;
          durationMs = Math.round(videoInfo.duration * 1000);
          sizeBytes = videoInfo.size;
        } else if (type === "voice" && voiceUri) {
          uri = voiceUri;
          mimeType = "audio/mp4";
          durationMs = voiceDurationMs;
          sizeBytes = new File(uri).size;
        } else {
          throw new Error("The selected media is unavailable.");
        }

        const ticket = await createPingUpload({
          type: type as "image" | "video" | "voice",
          mimeType,
          sizeBytes,
          durationMs,
          width,
          height,
          ...(blurHash ? { blurHash } : {}),
        });
        attachmentId = ticket.uploadId;
        await uploadPingMedia(
          ticket,
          { uri, mimeType, width, height },
          (value) => setProgress(20 + Math.round(value * 65))
        );

        if (
          (type === "image" || type === "video") &&
          ticket.thumbnailUploadUrl
        ) {
          // Thumbnails are a nicety: the viewer can fall back to the full media
          // when one is missing, so a thumbnail failure must not discard an
          // upload that already succeeded.
          try {
            let thumbnailSource = uri;
            let thumbnailWidth = width;
            let thumbnailHeight = height;
            if (type === "video") {
              const compressor = await import("react-native-compressor");
              const thumbnail = await compressor.createVideoThumbnail(uri, {
                quality: 0.65,
              });
              thumbnailSource = thumbnail.path;
              thumbnailWidth = thumbnail.width;
              thumbnailHeight = thumbnail.height;
            }
            const thumbnail = await compressImage(
              thumbnailSource,
              thumbnailWidth,
              thumbnailHeight,
              480,
              0.65
            );
            const thumbnailBlurHash =
              type === "video"
                ? await generateImageBlurhash(thumbnail.uri)
                : blurHash;
            await uploadPingThumbnail(
              ticket,
              {
                uri: thumbnail.uri,
                mimeType: "image/jpeg",
                blurHash: thumbnailBlurHash,
              },
              (value) => setProgress(85 + Math.round(value * 10))
            );
          } catch (thumbnailError) {
            console.warn("Could not upload the ping thumbnail", thumbnailError);
          }
        }
      }

      await createPing({
        type,
        body: type === "text" ? body.trim() : undefined,
        bg: type === "text" ? background : undefined,
        attachmentId,
        audienceType,
        selectedUserIds: audienceType === "selected" ? selectedIds : [],
        durationHours,
      });
      setProgress(100);
      router.back();
    } catch (shareError) {
      setError(
        shareError instanceof Error ? shareError.message : "Could not share ping"
      );
    } finally {
      setUploading(false);
    }
  };

  const chooseMedia = () => {
    Alert.alert("Add ping media", "Choose where to get your photo or video.", [
      { text: "Camera", onPress: () => void pickMedia("camera") },
      { text: "Photo library", onPress: () => void pickMedia("gallery") },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  const selectedFriends = friends.filter((friend) => selectedIds.includes(friend.id));
  const audienceFriends =
    audienceType === "friends" ? friends.slice(0, 3) : selectedFriends.slice(0, 3);
  const audienceSummary = friendsLoading
    ? "Loading friends…"
    : audienceType === "friends"
      ? friends.length > 0
        ? `All ${friends.length} ${friends.length === 1 ? "friend" : "friends"}`
        : "All friends"
      : selectedIds.length > 0
        ? `${selectedIds.length} ${selectedIds.length === 1 ? "friend" : "friends"} selected`
        : "Choose friends";

  const durationLabel =
    DURATIONS.find((option) => option.hours === durationHours)?.hint ?? "24 hours";
  const recordingProgress = Math.min(
    1,
    (recorder.isRecording ? recorderState.durationMillis : voiceDurationMs) / 15_000
  );

  const renderStage = () => {
    if (type === "text") {
      return (
        <View style={[styles.stage, styles.textStage, { backgroundColor: background }]}>
          <LinearGradient
            colors={["rgba(0,0,0,0.06)", "rgba(0,0,0,0.3)"]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <TextInput
            value={body}
            onChangeText={setBody}
            maxLength={280}
            multiline
            autoFocus
            placeholder="Say something…"
            placeholderTextColor="rgba(255,255,255,0.55)"
            style={styles.stageTextInput}
            textAlignVertical="center"
            selectionColor="#FFFFFF"
          />
          <Text style={styles.stageCounter}>{body.length}/280</Text>
        </View>
      );
    }

    if (type === "voice") {
      return (
        <LinearGradient
          colors={["#231A33", "#0D0A12"]}
          style={styles.stage}
        >
          <View style={styles.voiceStage}>
            <Text style={styles.stageEyebrow}>
              {recorder.isRecording
                ? "Recording"
                : voiceUri
                  ? "Voice ping ready"
                  : "Voice ping"}
            </Text>
            <Text style={styles.voiceTime}>
              {formatSeconds(
                recorder.isRecording ? recorderState.durationMillis : voiceDurationMs
              )}
            </Text>
            <View style={styles.waveRow} pointerEvents="none">
              {VOICE_BARS.map((height, index) => {
                const active = index / VOICE_BARS.length <= recordingProgress;
                return (
                  <View
                    key={index}
                    style={[
                      styles.waveBar,
                      {
                        height,
                        backgroundColor: active
                          ? theme.accentLight
                          : "rgba(255,255,255,0.18)",
                      },
                    ]}
                  />
                );
              })}
            </View>
            <RecordingOrb
              recording={recorder.isRecording}
              accent={theme.accent}
              disabled={uploading}
              onPress={() =>
                recorder.isRecording
                  ? void stopVoiceRecording()
                  : void startVoiceRecording()
              }
            />
            <Text style={styles.voiceHint}>
              {recorder.isRecording
                ? "Tap to stop · auto-stops at 15s"
                : voiceUri
                  ? "Tap the mic to record again"
                  : "Up to 15 seconds"}
            </Text>
          </View>
        </LinearGradient>
      );
    }

    if (media) {
      return (
        <Pressable onPress={chooseMedia} style={styles.stage}>
          {media.type === "image" ? (
            <Image
              source={{ uri: media.uri }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
              transition={180}
            />
          ) : (
            <VideoPreview uri={media.uri} />
          )}
          <LinearGradient
            colors={["rgba(0,0,0,0.35)", "transparent", "rgba(0,0,0,0.72)"]}
            locations={[0, 0.45, 1]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <View style={styles.mediaBottomBar}>
            <View style={styles.mediaMetaPill}>
              <HugeiconsIcon
                icon={media.type === "video" ? CameraVideoIcon : Image01Icon}
                size={14}
                color="#FFFFFF"
                strokeWidth={2}
              />
              <Text style={styles.mediaMetaText}>
                {media.type === "video"
                  ? formatSeconds(media.durationMs ?? 0)
                  : "Photo"}
              </Text>
            </View>
            <View style={[styles.changePill, { backgroundColor: theme.accent }]}>
              <Text style={styles.changePillText}>Change</Text>
            </View>
          </View>
          {media.type === "video" ? (
            <View style={styles.videoBadge} pointerEvents="none">
              <HugeiconsIcon
                icon={CameraVideoIcon}
                size={15}
                color="#FFFFFF"
                strokeWidth={2}
              />
              <Text style={styles.videoBadgeText}>Muted preview</Text>
            </View>
          ) : null}
        </Pressable>
      );
    }

    return (
      <LinearGradient colors={["#221A33", "#0C0910"]} style={styles.stage}>
        <View style={styles.emptyStage}>
          <View style={styles.emptyIconTile}>
            <HugeiconsIcon
              icon={Camera01Icon}
              size={34}
              color={theme.accentLight}
              strokeWidth={1.8}
            />
          </View>
          <Text style={styles.emptyTitle}>Add a moment</Text>
          <Text style={styles.emptySubtitle}>
            Share a photo or a video up to 15 seconds long.
          </Text>
          <View style={styles.pickRow}>
            <Pressable
              onPress={() => void pickMedia("camera")}
              style={[styles.pickButton, { backgroundColor: theme.accent }]}
            >
              <HugeiconsIcon
                icon={Camera01Icon}
                size={17}
                color="#FFFFFF"
                strokeWidth={2}
              />
              <Text style={styles.pickButtonText}>Camera</Text>
            </Pressable>
            <Pressable
              onPress={() => void pickMedia("gallery")}
              style={styles.pickButtonSecondary}
            >
              <HugeiconsIcon
                icon={Image01Icon}
                size={17}
                color="#FFFFFF"
                strokeWidth={2}
              />
              <Text style={styles.pickButtonText}>Library</Text>
            </Pressable>
          </View>
        </View>
      </LinearGradient>
    );
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          disabled={uploading}
          accessibilityRole="button"
          accessibilityLabel="Close"
          style={[
            styles.headerIcon,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <HugeiconsIcon
            icon={Cancel01Icon}
            size={19}
            color={theme.text}
            strokeWidth={2}
          />
        </Pressable>
        <Text style={[styles.headerTitle, { color: theme.text }]}>New ping</Text>
        <View style={styles.headerIcon} />
      </View>

      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View
            style={[
              styles.typeSwitcher,
              { backgroundColor: theme.panel, borderColor: theme.border },
            ]}
          >
            {TYPE_OPTIONS.map((option) => {
              const active = type === option.type;
              return (
                <Pressable
                  key={option.type}
                  onPress={() => selectType(option.type)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={[
                    styles.typeSegment,
                    active && { backgroundColor: theme.accentSoft },
                  ]}
                >
                  <HugeiconsIcon
                    icon={option.icon}
                    size={17}
                    color={active ? theme.accent : theme.muted}
                    strokeWidth={2}
                  />
                  <Text
                    style={[
                      styles.typeLabel,
                      { color: active ? theme.accent : theme.muted },
                    ]}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {renderStage()}

          {type === "text" ? (
            <View style={styles.swatchRow}>
              {TEXT_BACKGROUNDS.map((color, index) => {
                const active = background === color;
                return (
                  <Pressable
                    key={color}
                    accessibilityRole="button"
                    accessibilityLabel={`Background ${index + 1}`}
                    accessibilityState={{ selected: active }}
                    onPress={() => setBackground(color)}
                    style={[
                      styles.swatchRing,
                      { borderColor: active ? theme.text : "transparent" },
                    ]}
                  >
                    <View style={[styles.swatch, { backgroundColor: color }]} />
                  </Pressable>
                );
              })}
            </View>
          ) : null}

          <View style={styles.optionStack}>
            <Pressable
              onPress={() => setAudienceOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Choose who can see this ping"
              style={[
                styles.optionCard,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <View
                style={[styles.optionIcon, { backgroundColor: theme.accentSoft }]}
              >
                <HugeiconsIcon
                  icon={UserMultipleIcon}
                  size={20}
                  color={theme.accent}
                  strokeWidth={2}
                />
              </View>
              <View style={styles.flex}>
                <Text style={[styles.optionTitle, { color: theme.text }]}>
                  Send to
                </Text>
                <Text style={[styles.optionSubtitle, { color: theme.muted }]}>
                  {audienceSummary}
                </Text>
              </View>
              {audienceFriends.length > 0 ? (
                <View style={styles.avatarStack}>
                  {audienceFriends.map((friend, index) => (
                    <View
                      key={friend.id}
                      style={[
                        styles.avatarStackItem,
                        {
                          marginLeft: index === 0 ? 0 : -9,
                          borderColor: theme.card,
                        },
                      ]}
                    >
                      <Avatar
                        uri={friend.avatarUrl}
                        initials={initials(friend)}
                        size={28}
                      />
                    </View>
                  ))}
                </View>
              ) : null}
              <HugeiconsIcon
                icon={ChevronDownIcon}
                size={17}
                color={theme.muted}
                strokeWidth={2}
              />
            </Pressable>

            <View
              style={[
                styles.optionCard,
                styles.durationCard,
                { backgroundColor: theme.card, borderColor: theme.border },
              ]}
            >
              <View style={styles.optionHeader}>
                <View
                  style={[styles.optionIcon, { backgroundColor: theme.accentSoft }]}
                >
                  <HugeiconsIcon
                    icon={Timer01Icon}
                    size={20}
                    color={theme.accent}
                    strokeWidth={2}
                  />
                </View>
                <View style={styles.flex}>
                  <Text style={[styles.optionTitle, { color: theme.text }]}>
                    Expires after
                  </Text>
                  <Text style={[styles.optionSubtitle, { color: theme.muted }]}>
                    Disappears after {durationLabel}
                  </Text>
                </View>
              </View>
              <View style={styles.durationRow}>
                {DURATIONS.map((option) => {
                  const active = durationHours === option.hours;
                  return (
                    <Pressable
                      key={option.hours}
                      onPress={() => setDurationHours(option.hours)}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      style={[
                        styles.durationChip,
                        {
                          backgroundColor: active
                            ? theme.accentSoft
                            : "transparent",
                          borderColor: active ? theme.accent : theme.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.durationText,
                          { color: active ? theme.accent : theme.text },
                        ]}
                      >
                        {option.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </View>

          {error ? (
            <View style={styles.errorBox}>
              <HugeiconsIcon
                icon={Cancel01Icon}
                size={16}
                color={theme.profile.danger}
                strokeWidth={2}
              />
              <Text
                accessibilityRole="alert"
                style={[styles.errorText, { color: theme.profile.danger }]}
              >
                {error}
              </Text>
            </View>
          ) : null}
        </ScrollView>

        <View
          style={[
            styles.footer,
            { backgroundColor: theme.background, borderTopColor: theme.border },
          ]}
        >
          <Pressable
            disabled={uploading}
            onPress={() => void sharePing()}
            accessibilityRole="button"
            accessibilityLabel="Share ping"
            style={[
              styles.shareButton,
              {
                backgroundColor: uploading ? theme.muted : theme.accent,
              },
            ]}
          >
            {uploading ? (
              <>
                <ActivityIndicator color="#FFFFFF" size="small" />
                <Text style={styles.shareButtonText}>Sharing… {progress}%</Text>
              </>
            ) : (
              <>
                <HugeiconsIcon
                  icon={SentIcon}
                  size={20}
                  color="#FFFFFF"
                  strokeWidth={2}
                />
                <Text style={styles.shareButtonText}>Share ping</Text>
              </>
            )}
          </Pressable>
          {uploading ? (
            <View style={styles.progressTrack}>
              <View
                style={[
                  styles.progressFill,
                  { backgroundColor: theme.accent, width: `${progress}%` },
                ]}
              />
            </View>
          ) : (
            <Text style={[styles.footerHint, { color: theme.muted }]}>
              {audienceType === "friends"
                ? "Visible to all your friends"
                : selectedIds.length > 0
                  ? `Visible to ${selectedIds.length} ${selectedIds.length === 1 ? "friend" : "friends"}`
                  : "Only people you choose can see this"}{" "}
              · disappears in {durationLabel}
            </Text>
          )}
        </View>
      </KeyboardAvoidingView>

      <Modal
        visible={audienceOpen}
        animationType="slide"
        onRequestClose={() => setAudienceOpen(false)}
      >
        <SafeAreaView style={[styles.flex, { backgroundColor: theme.background }]}>
          <View style={styles.modalHeader}>
            <Pressable
              onPress={() => setAudienceOpen(false)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Close audience picker"
            >
              <Text style={[styles.modalAction, { color: theme.text }]}>
                Cancel
              </Text>
            </Pressable>
            <Text style={[styles.modalTitle, { color: theme.text }]}>Send to</Text>
            <Pressable
              onPress={() => setAudienceOpen(false)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel="Done choosing audience"
            >
              <Text style={[styles.modalAction, { color: theme.accent }]}>
                Done
              </Text>
            </Pressable>
          </View>

          <FlatList
            data={friends}
            keyExtractor={(friend) => friend.id}
            contentContainerStyle={styles.modalListContent}
            ListHeaderComponent={
              <View>
                <Pressable
                  onPress={() => setAudienceType("friends")}
                  style={[
                    styles.allFriendsRow,
                    {
                      backgroundColor:
                        audienceType === "friends"
                          ? theme.accentSoft
                          : theme.surface,
                      borderColor:
                        audienceType === "friends"
                          ? theme.accent
                          : theme.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.allFriendsIcon,
                      { backgroundColor: theme.accent },
                    ]}
                  >
                    <HugeiconsIcon
                      icon={UserMultipleIcon}
                      size={20}
                      color="#FFFFFF"
                      strokeWidth={2}
                    />
                  </View>
                  <View style={styles.flex}>
                    <Text style={[styles.optionTitle, { color: theme.text }]}>
                      All friends
                    </Text>
                    <Text
                      style={[styles.optionSubtitle, { color: theme.muted }]}
                    >
                      {friendsLoading
                        ? "Loading friends…"
                        : `${friends.length} ${friends.length === 1 ? "person" : "people"}`}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.checkCircle,
                      {
                        borderColor:
                          audienceType === "friends"
                            ? theme.accent
                            : theme.border,
                        backgroundColor:
                          audienceType === "friends"
                            ? theme.accent
                            : "transparent",
                      },
                    ]}
                  >
                    {audienceType === "friends" ? (
                      <HugeiconsIcon
                        icon={CheckmarkCircle02Icon}
                        size={16}
                        color="#FFFFFF"
                        strokeWidth={2}
                      />
                    ) : null}
                  </View>
                </Pressable>

                <Text
                  style={[styles.modalSectionLabel, { color: theme.muted }]}
                >
                  Or pick specific friends
                </Text>
              </View>
            }
            ListEmptyComponent={
              friendsLoading ? (
                <ActivityIndicator
                  color={theme.accent}
                  style={styles.inlineLoader}
                />
              ) : (
                <Text style={[styles.modalEmpty, { color: theme.muted }]}>
                  Add accepted friends before sharing a ping.
                </Text>
              )
            }
            renderItem={({ item }) => {
              const selected =
                audienceType === "selected" && selectedIds.includes(item.id);
              return (
                <Pressable
                  onPress={() => {
                    if (audienceType === "friends") {
                      setAudienceType("selected");
                      setSelectedIds([item.id]);
                    } else {
                      toggleFriend(item.id);
                    }
                  }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={friendName(item)}
                  style={styles.friendRow}
                >
                  <Avatar
                    uri={item.avatarUrl}
                    initials={initials(item)}
                    size={42}
                  />
                  <View style={styles.flex}>
                    <Text
                      style={[styles.friendName, { color: theme.text }]}
                      numberOfLines={1}
                    >
                      {friendName(item)}
                    </Text>
                    {item.username ? (
                      <Text
                        style={[styles.friendUsername, { color: theme.muted }]}
                        numberOfLines={1}
                      >
                        @{item.username}
                      </Text>
                    ) : null}
                  </View>
                  <View
                    style={[
                      styles.checkCircle,
                      {
                        borderColor: selected ? theme.accent : theme.border,
                        backgroundColor: selected
                          ? theme.accent
                          : "transparent",
                      },
                    ]}
                  >
                    {selected ? (
                      <HugeiconsIcon
                        icon={CheckmarkCircle02Icon}
                        size={16}
                        color="#FFFFFF"
                        strokeWidth={2}
                      />
                    ) : null}
                  </View>
                </Pressable>
              );
            }}
          />

          <View
            style={[
              styles.modalFooter,
              { borderTopColor: theme.border, backgroundColor: theme.background },
            ]}
          >
            <Text style={[styles.modalFooterText, { color: theme.muted }]}>
              {audienceType === "friends"
                ? "Sharing with everyone you are friends with"
                : `${selectedIds.length} of 100 selected`}
            </Text>
            <Pressable
              onPress={() => setAudienceOpen(false)}
              style={[styles.modalDoneButton, { backgroundColor: theme.accent }]}
            >
              <Text style={styles.modalDoneText}>Done</Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  flex: { flex: 1 },
  header: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  headerTitle: { fontSize: 17, fontFamily: "OutfitSemiBold" },
  content: { paddingHorizontal: 18, paddingBottom: 28 },
  typeSwitcher: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    marginBottom: 14,
  },
  typeSegment: {
    flex: 1,
    height: 44,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  typeLabel: { fontSize: 12, fontFamily: "OutfitSemiBold" },
  stage: {
    height: 360,
    borderRadius: 28,
    overflow: "hidden",
    backgroundColor: "#0C0910",
  },
  textStage: { height: 300 },
  stageTextInput: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 54,
    paddingBottom: 40,
    color: "#FFFFFF",
    fontSize: 26,
    lineHeight: 34,
    fontFamily: "OutfitSemiBold",
  },
  stageCounter: {
    position: "absolute",
    right: 18,
    bottom: 16,
    color: "rgba(255,255,255,0.75)",
    fontSize: 11,
    fontFamily: "OutfitMedium",
  },
  stageEyebrow: {
    color: "rgba(255,255,255,0.55)",
    fontSize: 10,
    letterSpacing: 1.8,
    fontFamily: "OutfitMedium",
    textTransform: "uppercase",
  },
  emptyStage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  emptyIconTile: {
    width: 76,
    height: 76,
    borderRadius: 26,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(168,40,245,0.18)",
    borderWidth: 1,
    borderColor: "rgba(199,125,255,0.34)",
  },
  emptyTitle: {
    color: "#FFFFFF",
    fontSize: 20,
    fontFamily: "OutfitSemiBold",
    marginTop: 16,
  },
  emptySubtitle: {
    color: "rgba(255,255,255,0.6)",
    fontSize: 13,
    lineHeight: 19,
    fontFamily: "Outfit",
    textAlign: "center",
    marginTop: 6,
    maxWidth: 260,
  },
  pickRow: { flexDirection: "row", gap: 10, marginTop: 20 },
  pickButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 17,
    paddingVertical: 11,
    borderRadius: 999,
  },
  pickButtonSecondary: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 17,
    paddingVertical: 11,
    borderRadius: 999,
    backgroundColor: "rgba(255,255,255,0.08)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.2)",
  },
  pickButtonText: { color: "#FFFFFF", fontSize: 13, fontFamily: "OutfitSemiBold" },
  mediaBottomBar: {
    position: "absolute",
    left: 14,
    right: 14,
    bottom: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  mediaMetaPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.45)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(255,255,255,0.18)",
  },
  mediaMetaText: { color: "#FFFFFF", fontSize: 11, fontFamily: "OutfitMedium" },
  changePill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999 },
  changePillText: { color: "#FFFFFF", fontSize: 12, fontFamily: "OutfitSemiBold" },
  videoBadge: {
    position: "absolute",
    top: 14,
    left: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: "rgba(0,0,0,0.4)",
  },
  videoBadgeText: {
    color: "rgba(255,255,255,0.82)",
    fontSize: 10,
    fontFamily: "OutfitMedium",
  },
  voiceStage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  voiceTime: {
    color: "#FFFFFF",
    fontSize: 44,
    fontFamily: "OutfitBold",
    letterSpacing: 1,
    marginTop: 8,
  },
  waveRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 3,
    height: 42,
    marginTop: 10,
  },
  waveBar: { width: 3.5, borderRadius: 2 },
  recordingOrb: {
    width: 76,
    height: 76,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 18,
  },
  recordingPulse: {
    position: "absolute",
    width: 64,
    height: 64,
    borderRadius: 32,
  },
  recordingButton: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
  },
  voiceHint: {
    color: "rgba(255,255,255,0.5)",
    fontSize: 11,
    fontFamily: "Outfit",
    marginTop: 12,
    textAlign: "center",
  },
  swatchRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
  },
  swatchRing: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  swatch: { width: 28, height: 28, borderRadius: 14 },
  optionStack: { gap: 12, marginTop: 2 },
  optionCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 22,
    padding: 14,
  },
  durationCard: { flexDirection: "column", alignItems: "stretch" },
  optionHeader: { flexDirection: "row", alignItems: "center", gap: 12 },
  optionIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  optionTitle: { fontSize: 14, fontFamily: "OutfitSemiBold" },
  optionSubtitle: { fontSize: 12, fontFamily: "Outfit", marginTop: 2 },
  avatarStack: { flexDirection: "row", alignItems: "center" },
  avatarStackItem: {
    borderRadius: 999,
    borderWidth: 2,
    overflow: "hidden",
  },
  durationRow: { flexDirection: "row", gap: 8, marginTop: 12 },
  durationChip: {
    flex: 1,
    height: 40,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  durationText: { fontSize: 13, fontFamily: "OutfitSemiBold" },
  errorBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 14,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "rgba(215,53,84,0.1)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(215,53,84,0.32)",
  },
  errorText: { flex: 1, fontSize: 12, lineHeight: 17, fontFamily: "OutfitMedium" },
  footer: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
  },
  shareButton: {
    height: 54,
    borderRadius: 18,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 9,
  },
  shareButtonText: { color: "#FFFFFF", fontSize: 15, fontFamily: "OutfitSemiBold" },
  progressTrack: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
    backgroundColor: "rgba(128,128,128,0.25)",
    marginTop: 9,
  },
  progressFill: { height: 4 },
  footerHint: {
    fontSize: 11,
    fontFamily: "Outfit",
    textAlign: "center",
    marginTop: 8,
  },
  modalHeader: {
    height: 56,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 18,
  },
  modalAction: { fontSize: 15, fontFamily: "OutfitSemiBold" },
  modalTitle: { fontSize: 17, fontFamily: "OutfitSemiBold" },
  modalListContent: { paddingBottom: 110 },
  allFriendsRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 18,
    marginTop: 6,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
  },
  allFriendsIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  modalSectionLabel: {
    fontSize: 11,
    letterSpacing: 1.3,
    fontFamily: "OutfitMedium",
    textTransform: "uppercase",
    marginHorizontal: 20,
    marginTop: 22,
    marginBottom: 4,
  },
  friendRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  friendName: { fontSize: 14, fontFamily: "OutfitSemiBold" },
  friendUsername: { fontSize: 12, fontFamily: "Outfit", marginTop: 1 },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  inlineLoader: { marginVertical: 24 },
  modalEmpty: {
    fontSize: 13,
    fontFamily: "Outfit",
    textAlign: "center",
    marginTop: 24,
    paddingHorizontal: 32,
  },
  modalFooter: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  modalFooterText: { flex: 1, fontSize: 12, fontFamily: "Outfit" },
  modalDoneButton: {
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 16,
  },
  modalDoneText: { color: "#FFFFFF", fontSize: 14, fontFamily: "OutfitSemiBold" },
});
