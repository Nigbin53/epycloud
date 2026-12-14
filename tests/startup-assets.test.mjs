import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile, stat} from 'node:fs/promises';

const root = new URL('../miniapp/', import.meta.url);
test('catalog photos stay small enough for mobile cards', async () => {
  const {equipment} = JSON.parse(await readFile(new URL('equipment/library.json', root)));
  for (const item of equipment.filter(x => !x.retired && x.photo)) {
    const {size} = await stat(new URL(item.photo, root));
    assert.ok(size > 0 && size <= 150 * 1024, item.photo + ' exceeds mobile image budget');
  }
});

test('release uses versioned bundles and static equipment mode', async () => {
  const app = new URL('redesign/app.html', root);
  const html = await readFile(app, 'utf8');
  assert.match(html, /<html [^>]*data-static-equipment/);
  for (const ext of ['css', 'js']) {
    const name = 'app-bundle.' + ext;
    const content = await readFile(new URL(name, app));
    const version = createHash('sha256').update(content).digest('hex').slice(0, 12);
    const url = name + '?v=' + version;
    assert.ok(html.includes(ext === 'css' ? '<link rel="stylesheet" href="' + url + '">' : '<script src="' + url + '"></script>'));
    assert.ok(html.includes('rel="preload" as="' + (ext === 'css' ? 'style' : 'script') + '" href="' + url + '"'));
  }
});
