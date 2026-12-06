import { UpdateModal } from "@/components/UpdateModal";
import { useAppUpdate } from "@/hooks/useAppUpdate";

export function AppUpdateBridge() {
  const update = useAppUpdate();
  if (!update) return null;
  return <UpdateModal update={update} />;
}
