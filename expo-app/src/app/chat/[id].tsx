import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Keyboard,
  type LayoutChangeEvent,
} from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { ChatAppBar } from "@/components/ChatAppBar";
import { MessageInput } from "@/components/MessageInput";
import { getMessages, type ChatMessage, createWebSocket } from "@/lib/chat";
import { getAccessToken } from "@/lib/api";
import React, { useCallback, useEffect, useRef, useState } from "react";

export default function ChatScreen() {
  const { id, name, firstName, lastName } = useLocalSearchParams<{ id: string; name?: string; firstName?: string; lastName?: string }>();
  const conversationId = Array.isArray(id) ? id[0] : id;
  const displayName = (Array.isArray(name) ? name[0] : name) || "Chat";
  const fn = (Array.isArray(firstName) ? firstName[0] : firstName) || "";
  const ln = (Array.isArray(lastName) ? lastName[0] : lastName) || "";
  const initials = ((fn[0] ?? displayName[0] ?? "") + (ln[0] ?? "")).toUpperCase();
  const { theme } = useTheme();
  const { user } = useAuth();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [appBarHeight, setAppBarHeight] = useState(0);
  const [composerHeight, setComposerHeight] = useState(0);
  const socketRef = useRef<WebSocket | null>(null);
  const flatListRef = useRef<FlatList<ChatMessage>>(null);

  // Fade from the screen background to a fully transparent version of it.
  // Using `${hex}00` instead of "transparent" avoids the gray tint some
  // Android devices render for transparent gradients.
  const transparentBackground = `${theme.background}00`;

  const handleAppBarLayout = useCallback((event: LayoutChangeEvent) => {
    setAppBarHeight(event.nativeEvent.layout.height);
  }, []);

  const handleComposerLayout = useCallback((event: LayoutChangeEvent) => {
    setComposerHeight(event.nativeEvent.layout.height);
  }, []);

  const loadMessages = useCallback(async () => {
    if (!conversationId) return;
    setLoading(true);
    setError(null);
    try {
      const page = await getMessages(conversationId);
      setMessages(page.messages);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [conversationId]);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  // Keep the newest message visible when the keyboard resizes the list.
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", () => {
      flatListRef.current?.scrollToEnd({ animated: true });
    });
    return () => sub.remove();
  }, []);

  // WebSocket connection for real-time messages
  useEffect(() => {
    if (!conversationId) return;
    let socket: WebSocket | null = null;
    (async () => {
      const token = await getAccessToken();
      if (!token) return;
      socket = createWebSocket(conversationId, token);
      socketRef.current = socket;
      socket.onopen = () => {
        // connection established
      };
      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data as string);
          if (data?.type === "message" && data?.message) {
            const m = data.message as ChatMessage;
            setMessages((prev) => {
              if (prev.some((x) => x.id === m.id)) return prev;
              return [...prev, m];
            });
          }
        } catch {
          // ignore malformed events
        }
      };
      socket.onerror = () => {
        // ignore; polling fallback
      };
      socket.onclose = () => {
        socketRef.current = null;
      };
    })();
    return () => {
      socket?.close();
      socketRef.current = null;
    };
  }, [conversationId]);

  const send = async () => {
    const text = draft.trim();
    if (!text || sending) return;
    const socket = socketRef.current;
    if (!socket || socket.readyState !== WebSocket.OPEN) {
      setError("Not connected. Please try again.");
      return;
    }
    setSending(true);
    const clientMessageId = `cm-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    socket.send(JSON.stringify({ type: "message", clientMessageId, text }));
    setDraft("");
    setSending(false);
  };

  const renderItem = ({ item }: { item: ChatMessage }) => {
    const isMine = item.senderId === user?.id;
    return (
      <View style={[styles.bubbleRow, isMine ? styles.bubbleRowMine : styles.bubbleRowTheirs]}>
        <View style={[styles.bubble, isMine ? styles.bubbleMine : styles.bubbleTheirs, { backgroundColor: isMine ? theme.accent : theme.surface }]}>
          <Text style={[styles.bubbleText, { color: isMine ? theme.white : theme.text }]}>{item.text}</Text>
          <Text style={[styles.bubbleTime, { color: isMine ? "rgba(255,255,255,0.7)" : theme.muted }]}>
            {new Date(item.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </Text>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: theme.background }]}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      keyboardVerticalOffset={0}
    >
      <View style={styles.body}>
        {loading ? (
          <View style={styles.centered}>
            <ActivityIndicator color={theme.accent} />
          </View>
        ) : error ? (
          <View style={styles.centered}>
            <Text style={[styles.emptyText, { color: theme.muted }]}>{error}</Text>
            <TouchableOpacity onPress={loadMessages} style={styles.retryButton}>
              <Text style={[styles.retryText, { color: theme.accent }]}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <FlatList
            ref={flatListRef}
            style={styles.list}
            data={messages}
            renderItem={renderItem}
            keyExtractor={(item) => item.id}
            contentContainerStyle={[
              styles.listContent,
              { paddingTop: appBarHeight, paddingBottom: composerHeight },
            ]}
            onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
            ListEmptyComponent={() => (
              <View style={styles.emptyContainer}>
                <Text style={[styles.emptyText, { color: theme.muted }]}>No messages yet</Text>
              </View>
            )}
          />
        )}

        <View
          style={styles.appBarDock}
          pointerEvents="box-none"
          onLayout={handleAppBarLayout}
        >
          <LinearGradient
            pointerEvents="none"
            colors={[theme.background, transparentBackground]}
            style={styles.fadeFill}
          />
          <ChatAppBar
            title={displayName}
            initials={initials}
            onBack={() => router.back()}
            onMenuPress={() => {}}
          />
        </View>

        <View
          style={styles.composerDock}
          pointerEvents="box-none"
          onLayout={handleComposerLayout}
        >
          <LinearGradient
            pointerEvents="none"
            colors={[transparentBackground, theme.background]}
            style={styles.fadeFill}
          />
          <MessageInput
            value={draft}
            onChangeText={setDraft}
            onSend={send}
            sending={sending}
          />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  body: { flex: 1 },
  list: { flex: 1 },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  listContent: { paddingHorizontal: 12, paddingTop: 8, paddingBottom: 16 },
  appBarDock: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
    paddingBottom: 16,
  },
  composerDock: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 10,
    paddingTop: 16,
  },
  fadeFill: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  bubbleRow: { marginVertical: 4, flexDirection: "row" },
  bubbleRowMine: { justifyContent: "flex-end" },
  bubbleRowTheirs: { justifyContent: "flex-start" },
  bubble: { maxWidth: "78%", paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16 },
  bubbleMine: { borderBottomRightRadius: 4 },
  bubbleTheirs: { borderBottomLeftRadius: 4 },
  bubbleText: { fontSize: 15, fontFamily: "Outfit" },
  bubbleTime: { fontSize: 10, marginTop: 4, alignSelf: "flex-end" },
  emptyContainer: { flex: 1, alignItems: "center", justifyContent: "center", paddingTop: 100 },
  emptyText: { fontSize: 16, fontFamily: "Outfit" },
  retryButton: { paddingVertical: 8, paddingHorizontal: 16 },
  retryText: { fontSize: 14, fontWeight: "600" },
});