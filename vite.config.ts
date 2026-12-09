import { defineConfig, type Plugin } from 'vite';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

/**
 * After the build, write dist/sw.js from src/sw.js with the full list of
 * built files to precache, and a version hash so a new deploy replaces the
 * old cache. Hand-written, no third-party service worker runtime.
 */
function serviceWorker(): Plugin {
  let outDir = 'dist';
  return {
    name: 'sparkle-sw',
    apply: 'build',
    configResolved(c) {
      outDir = resolve(c.root, c.build.outDir);
    },
    closeBundle() {
      const files: string[] = [];
      const walk = (dir: string) => {
        for (const name of readdirSync(dir)) {
          const p = join(dir, name);
          if (statSync(p).isDirectory()) walk(p);
          else if (name !== 'sw.js' && !name.endsWith('.map')) files.push(relative(outDir, p).split('\\').join('/'));
        }
      };
      walk(outDir);
      files.sort();
      const hash = createHash('sha256');
      for (const f of files) hash.update(f).update(readFileSync(join(outDir, f)));
      const version = hash.digest('hex').slice(0, 12);
      const src = readFileSync(resolve(import.meta.dirname, 'src/sw.js'), 'utf8')
        .replace('__VERSION__', version)
        .replace('__FILES__', JSON.stringify(['./', ...files.map((f) => `./${f}`)], null, 2));
      writeFileSync(join(outDir, 'sw.js'), src);
      this.info?.(`sw.js: ${files.length} files, version ${version}`);
    },
  };
}

export default defineConfig({
  // Relative base: works at https://<user>.github.io/<any-repo-name>/ without config.
  base: './',
  build: {
    target: ['es2022', 'safari16'],
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        dev: resolve(import.meta.dirname, 'dev.html'),
      },
    },
  },
  plugins: [serviceWorker()],
});
