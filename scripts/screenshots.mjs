// Regenerates docs/screenshots (works on Windows, macOS and Linux).
import { execSync } from 'node:child_process'

execSync('npx playwright test -g "readme screenshots"', { stdio: 'inherit', env: { ...process.env, SHOTS: '1' } })
