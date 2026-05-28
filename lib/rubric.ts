import rubric from "@/config/rubric.json";

export type RubricConfig = typeof rubric;

export function getRubricConfig(): RubricConfig {
  return rubric;
}

export function weightPercent(weight: number) {
  return `${Math.round(weight * 100)}%`;
}
