
import raw from "../data/service-usage.json";
import { normalizeUsage } from "./usage";

export const snapshot = normalizeUsage(raw);
