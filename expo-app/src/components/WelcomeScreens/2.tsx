import AiSearchIcon from "@hugeicons/core-free-icons/AiSearchIcon";
import SparklesIcon from "@hugeicons/core-free-icons/SparklesIcon";
import UserGroupIcon from "@hugeicons/core-free-icons/UserGroupIcon";
import WelcomeSlide from "@/components/WelcomeScreens/WelcomeSlide";

export default function WelcomeScreen2() {
  return (
    <WelcomeSlide
      icon={AiSearchIcon}
      accent="#4F7CFF"
      accentLight="#8FB4FF"
      eyebrow="Messaging"
      title="Send messages instantly"
      description="Chat in real time with individuals or groups."
      chips={[
        { icon: SparklesIcon, label: "Real-time" },
        { icon: UserGroupIcon, label: "Group chats" },
      ]}
      bubbleTop="typing…"
      bubbleBottom="Online now"
      bubbleIcon={SparklesIcon}
    />
  );
}
