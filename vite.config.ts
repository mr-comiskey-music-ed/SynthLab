import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    build: {
      rollupOptions: {
        output: {
          // React and the audio library in their own files: they rarely change, so after an update
          // Chromebooks that already have them only download SynthLab's own part.
          manualChunks: (id: string) =>
            /node_modules\/(tone|standardized-audio-context|automation-events|tslib|@babel)\//.test(id)
              ? 'audio'
              : /node_modules\/(react|react-dom|scheduler)\//.test(id)
                ? 'react'
                : undefined,
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
  };
});
