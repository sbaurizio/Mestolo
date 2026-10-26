// Copies Capacitor's browser build next to the app so it loads without a bundler.
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dest = join(root, 'public', 'js', 'vendor');
mkdirSync(dest, { recursive: true });
copyFileSync(join(root, 'node_modules', '@capacitor', 'core', 'dist', 'capacitor.js'), join(dest, 'capacitor.js'));
console.log('Copied @capacitor/core to public/js/vendor/capacitor.js');
