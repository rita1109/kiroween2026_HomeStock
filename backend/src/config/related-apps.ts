import { appConfig } from "./app-config.js";
import { loadRelatedApps, parseAppUrls } from "../lib/related-apps.js";

/** このアプリから行き来できる、ほかのアプリ（起動時に 1 度だけ決める） */
export const relatedApps = loadRelatedApps(
  appConfig.appId,
  appConfig.relatedApps,
  process.env.APP_CONFIG!,
  parseAppUrls(process.env.APP_URLS)
);
