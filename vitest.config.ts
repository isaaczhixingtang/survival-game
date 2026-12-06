import { configDefaults, defineConfig } from 'vitest/config';
import path from 'path';

export default defineConfig({
  test: {
    environment: 'jsdom',
    testTimeout: 60000,
    exclude: [...configDefaults.exclude, '**/.worktrees/**'],
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
