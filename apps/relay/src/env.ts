// SC-11 relay configuration. Values come from wrangler.jsonc vars, .dev.vars and secrets; never from code.
export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  ENVIRONMENT: 'development' | 'production';
  GOOGLE_DRIVER: 'fake' | 'real';
  PUBLIC_BASE_URL: string;
  DRIVE_FOLDER_NAME: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REFRESH_TOKEN?: string;
  RATE_SALT?: string;
}
