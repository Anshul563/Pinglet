import { UpdateModal } from "@/components/UpdateModal";
import { useAppUpdateController } from "@/context/AppUpdateContext";

export function AppUpdateBridge() {
  const update = useAppUpdateController();
  if (!update) return null;
  return <UpdateModal update={update} />;
}
