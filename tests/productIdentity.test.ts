import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';

import { PRODUCT_DEVELOPER_CREDIT, PRODUCT_NAME } from '../src/shared/productIdentity';

describe('SimeonJr product identity', () => {
  it('uses the branded name and developer credit', () => {
    expect(PRODUCT_NAME).toBe('SIMEONJR VIDEO STUDIO');
    expect(PRODUCT_DEVELOPER_CREDIT).toBe('Built by SimeonJrStudios and Partners');
  });

  it('brand-surfaces package metadata and key desktop UI', async () => {
    const [packageJson, builder, appShell, main, onboarding] = await Promise.all([
      readFile(new URL('../package.json', import.meta.url), 'utf8'),
      readFile(new URL('../electron-builder.yml', import.meta.url), 'utf8'),
      readFile(new URL('../src/renderer/src/AppShell.tsx', import.meta.url), 'utf8'),
      readFile(new URL('../src/main/index.ts', import.meta.url), 'utf8'),
      readFile(new URL('../src/renderer/src/FirstRunOnboarding.tsx', import.meta.url), 'utf8')
    ]);

    expect(packageJson).toContain('"productName": "SIMEONJR VIDEO STUDIO"');
    expect(builder).toContain('productName: SIMEONJR VIDEO STUDIO');
    expect(appShell).toContain("from '../../shared/productIdentity'");
    expect(appShell).toContain('brandLabel={PRODUCT_NAME}');
    expect(main).toContain('const APP_NAME = PRODUCT_NAME');
    expect(onboarding).toContain('PRODUCT_DEVELOPER_CREDIT');
  });

  it('does not rename persisted or public compatibility identifiers', async () => {
    const [agents, builder] = await Promise.all([
      readFile(new URL('../AGENTS.md', import.meta.url), 'utf8'),
      readFile(new URL('../electron-builder.yml', import.meta.url), 'utf8')
    ]);

    expect(agents).toContain('window-loom-theme');
    expect(agents).toContain('window.videoTool');
    expect(agents).toContain('local_qwen');
    expect(agents).toContain('tech.theorvane.openvideo');
    expect(builder).toContain('appId: tech.theorvane.openscene');
  });
});
