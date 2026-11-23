import { Text, View, StyleSheet, TextInput, TouchableOpacity } from "react-native";
import { useTheme } from "@/context/ThemeContext";

export default function CreateAccount() {
  const { theme } = useTheme();
  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <View style={styles.header}>
        <Text style={[styles.title, { color: theme.text }]}>Create account</Text>
        <Text style={[styles.subtitle, { color: theme.muted }]}>
          Join Pinglet today
        </Text>
      </View>
      <View style={styles.form}>
        <TextInput
          style={[styles.input, { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border }]}
          placeholder="Full name"
          autoCapitalize="words"
          autoCorrect={false}
          placeholderTextColor={theme.muted}
        />
        <TextInput
          style={[styles.input, { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border }]}
          placeholder="Email"
          keyboardType="email-address"
          autoCapitalize="none"
          autoCorrect={false}
          placeholderTextColor={theme.muted}
        />
        <TextInput
          style={[styles.input, { color: theme.text, backgroundColor: theme.surface, borderColor: theme.border }]}
          placeholder="Password"
          secureTextEntry
          placeholderTextColor={theme.muted}
        />
      </View>
      <TouchableOpacity
        style={[styles.button, { backgroundColor: theme.accent }]}
        onPress={() => {}}
      >
        <Text style={[styles.buttonText, { color: theme.white }]}>
          Create account
        </Text>
      </TouchableOpacity>
      <View style={styles.footer}>
        <Text style={[styles.footerText, { color: theme.muted }]}>
          Already have an account?
        </Text>
        <TouchableOpacity style={styles.link} onPress={() => {}}>
          <Text style={[styles.linkText, { color: theme.accent }]}>Sign in</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 60,
  },
  header: {
    marginBottom: 32,
  },
  title: {
    fontSize: 32,
    fontWeight: "bold",
  },
  subtitle: {
    fontSize: 16,
    marginTop: 8,
  },
  form: {
    gap: 16,
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    fontSize: 16,
    fontFamily: "Outfit",
  },
  button: {
    paddingVertical: 16,
    borderRadius: 12,
    marginTop: 24,
    alignItems: "center",
  },
  buttonText: {
    fontSize: 16,
    fontWeight: "600",
  },
  footer: {
    marginTop: 24,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
  },
  footerText: {
    fontSize: 14,
    fontFamily: "Outfit",
  },
  link: {},
  linkText: {
    fontSize: 14,
    fontWeight: "600",
    fontFamily: "OutfitSemiBold",
  },
});
