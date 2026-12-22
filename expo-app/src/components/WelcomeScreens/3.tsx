import CameraAdd01Icon from "@hugeicons/core-free-icons/CameraAdd01Icon";
import Mic01Icon from "@hugeicons/core-free-icons/Mic01Icon";
import SparklesIcon from "@hugeicons/core-free-icons/SparklesIcon";
import WelcomeSlide from "@/components/WelcomeScreens/WelcomeSlide";

export default function WelcomeScreen3() {
  return (
    <WelcomeSlide
      icon={CameraAdd01Icon}
      accent="#F05D9B"
      accentLight="#FF9AC4"
      eyebrow="Pings"
      title="Share quick moments"
      description="Post photos, videos, text, or voice pings for friends to view."
      chips={[
        { icon: CameraAdd01Icon, label: "Photos & video" },
        { icon: Mic01Icon, label: "Voice pings" },
      ]}
      bubbleTop="new ping"
      bubbleBottom="1 view"
      bubbleIcon={SparklesIcon}
    />
  );
}
