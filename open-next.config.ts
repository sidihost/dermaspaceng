import { defineCloudflareConfig } from '@opennextjs/cloudflare'

// The app is predominantly dynamic. Enable a persistent incremental cache
// separately if introducing ISR; the media R2 bucket is not an ISR cache.
export default defineCloudflareConfig()
