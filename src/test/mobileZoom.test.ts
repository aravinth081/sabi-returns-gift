import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

describe('Mobile pinch-zoom configuration for Order Records and responsive tables', () => {
  it('explicitly enables user-scalable zooming up to 5.0x in index.html', () => {
    const html = fs.readFileSync(path.resolve(__dirname, '../../index.html'), 'utf-8');

    expect(html).toContain('user-scalable=yes');
    expect(html).toContain('maximum-scale=5.0');
    expect(html).not.toMatch(/user-scalable\s*=\s*(no|0)/i);
    expect(html).not.toMatch(/maximum-scale\s*=\s*1(\.0)?(?=["\s,])/i);
  });

  it('sets .responsive-table-container touch-action to auto so pinch-zoom works inside tables', () => {
    const css = fs.readFileSync(path.resolve(__dirname, '../index.css'), 'utf-8');

    expect(css).toMatch(/\.responsive-table-container\s*\{[^}]*touch-action:\s*auto;/s);
    expect(css).not.toMatch(/\.responsive-table-container\s*\{[^}]*touch-action:\s*pan-x\s+pan-y;/s);
  });
});
