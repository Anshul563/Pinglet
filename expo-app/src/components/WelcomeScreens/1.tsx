import AiChat01Icon from "@hugeicons/core-free-icons/AiChat01Icon";
import LockKeyIcon from "@hugeicons/core-free-icons/LockKeyIcon";
import Message01Icon from "@hugeicons/core-free-icons/Message01Icon";
import UserGroupIcon from "@hugeicons/core-free-icons/UserGroupIcon";
import WelcomeSlide from "@/components/WelcomeScreens/WelcomeSlide";

export default function WelcomeScreen1() {
  return (
    <WelcomeSlide
      icon={AiChat01Icon}
      accent="#A828F5"
      accentLight="#C77DFF"
      eyebrow="Welcome"
      title="Welcome to Pinglet"
      description="Stay connected with your friends and teammates in one place."
      chips={[
        { icon: LockKeyIcon, label: "Private by design" },
        { icon: UserGroupIcon, label: "Friends first" },
      ]}
      bubbleTop="You're in"
      bubbleBottom="Say hi 👋"
      bubbleIcon={Message01Icon}
    />
  );
}
