export type CriticalFlag = {
  id: string;
  scenarioId: string;
  label: string;
  category?: string;
  severity?: "minor" | "moderate" | "material";
};

export function asFlags(value: unknown): CriticalFlag[] {
  return Array.isArray(value) ? (value as CriticalFlag[]) : [];
}
