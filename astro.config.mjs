import { defineConfig } from 'astro/config';

const repoName = process.env.GITHUB_REPOSITORY?.split('/')[1];
const isGitHubPages = process.env.GITHUB_ACTIONS === 'true' && Boolean(repoName);

export default defineConfig({
  site: 'https://devyatsu.github.io',
  output: 'static',
  // Automatically sets /<repo>/ base when built in GitHub Actions for Pages
  base: isGitHubPages ? `/${repoName}/` : '/',
  build: {
    assets: '_assets',
    // Inline the tiny ~1.5KB gzipped stylesheet directly into HTML for zero render-blocking requests
    inlineStylesheets: 'always',
  },
});
