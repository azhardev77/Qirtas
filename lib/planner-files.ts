export type PlannerAsset = {
  key: string;
  filename: string;
  title: string;
};

export const DOWNLOAD_TOKEN_MAX_DOWNLOADS = 5;
export const DOWNLOAD_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const PRESIGNED_URL_TTL_SECONDS = 120;

export const DEFAULT_PLANNER_ASSET: PlannerAsset = {
  key: 'planners/qirtas-ramadan-daily-planner.pdf',
  filename: 'qirtas-planner.pdf',
  title: 'Qirtas Daily & Ramadan Planner',
};

const PLANNER_ASSETS_BY_KEY = new Map<string, PlannerAsset>([
  [DEFAULT_PLANNER_ASSET.key, DEFAULT_PLANNER_ASSET],
]);

export function getPlannerAsset(assetKey: string): PlannerAsset | undefined {
  return PLANNER_ASSETS_BY_KEY.get(assetKey);
}
