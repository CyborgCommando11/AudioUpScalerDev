/// <reference types="vitest" />
import { appendFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'agent-debug-log',
      configureServer(server) {
        server.middlewares.use('/__agent-debug-log', (request, response) => {
          let body = '';
          request.setEncoding('utf8');
          request.on('data', (chunk: string) => {
            if (body.length < 16 * 1024) body += chunk;
          });
          request.on('end', () => {
            try {
              const payload = JSON.parse(body) as Record<string, unknown>;
              appendFileSync(
                '/opt/cursor/logs/debug.log',
                `${JSON.stringify({ ...payload, timestamp: Date.now() })}\n`
              );
              response.statusCode = 204;
            } catch {
              response.statusCode = 400;
            }
            response.end();
          });
        });
      },
    },
  ],
  optimizeDeps: {
    exclude: ['lucide-react', '@ffmpeg/ffmpeg', '@ffmpeg/util'],
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    coverage: {
      provider: 'v8',
      include: ['src/audio/**', 'src/lib/**'],
    },
  },
});
