// Cloudflare build settings (OpenNext adapter: https://opennext.js.org/cloudflare).
// Every page reads fresh data on each visit, so no extra cache storage is needed.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig();
