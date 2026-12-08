import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// GitHub Pages ではリポジトリ名のサブパスで公開されるので、相対パスで出力する。
export default defineConfig({
  base: './',
  plugins: [react()],
});
