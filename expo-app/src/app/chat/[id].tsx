import { View, Text, StyleSheet, FlatList, TextInput, TouchableOpacity, ActivityIndicator, KeyboardAvoidingView, Platform } from "react-native";
import { useLocalSearchParams, router } from "expo-router";
import { HugeiconsIcon } from "@hugeicons/react-native";
import Menu01Icon from "@hugeicons/core-free-icons/Menu01Icon";
import { useTheme } from "@/context/ThemeContext";
import { useAuth } from "@/context/AuthContext";
import { BackButton } from "@/components/BackButton";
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
  const socketRef = useRef<WebSocket | null>(null);
  const flatListRef = useRef<FlatList<ChatMessage>>(null);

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
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 90 : 0}
    >
      <View style={[styles.header, { borderBottomColor: theme.border }]}>
        <BackButton isBackgroundVisible={false} onPress={() => router.back()} />
        <View style={[styles.avatar, { backgroundColor: theme.accent }]}>
          <Text style={[styles.avatarInitials, { color: theme.white }]}>{initials || "?"}</Text>
        </View>
        <Text style={[styles.title, { color: theme.text }]} numberOfLines={1}>
          {displayName}
        </Text>
        <TouchableOpacity
          style={styles.menuButton}
          onPress={() => {}}
          accessibilityLabel="Menu"
        >
          <HugeiconsIcon icon={Menu01Icon} size={22} color={theme.text} strokeWidth={2} />
        </TouchableOpacity>
      </View>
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
          data={messages}
          renderItem={renderItem}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
          onContentSizeChange={() => flatListRef.current?.scrollToEnd({ animated: true })}
          ListEmptyComponent={() => (
            <View style={styles.emptyContainer}>
              <Text style={[styles.emptyText, { color: theme.muted }]}>No messages yet</Text>
            </View>
          )}
        />
      )}
      <View style={[styles.inputBar, { backgroundColor: theme.surface, borderTopColor: theme.border }]}>
        <TextInput
          style={[styles.input, { color: theme.text }]}
          value={draft}
          onChangeText={setDraft}
          placeholder="Type a message…"
          placeholderTextColor={theme.muted}
          multiline
        />
        <TouchableOpacity
          style={[styles.sendButton, { backgroundColor: theme.accent, opacity: draft.trim() ? 1 : 0.5 }]}
          onPress={send}
          disabled={!draft.trim() || sending}
        >
          <Text style={[styles.sendText, { color: theme.white }]}>Send</Text>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingTop: 52,
    paddingBottom: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarInitials: {
    fontSize: 14,
    fontWeight: "700",
    fontFamily: "OutfitBold",
  },
  title: { flex: 1, fontSize: 17, fontWeight: "700", fontFamily: "OutfitSemiBold" },
  menuButton: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
  },
  centered: { flex: 1, alignItems: "center", justifyContent: "center", gap: 12 },
  listContent: { paddingHorizontal: 12, paddingVertical: 8, paddingBottom: 16 },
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
  inputBar: {
    flexDirection: "row",
    alignItems: "flex-end",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    fontFamily: "Outfit",
  },
  sendButton: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    justifyContent: "center",
  },
  sendText: { fontSize: 14, fontWeight: "600" },
});