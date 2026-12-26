import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

// VisionFlow default port. The desktop shell (electron/main.cjs) serves the
// built bundle on this same port, and the tray menu shows the live URL.
const DEFAULT_PORT = 3030;

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    server: {
      port: DEFAULT_PORT,
      strictPort: true,
    },
    preview: {
      port: DEFAULT_PORT,
      strictPort: true,
    },
  };
});
