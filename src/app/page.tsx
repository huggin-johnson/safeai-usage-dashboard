
import { Dashboard } from "../components/dashboard";
import { snapshot } from "../lib/snapshot";

export default function Page() {
  return <Dashboard snapshot={snapshot} />;
}
