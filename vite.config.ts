import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Static build only — suitable for AWS Amplify Hosting (or any static host).
export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
