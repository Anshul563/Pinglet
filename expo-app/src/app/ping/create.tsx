import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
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
import { SafeAreaView } from "react-native-safe-area-context";
import { Avatar } from "@/components/Avatar";
import { useTheme } from "@/context/ThemeContext";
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
const DURATIONS = [1, 6, 24] as const;

function friendName(friend: PingFriend): string {
  return `${friend.firstName} ${friend.lastName}`.trim() || friend.username || "Friend";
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

  useEffect(
    () => () => {
      if (recorder.isRecording) void recorder.stop();
      void setAudioModeAsync({ allowsRecording: false });
    },
    [recorder]
  );

  const cancelVoiceRecording = useCallback(async () => {
    try {
      if (recorder.isRecording) await recorder.stop();
    } finally {
      void setAudioModeAsync({ allowsRecording: false });
    }
    setVoiceUri(null);
    setVoiceDurationMs(0);
  }, [recorder]);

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
      setMedia(null);
      setVoiceUri(null);
      setVoiceDurationMs(0);
      setType("voice");
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: 15 });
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

  const sharePing = async () => {
    setError(null);
    if (type === "text" && !body.trim()) {
      setError("Write a message for your text ping.");
      return;
    }
    if (audienceType === "selected" && selectedIds.length === 0) {
      setError("Choose at least one friend to share this ping with.");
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
            await uploadPingThumbnail(
              ticket,
              { uri: thumbnail.uri, mimeType: "image/jpeg" },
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

  const selectType = (nextType: PingType) => {
    if (recorder.isRecording) void cancelVoiceRecording();
    setType(nextType);
    setMedia(null);
    if (nextType !== "voice") {
      setVoiceUri(null);
      setVoiceDurationMs(0);
    }
  };

  const chooseMedia = () => {
    Alert.alert("Add ping media", "Choose where to get your photo or video.", [
      { text: "Camera", onPress: () => void pickMedia("camera") },
      { text: "Photo library", onPress: () => void pickMedia("gallery") },
      { text: "Cancel", style: "cancel" },
    ]);
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} disabled={uploading}>
          <Text style={[styles.headerAction, { color: theme.text }]}>Cancel</Text>
        </Pressable>
        <Text style={[styles.headerTitle, { color: theme.text }]}>New ping</Text>
        <Pressable onPress={() => void sharePing()} disabled={uploading}>
          <Text style={[styles.headerAction, { color: theme.accent }]}>Share</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.typeRow}>
          {(["image", "video", "text", "voice"] as PingType[]).map((item) => {
            const active = type === item;
            return (
              <Pressable
                key={item}
                onPress={() => selectType(item)}
                style={[
                  styles.typeChip,
                  {
                    backgroundColor: active ? theme.accentSoft : theme.surface,
                    borderColor: active ? theme.accent : theme.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.typeChipText,
                    { color: active ? theme.accent : theme.text },
                  ]}
                >
                  {item === "image"
                    ? "Photo"
                    : item === "video"
                      ? "Video"
                      : item === "text"
                        ? "Text"
                        : "Voice"}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {type === "text" ? (
          <View style={[styles.textCard, { backgroundColor: background }]}>
            <TextInput
              value={body}
              onChangeText={setBody}
              maxLength={280}
              multiline
              autoFocus
              placeholder="Write something..."
              placeholderTextColor="rgba(255,255,255,0.7)"
              style={styles.textInput}
              textAlignVertical="center"
            />
            <Text style={styles.characterCount}>{body.length}/280</Text>
          </View>
        ) : type === "voice" ? (
          <View style={[styles.mediaPanel, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[styles.voiceGlyph, { color: theme.accent }]}>♪</Text>
            <Text style={[styles.mediaLabel, { color: theme.text }]}>
              {recorder.isRecording
                ? `Recording ${Math.min(15, recorderState.durationMillis / 1000).toFixed(0)}s`
                : voiceUri
                  ? `Voice ping ready · ${(voiceDurationMs / 1000).toFixed(1)}s`
                  : "Record a voice ping up to 15 seconds"}
            </Text>
            <Pressable
              disabled={uploading}
              onPress={() =>
                recorder.isRecording
                  ? void stopVoiceRecording()
                  : void startVoiceRecording()
              }
              style={[styles.primaryButton, { backgroundColor: theme.accent }]}
            >
              <Text style={styles.primaryButtonText}>
                {recorder.isRecording ? "Stop recording" : voiceUri ? "Record again" : "Start recording"}
              </Text>
            </Pressable>
          </View>
        ) : (
          <Pressable
            disabled={uploading}
            onPress={chooseMedia}
            style={[
              styles.mediaPanel,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            {media?.type === "image" ? (
              <Image
                source={{ uri: media.uri }}
                style={styles.mediaPreview}
                contentFit="cover"
              />
            ) : (
              <>
                <Text style={[styles.mediaGlyph, { color: theme.accent }]}>
                  {media?.type === "video" ? "▶" : "+"}
                </Text>
                <Text style={[styles.mediaLabel, { color: theme.text }]}>
                  {media
                    ? `Video selected · ${Math.round((media.durationMs ?? 0) / 1000)}s`
                    : type === "video"
                      ? "Take or choose a video up to 15 seconds"
                      : "Take or choose a photo"}
                </Text>
              </>
            )}
            {media?.type === "image" ? (
              <Text style={[styles.changeMediaLabel, { color: theme.text }]}>
                Tap to change photo
              </Text>
            ) : null}
          </Pressable>
        )}

        {type === "text" ? (
          <View style={styles.backgroundRow}>
            {TEXT_BACKGROUNDS.map((color) => (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Choose ${color} background`}
                key={color}
                onPress={() => setBackground(color)}
                style={[
                  styles.backgroundSwatch,
                  {
                    backgroundColor: color,
                    borderColor: background === color ? theme.text : "transparent",
                  },
                ]}
              />
            ))}
          </View>
        ) : null}

        <View style={[styles.section, { borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Share to</Text>
          <View style={styles.audienceRow}>
            {(["selected", "friends"] as const).map((audience) => {
              const active = audienceType === audience;
              return (
                <Pressable
                  key={audience}
                  onPress={() => setAudienceType(audience)}
                  style={[
                    styles.audienceChip,
                    {
                      backgroundColor: active ? theme.accentSoft : theme.surface,
                      borderColor: active ? theme.accent : theme.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.audienceChipText,
                      { color: active ? theme.accent : theme.text },
                    ]}
                  >
                    {audience === "selected" ? "Selected friends" : "All friends"}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {audienceType === "selected" ? (
            <View>
              <Text style={[styles.helperText, { color: theme.muted }]}>
                Choose friends who can see this ping. Circles are not available yet.
              </Text>
              {friendsLoading ? (
                <ActivityIndicator color={theme.accent} style={styles.inlineLoader} />
              ) : friends.length === 0 ? (
                <Text style={[styles.helperText, { color: theme.muted }]}>
                  Add accepted friends before sharing a ping.
                </Text>
              ) : (
                friends.map((friend) => {
                  const selected = selectedIds.includes(friend.id);
                  return (
                    <Pressable
                      key={friend.id}
                      onPress={() => toggleFriend(friend.id)}
                      style={styles.friendRow}
                    >
                      <Avatar
                        uri={friend.avatarUrl}
                        initials={`${friend.firstName.slice(0, 1)}${friend.lastName.slice(0, 1)}`}
                        size={38}
                      />
                      <Text
                        style={[styles.friendName, { color: theme.text }]}
                        numberOfLines={1}
                      >
                        {friendName(friend)}
                      </Text>
                      <View
                        style={[
                          styles.checkbox,
                          {
                            borderColor: selected ? theme.accent : theme.border,
                            backgroundColor: selected ? theme.accent : "transparent",
                          },
                        ]}
                      >
                        {selected ? <Text style={styles.checkmark}>✓</Text> : null}
                      </View>
                    </Pressable>
                  );
                })
              )}
            </View>
          ) : null}
        </View>

        <View style={[styles.section, { borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Keep for</Text>
          <View style={styles.durationRow}>
            {DURATIONS.map((hours) => {
              const active = durationHours === hours;
              return (
                <Pressable
                  key={hours}
                  onPress={() => setDurationHours(hours)}
                  style={[
                    styles.durationChip,
                    {
                      backgroundColor: active ? theme.accentSoft : theme.surface,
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
                    {hours}h
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {uploading ? (
          <View style={styles.uploadProgress}>
            <ActivityIndicator color={theme.accent} />
            <Text style={[styles.helperText, { color: theme.muted }]}>
              Uploading and sharing… {progress}%
            </Text>
            <View style={[styles.progressTrack, { backgroundColor: theme.border }]}>
              <View
                style={[
                  styles.progressFill,
                  { backgroundColor: theme.accent, width: `${progress}%` },
                ]}
              />
            </View>
          </View>
        ) : null}
        {error ? (
          <Text accessibilityRole="alert" style={styles.errorText}>
            {error}
          </Text>
        ) : null}
        <Pressable
          disabled={uploading}
          onPress={() => void sharePing()}
          style={[
            styles.shareButton,
            { backgroundColor: uploading ? theme.muted : theme.accent },
          ]}
        >
          <Text style={styles.primaryButtonText}>
            {uploading ? "Sharing…" : "Share ping"}
          </Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: { flex: 1 },
  header: {
    height: 54,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 20,
  },
  headerTitle: { fontSize: 17, fontFamily: "OutfitSemiBold" },
  headerAction: { fontSize: 15, fontFamily: "OutfitSemiBold" },
  content: { paddingHorizontal: 18, paddingBottom: 36 },
  typeRow: { flexDirection: "row", gap: 8, marginTop: 10, marginBottom: 16 },
  typeChip: { flex: 1, alignItems: "center", borderWidth: 1, borderRadius: 16, paddingVertical: 10 },
  typeChipText: { fontSize: 12, fontFamily: "OutfitMedium" },
  mediaPanel: {
    height: 260,
    borderWidth: 1,
    borderRadius: 22,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
    padding: 18,
  },
  mediaPreview: { width: "100%", height: "100%", borderRadius: 16 },
  mediaGlyph: { fontSize: 52, fontFamily: "Outfit" },
  voiceGlyph: { fontSize: 60, fontFamily: "OutfitBold" },
  mediaLabel: { fontSize: 14, fontFamily: "OutfitMedium", textAlign: "center", marginTop: 8 },
  changeMediaLabel: { position: "absolute", bottom: 14, fontSize: 12, fontFamily: "OutfitMedium" },
  textCard: { height: 260, borderRadius: 22, padding: 20 },
  textInput: { flex: 1, color: "#FFFFFF", fontSize: 24, lineHeight: 32, fontFamily: "OutfitSemiBold" },
  characterCount: { color: "rgba(255,255,255,0.8)", textAlign: "right", fontFamily: "Outfit", fontSize: 12 },
  backgroundRow: { flexDirection: "row", justifyContent: "center", gap: 12, paddingVertical: 16 },
  backgroundSwatch: { width: 30, height: 30, borderRadius: 15, borderWidth: 2 },
  section: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16, marginTop: 16 },
  sectionTitle: { fontSize: 16, fontFamily: "OutfitSemiBold", marginBottom: 10 },
  audienceRow: { flexDirection: "row", gap: 8 },
  audienceChip: { flex: 1, alignItems: "center", borderWidth: 1, borderRadius: 16, paddingVertical: 10 },
  audienceChipText: { fontSize: 12, fontFamily: "OutfitMedium" },
  helperText: { fontSize: 12, lineHeight: 18, fontFamily: "Outfit", marginTop: 8 },
  inlineLoader: { marginVertical: 14 },
  friendRow: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 9 },
  friendName: { flex: 1, fontSize: 14, fontFamily: "OutfitMedium" },
  checkbox: { width: 22, height: 22, borderWidth: 1.5, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  checkmark: { color: "#FFFFFF", fontSize: 14, lineHeight: 17, fontFamily: "OutfitBold" },
  durationRow: { flexDirection: "row", gap: 9 },
  durationChip: { width: 68, alignItems: "center", borderWidth: 1, borderRadius: 15, paddingVertical: 9 },
  durationText: { fontSize: 13, fontFamily: "OutfitSemiBold" },
  uploadProgress: { alignItems: "center", gap: 8, marginTop: 18 },
  progressTrack: { width: "100%", height: 5, borderRadius: 3, overflow: "hidden" },
  progressFill: { height: 5 },
  errorText: { color: "#D73554", fontSize: 13, fontFamily: "OutfitMedium", marginTop: 12 },
  shareButton: { alignItems: "center", borderRadius: 18, paddingVertical: 14, marginTop: 20 },
  primaryButton: { alignItems: "center", borderRadius: 16, paddingHorizontal: 20, paddingVertical: 11, marginTop: 16 },
  primaryButtonText: { color: "#FFFFFF", fontSize: 14, fontFamily: "OutfitSemiBold" },
});
