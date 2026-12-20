import { test, expect, type Page } from '@playwright/test';
declare global { interface Window { __host: { text: string; version: number; edits: unknown[]; delay: number; saved: string; messages: { type: string }[] }; externalChange(text: string): void } }
async function open(page: Page) {
  await page.goto('/');
  await expect(page.locator('.ProseMirror')).toBeVisible();
  await expect(page.locator('#status')).toHaveText('Changes applied to document');
}
test('opens without writes, edits text and tasks, saves, and switches to source', async ({ page }) => {
  await open(page);
  expect(await page.evaluate(() => window.__host.edits.length)).toBe(0);
  await page.locator('.ProseMirror h1').click(); await page.keyboard.press('End'); await page.keyboard.type(' updated');
  await expect.poll(() => page.evaluate(() => window.__host.text)).toContain('updated');
  await page.getByRole('checkbox', { name: 'Task complete' }).first().check();
  await expect.poll(() => page.evaluate(() => window.__host.text)).toContain('- [x] Review draft');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__host.saved)).toContain('updated');
  await page.getByRole('button', { name: '</> Source' }).click();
  await expect.poll(() => page.evaluate(() => window.__host.messages.at(-1)?.type)).toBe('source');
});
test('renders Mermaid offline and retains its last valid result during invalid edits', async ({ page }) => {
  const external: string[] = []; page.on('request', req => { if (!req.url().startsWith(`http://127.0.0.1:${process.env.TPREVIEW_TEST_PORT ?? 4178}`)) external.push(req.url()); });
  await open(page);
  await expect(page.locator('.diagram-preview svg')).toBeVisible();
  await page.getByRole('button', { name: 'Edit diagram' }).click();
  const code = page.locator('.code-block pre'); await code.click();
  await page.keyboard.press('Home'); await page.keyboard.insertText('invalid >>>');
  await expect(page.locator('.diagram-error')).toContainText('last valid diagram');
  await expect(page.locator('.diagram-preview svg')).toBeVisible();
  expect(external).toEqual([]);
});
test('replacing all Mermaid source preserves the editable root and updates the document', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Edit diagram' }).click();
  const code = page.locator('.code-block pre'); await code.click();
  await code.evaluate(element => {
    const range = document.createRange(); range.selectNodeContents(element);
    getSelection()!.removeAllRanges(); getSelection()!.addRange(range);
  });
  await page.keyboard.insertText('flowchart LR\n  Draft --> Feedback');
  await expect.poll(() => page.evaluate(() => window.__host.text)).toContain('Draft --> Feedback');
  await expect(page.locator('.diagram-preview svg .nodeLabel').filter({ hasText: 'Feedback' })).toBeVisible();
  await expect(code).toHaveText('flowchart LR\n  Draft --> Feedback');
});
test('updates from another editor and routes undo / redo through document history', async ({ page }) => {
  await open(page); await page.evaluate(() => window.externalChange('# External update\n\nHello\n'));
  await expect(page.locator('.ProseMirror h1')).toHaveText('External update');
  await page.locator('.ProseMirror p').click(); await page.keyboard.press('End'); await page.keyboard.insertText(' world');
  await expect.poll(() => page.evaluate(() => window.__host.text)).toContain('world');
  await page.getByRole('button', { name: 'Undo', exact: true }).click(); await expect(page.locator('.ProseMirror p')).toHaveText('Hello');
  await page.getByRole('button', { name: 'Redo', exact: true }).click(); await expect(page.locator('.ProseMirror p')).toHaveText('Hello world');
});
test('retains a draft when an external change races typing', async ({ page }) => {
  await open(page); await page.evaluate(() => { window.__host.delay = 300; });
  await page.locator('.ProseMirror h1').click(); await page.keyboard.press('End'); await page.keyboard.insertText(' local');
  await page.evaluate(() => window.externalChange('# External winner\n'));
  await expect(page.locator('#conflict')).toBeVisible(); await expect(page.locator('#draft')).toContainText('local');
  await expect.poll(() => page.evaluate(() => window.__host.text)).toBe('# External winner\n');
  await page.waitForTimeout(350); await page.getByRole('button', { name: 'Use file version' }).click();
  await expect(page.locator('.ProseMirror h1')).toHaveText('External winner'); await expect(page.locator('#conflict')).toBeHidden();
});
test('unsupported syntax remains unmodified and HTML is never executed', async ({ page }) => {
  await open(page);
  const raw = '---\ntitle: Keep me\n---\n\n<script>window.hacked=true</script>\n';
  await page.evaluate(text => window.externalChange(text), raw);
  await expect(page.locator('#fallback')).toBeVisible(); await expect(page.locator('#raw')).toHaveText(raw);
  expect(await page.evaluate(() => window.__host.edits.length)).toBe(0);
});
test('Korean composition finishes as one coherent document change', async ({ page }) => {
  await open(page); await page.locator('.ProseMirror h1').click(); await page.keyboard.press('End');
  await page.locator('.ProseMirror').dispatchEvent('compositionstart'); await page.keyboard.insertText(' 한글 입력');
  await page.locator('.ProseMirror').dispatchEvent('compositionend');
  await expect.poll(() => page.evaluate(() => window.__host.text)).toContain('한글 입력');
  await expect(page.locator('#conflict')).toBeHidden();
});
test('an external update during composition preserves the Korean draft', async ({ page }) => {
  await open(page); await page.locator('.ProseMirror h1').click(); await page.keyboard.press('End');
  await page.locator('.ProseMirror').dispatchEvent('compositionstart'); await page.keyboard.insertText(' 작성 중');
  await page.evaluate(() => window.externalChange('# External edit\n'));
  await expect(page.locator('#conflict')).toBeVisible();
  await expect(page.locator('#draft')).toContainText('작성 중');
  expect(await page.evaluate(() => window.__host.edits.length)).toBe(0);
});
test('save waits for the newest queued keystrokes to reach the document', async ({ page }) => {
  await open(page); await page.evaluate(() => { window.__host.delay = 150; });
  await page.locator('.ProseMirror h1').click(); await page.keyboard.press('End');
  await page.keyboard.type(' rapid typing');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__host.saved)).toContain('Working notes rapid typing');
  await expect(page.locator('#conflict')).toBeHidden();
});
test('toolbar creates formatting, tables and diagrams', async ({ page }) => {
  await open(page); await page.evaluate(() => window.externalChange('Hello\n'));
  await page.locator('.ProseMirror p').click(); await page.keyboard.press('Home'); await page.keyboard.down('Shift'); await page.keyboard.press('End'); await page.keyboard.up('Shift');
  await page.getByRole('button', { name: 'Bold', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__host.text)).toContain('**Hello**');
  await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Table', exact: true }).click(); await expect(page.locator('.ProseMirror table')).toBeVisible();
});
for (const width of [320, 375, 414, 768]) test(`editor fits a ${width}px pane`, async ({ page }) => {
  await page.setViewportSize({ width, height: 850 }); await open(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
});

test('frontmatter is readable and stays byte exact while the body is edited and saved', async ({ page }) => {
  await open(page);
  const prefix = '\uFEFF---\r\ntitle: "한글 문서"\r\nsummary: |\r\n  First line\r\n  Second line\r\ntags: [one, two]\r\n---\r\n';
  await page.evaluate(text => window.externalChange(text), prefix + '\r\n# Body\r\n\r\nRead me.\r\n');
  await expect(page.locator('#metadata')).toContainText('한글 문서');
  await expect(page.locator('.ProseMirror h1')).toHaveText('Body');
  await expect(page.locator('#fallback')).toBeHidden();
  expect(await page.evaluate(() => window.__host.edits.length)).toBe(0);
  await page.locator('.ProseMirror p').click(); await page.keyboard.press('End'); await page.keyboard.insertText(' Edited.');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__host.saved)).toContain('Edited.');
  expect((await page.evaluate(() => window.__host.saved)).startsWith(prefix)).toBe(true);
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(page.locator('.ProseMirror p')).toHaveText('Read me.');
  await expect(page.locator('#metadata')).toContainText('Second line');
});

test('single-click and modifier-click send links, Alt-click keeps editing, anchors reveal headings', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.externalChange('# 한글 제목\n\n[Web](https://example.org) [Relative](../next%20doc.md#heading) [Absolute](/tmp/next.md) [Jump](#한글-제목-1)\n\n' + 'Paragraph before the target.\n\n'.repeat(50) + '## 한글 제목\n'));
  const messages = () => page.evaluate(() => window.__host.messages.filter(m => m.type === 'link'));
  await page.getByRole('link', { name: 'Web', exact: true }).click();
  await expect.poll(messages).toEqual([{ type: 'link', href: 'https://example.org' }]);
  await page.getByRole('link', { name: 'Relative', exact: true }).click({ modifiers: [process.platform === 'darwin' ? 'Meta' : 'Control'] });
  await page.getByRole('link', { name: 'Absolute', exact: true }).click();
  await expect.poll(messages).toHaveLength(3);
  await page.getByRole('link', { name: 'Web', exact: true }).click({ modifiers: ['Alt'] });
  expect(await messages()).toHaveLength(3);
  await page.getByRole('link', { name: 'Jump', exact: true }).click();
  await expect(page.locator('.ProseMirror h2')).toBeInViewport();
  expect(await page.evaluate(() => window.__host.edits.length)).toBe(0);
});

test('navigation waits until pending edits reach the host', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { window.externalChange('# Draft\n\n[Next](next.md)\n'); window.__host.delay = 300; });
  await expect(page.locator('.ProseMirror h1')).toHaveText('Draft');
  await page.locator('.ProseMirror h1').click(); await page.keyboard.press('End'); await page.keyboard.insertText(' changed');
  await page.getByRole('link', { name: 'Next', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__host.messages.at(-1)?.type)).toBe('link');
  expect(await page.evaluate(() => window.__host.text)).toContain('Draft changed');
  await expect(page.locator('#conflict')).toBeHidden();
});

test('embedded YAML editor saves metadata without changing body bytes and uses document undo/redo', async ({ page }) => {
  await open(page);
  const body = '\r\n# Body #\r\n\r\n* Keep this spelling\r\n';
  const original = '\uFEFF---\r\n# Comment\r\ntitle: Before\r\n...\r\n' + body;
  await page.evaluate(text => window.externalChange(text), original);
  const yaml = page.getByRole('textbox', { name: 'YAML frontmatter', exact: true });
  await expect(yaml).toBeVisible();
  await expect(page.locator('#metadata .cm-lineNumbers')).toBeVisible();
  expect(await page.evaluate(() => window.__host.edits.length)).toBe(0);
  await yaml.fill('# Comment\ntitle: 한글 변경\nsummary: |\n  First\n  Second');
  const expected = '\uFEFF---\r\n# Comment\r\ntitle: 한글 변경\r\nsummary: |\r\n  First\r\n  Second\r\n...\r\n' + body;
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+s' : 'Control+s');
  await expect.poll(() => page.evaluate(() => window.__host.saved)).toBe(expected);
  await page.keyboard.press(process.platform === 'darwin' ? 'Meta+z' : 'Control+z');
  await expect.poll(() => page.evaluate(() => window.__host.text)).toBe(original);
  await expect(yaml).toContainText('Before');
  await page.getByRole('button', { name: 'Redo', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__host.text)).toBe(expected);
  await expect(yaml).toContainText('한글 변경');
  await expect(page.locator('#conflict')).toBeHidden();
});

test('YAML highlights syntax and diagnoses invalid input while preserving the draft and body', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.externalChange('---\ntitle: Example\n---\n\n# Body\n'));
  const yaml = page.getByRole('textbox', { name: 'YAML frontmatter', exact: true });
  await yaml.fill('tags: [unfinished');
  await expect(page.locator('#yaml-status')).toContainText('Line 1:');
  await expect(page.locator('#metadata .cm-lint-marker-error')).toBeVisible();
  await expect(page.locator('.ProseMirror h1')).toHaveText('Body');
  await yaml.fill('title: Fixed\ntags: [one, two]');
  await expect(page.locator('#yaml-status')).toContainText('Tab to indent');
  await expect(page.locator('#metadata .cm-line span')).not.toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.__host.text)).toContain('title: Fixed');
  const lastGood = await page.evaluate(() => window.__host.text);
  await yaml.fill('title: Unsafe\n---\nbody: Not metadata');
  await expect(page.locator('#metadata-error')).toContainText('delimiters');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  expect(await page.evaluate(() => window.__host.text)).toBe(lastGood);
  await expect(yaml).toContainText('Unsafe');
  await yaml.fill('title: Safe again');
  await expect(page.locator('#metadata-error')).toBeHidden();
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__host.saved)).toBe('---\ntitle: Safe again\n---\n\n# Body\n');
});

test('YAML and body edits share the latest draft while acknowledgments are pending', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { window.externalChange('---\ntitle: Initial\n---\n\n# Body\n'); window.__host.delay = 180; });
  await page.getByRole('textbox', { name: 'YAML frontmatter', exact: true }).fill('title: Latest metadata');
  await page.locator('.ProseMirror h1').click(); await page.keyboard.press('End'); await page.keyboard.insertText(' changed');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.__host.saved)).toBe('---\ntitle: Latest metadata\n---\n\n# Body changed\n');
  await expect(page.locator('#conflict')).toBeHidden();
});

test('external changes preserve pending YAML edits in the conflict draft', async ({ page }) => {
  await open(page);
  await page.evaluate(() => { window.externalChange('---\ntitle: Initial\n---\n\n# Body\n'); window.__host.delay = 200; });
  await page.getByRole('textbox', { name: 'YAML frontmatter', exact: true }).fill('title: Local YAML');
  await page.evaluate(() => window.externalChange('---\ntitle: External YAML\n---\n\n# External body\n'));
  await expect(page.locator('#conflict')).toBeVisible();
  await expect(page.locator('#draft')).toContainText('Local YAML');
  await page.getByRole('button', { name: 'Use file version' }).click();
  await expect(page.getByRole('textbox', { name: 'YAML frontmatter', exact: true })).toContainText('External YAML');
  await expect(page.locator('.ProseMirror h1')).toHaveText('External body');
});

test('adds YAML frontmatter and supports indentation in narrow panes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 850 }); await open(page);
  await page.evaluate(() => window.externalChange('# Original body\n'));
  await page.getByRole('button', { name: 'Add YAML frontmatter' }).click();
  const yaml = page.getByRole('textbox', { name: 'YAML frontmatter', exact: true });
  await yaml.fill('nested:\n'); await page.keyboard.press('Control+End');
  await page.keyboard.press('Tab'); await page.keyboard.insertText('title: 한글');
  await expect.poll(() => page.evaluate(() => window.__host.text)).toContain('nested:\n  title: 한글');
  await expect(page.locator('.ProseMirror h1')).toHaveText('Original body');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('YAML composition is kept during an external edit without shipping intermediate syllables', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.externalChange('---\ntitle: Initial\n---\n\n# Body\n'));
  const yaml = page.getByRole('textbox', { name: 'YAML frontmatter', exact: true });
  await yaml.click(); await page.keyboard.press('Home');
  await yaml.dispatchEvent('compositionstart'); await page.keyboard.insertText('작성 중');
  await page.evaluate(() => window.externalChange('---\ntitle: External\n---\n\n# Body\n'));
  await expect(page.locator('#conflict')).toBeVisible();
  await expect(page.locator('#draft')).toContainText('작성 중');
  expect(await page.evaluate(() => window.__host.edits.length)).toBe(0);
});

test('Mermaid zoom, fit, wheel and pan change only the view', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.externalChange('# Wide diagram\n\n```mermaid\nflowchart LR\n A[First]-->B[Second]-->C[Third]-->D[Fourth]-->E[Fifth]-->F[Sixth]-->G[Seventh]\n```\n'));
  const svg = page.locator('.diagram-preview svg');
  await expect(svg).toBeVisible();
  const viewport = page.locator('.diagram-preview');
  const initial = await svg.evaluate(el => el.getBoundingClientRect().width);
  await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect.poll(() => svg.evaluate(el => el.getBoundingClientRect().width)).toBeGreaterThan(initial * 1.2);
  expect(await viewport.evaluate(el => el.scrollWidth > el.clientWidth)).toBe(true);
  const beforePan = await viewport.evaluate(el => el.scrollLeft);
  const rect = (await viewport.boundingBox())!;
  await page.mouse.move(rect.x + rect.width / 2, rect.y + 50); await page.mouse.down();
  await page.mouse.move(rect.x + rect.width / 2 + 40, rect.y + 50); await page.mouse.up();
  expect(await viewport.evaluate(el => el.scrollLeft)).toBeLessThan(beforePan);
  await page.getByRole('button', { name: 'Zoom out', exact: true }).click();
  await expect.poll(() => svg.evaluate(el => el.getBoundingClientRect().width)).toBeCloseTo(initial, 0);
  await page.getByRole('button', { name: 'Reset diagram zoom to 100%', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Reset diagram zoom to 100%', exact: true })).toHaveText('100%');
  const natural = await svg.evaluate(el => el.getBoundingClientRect().width);
  await viewport.dispatchEvent('wheel', { deltaY: -100, ctrlKey: true });
  await expect.poll(() => svg.evaluate(el => el.getBoundingClientRect().width)).toBeGreaterThan(natural);
  await page.getByRole('button', { name: 'Fit diagram to width', exact: true }).click();
  await expect.poll(() => svg.evaluate(el => el.getBoundingClientRect().width)).toBeCloseTo(initial, 0);
  expect(await page.evaluate(() => window.__host.edits.length)).toBe(0);
});

test('each Mermaid diagram keeps its own zoom through source edits and invalid drafts', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.externalChange('```mermaid\nflowchart LR\n A-->B\n```\n\n```mermaid\nflowchart LR\n C-->D\n```\n'));
  const diagrams = page.locator('.code-block');
  await expect(diagrams.nth(1).locator('svg')).toBeVisible();
  await diagrams.first().getByRole('button', { name: 'Zoom in', exact: true }).click();
  await expect(diagrams.first().getByRole('button', { name: 'Reset diagram zoom to 100%', exact: true })).toHaveText('125%');
  await expect(diagrams.nth(1).getByRole('button', { name: 'Reset diagram zoom to 100%', exact: true })).toHaveText('100%');
  await diagrams.first().getByRole('button', { name: 'Edit diagram', exact: true }).click();
  const code = diagrams.first().locator('pre'); await code.click();
  await code.evaluate(element => {
    const range = document.createRange(); range.selectNodeContents(element);
    getSelection()!.removeAllRanges(); getSelection()!.addRange(range);
  });
  await page.keyboard.insertText('flowchart LR\n A-->Reviewed');
  await expect(diagrams.first().locator('svg')).toContainText('Reviewed');
  await expect(diagrams.first().getByRole('button', { name: 'Reset diagram zoom to 100%', exact: true })).toHaveText('125%');
  await code.click(); await page.keyboard.press('Home'); await page.keyboard.insertText('invalid >>>');
  await expect(diagrams.first().locator('.diagram-error')).toContainText('last valid');
  await expect(diagrams.first().getByRole('button', { name: 'Reset diagram zoom to 100%', exact: true })).toHaveText('125%');
});

test('saving during YAML composition waits for completed text', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.externalChange('---\ntitle: Initial\n---\n\n# Body\n'));
  const yaml = page.getByRole('textbox', { name: 'YAML frontmatter', exact: true });
  await yaml.click(); await page.keyboard.press('Home');
  await yaml.dispatchEvent('compositionstart'); await page.keyboard.insertText('작성');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  expect(await page.evaluate(() => window.__host.edits.length)).toBe(0);
  await yaml.dispatchEvent('compositionend');
  await expect.poll(() => page.evaluate(() => window.__host.saved)).toContain('작성');
  await expect(page.locator('#conflict')).toBeHidden();
});

test('a delimiter draft survives an external change without overwriting the file', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.externalChange('---\ntitle: Initial\n---\n\n# Body\n'));
  await page.getByRole('textbox', { name: 'YAML frontmatter', exact: true }).fill('title: Kept draft\n---\nunfinished');
  await expect(page.locator('#metadata-error')).toBeVisible();
  await page.evaluate(() => window.externalChange('# External document\n'));
  await expect(page.locator('#conflict')).toBeVisible();
  await expect(page.locator('#draft')).toContainText('Kept draft');
  await expect(page.locator('#draft')).toContainText('# Body');
  expect(await page.evaluate(() => window.__host.text)).toBe('# External document\n');
});

const findKey = process.platform === 'darwin' ? 'Meta+f' : 'Control+f';
const replaceKey = process.platform === 'darwin' ? 'Meta+Alt+f' : 'Control+h';

test('find highlights literal text, wraps in both directions and never edits the file', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.externalChange('# Test.\n\nTestX\n\n' + 'Filler paragraph.\n\n'.repeat(60) + 'test.\n'));
  await expect(page.locator('.ProseMirror h1')).toHaveText('Test.');
  await page.keyboard.press(findKey);
  const query = page.getByRole('textbox', { name: 'Find in body' });
  await expect(query).toBeFocused();
  await query.fill('Test.');
  await expect(page.locator('#find-count')).toHaveText('1 of 2');
  await expect(page.locator('.find-match')).toHaveCount(2);
  await expect(page.locator('h1 .find-current')).toBeVisible();
  await query.press('Shift+Enter');
  await expect(page.locator('#find-count')).toHaveText('2 of 2');
  await expect(page.locator('p .find-current')).toBeInViewport();
  await query.press('Enter');
  await expect(page.locator('h1 .find-current')).toBeInViewport();
  await page.getByRole('button', { name: 'Match case' }).click();
  await expect(page.locator('#find-count')).toHaveText('1 of 1');
  await query.fill('missing');
  await expect(page.locator('#find-count')).toHaveText('No results');
  await expect(page.locator('#replace-all')).toBeDisabled();
  await query.fill('Test.');
  await query.press('Escape');
  await expect(query).toBeHidden();
  await expect(page.locator('.find-match')).toHaveCount(0);
  await expect(page.locator('.ProseMirror')).toBeFocused();
  expect(await page.evaluate(() => getSelection()?.toString())).toBe('Test.');
  expect(await page.evaluate(() => window.__host.edits)).toEqual([]);
});

test('replace preserves Korean marks and link targets, replace all is one undoable edit', async ({ page }) => {
  await open(page);
  const prefix = '\uFEFF---\r\ntitle: 원본\r\n---\r\n\r\n';
  const text = prefix + '# 😀 원본\r\n\r\n**원본** [원본](./원본.md)\r\n\r\n* Keep original spelling\r\n';
  await page.evaluate(text => window.externalChange(text), text);
  await expect(page.locator('.ProseMirror h1')).toHaveText('😀 원본');
  await page.keyboard.press(replaceKey);
  await page.locator('#find-query').fill('원본');
  await expect(page.locator('#find-count')).toHaveText('1 of 3');
  const replacement = page.getByRole('textbox', { name: 'Replace with' });
  await replacement.fill('제목');
  await replacement.press('Enter');
  await expect(page.locator('.ProseMirror h1')).toHaveText('😀 제목');
  await expect(page.locator('#find-count')).toHaveText('1 of 2');
  await replacement.fill('수정');
  await page.locator('#replace-all').click();
  await expect(page.locator('#find-count')).toHaveText('No results');
  await expect(page.locator('.ProseMirror strong')).toHaveText('수정');
  await expect(page.locator('.ProseMirror a')).toHaveText('수정');
  await page.locator('#save').click();
  const first = text.replace('😀 원본', '😀 제목');
  const all = first.replace('**원본** [원본]', '**수정** [수정]');
  await expect.poll(() => page.evaluate(() => window.__host.saved)).toBe(all);
  expect(await page.evaluate(() => window.__host.edits.length)).toBe(2);
  await page.locator('#undo').click();
  await expect.poll(() => page.evaluate(() => window.__host.text)).toBe(first);
  await expect(page.locator('#find-count')).toHaveText('1 of 2');
  await page.locator('#redo').click();
  await expect.poll(() => page.evaluate(() => window.__host.text)).toBe(all);
});

test('find in a narrow pane tracks visible diagram code, tables and external changes', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 760 });
  await open(page);
  await page.getByRole('button', { name: 'Find', exact: true }).click();
  const query = page.locator('#find-query');
  await query.fill('review');
  await expect(page.locator('#find-count')).toHaveText('1 of 1');
  await page.getByRole('button', { name: 'Edit diagram' }).click();
  await expect(page.locator('#find-count')).toHaveText('1 of 3');
  await page.getByRole('button', { name: 'Hide code' }).click();
  await expect(page.locator('#find-count')).toHaveText('1 of 1');
  await query.fill('Ready');
  await expect(page.locator('td .find-current')).toHaveText('Ready');
  await page.evaluate(() => window.externalChange('Ready Ready\n'));
  await expect(page.locator('#find-count')).toHaveText('1 of 2');
  await page.locator('#replace-all').click();
  await expect.poll(() => page.evaluate(() => window.__host.text.trim())).toBe('');
  await expect(page.locator('#replace')).toBeDisabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
  await page.evaluate(() => window.externalChange('<div>Ready</div>\n'));
  await expect(query).toBeHidden();
  await expect(page.locator('#find')).toBeDisabled();
});

test('find seeds selected text and respects a pending edit conflict', async ({ page }) => {
  await open(page);
  await page.locator('.ProseMirror h1').click();
  await page.locator('.ProseMirror h1').selectText();
  await page.keyboard.press(findKey);
  await expect(page.locator('#find-query')).toHaveValue('Working notes');
  await page.locator('#find-replacement').fill('My local notes');
  // Change the host version after Replace posts the edit, before its async acknowledgment.
  const replace = page.locator('#replace');
  await replace.evaluate(button => button.addEventListener('click', () => window.externalChange('# External notes\n'), { once: true }));
  await replace.click();
  await expect(page.locator('#conflict')).toBeVisible();
  await expect(page.locator('#draft')).toContainText('My local notes');
  await expect(page.locator('#find-panel')).toBeHidden();
  await page.keyboard.press(findKey);
  await expect(page.locator('#find-panel')).toBeHidden();
  expect(await page.evaluate(() => window.__host.edits)).toEqual([]);
  expect(await page.evaluate(() => window.__host.text)).toBe('# External notes\n');
});

test('replace shortcut keeps the chosen match and treats punctuation and replacement text literally', async ({ page }) => {
  await open(page);
  await page.evaluate(() => window.externalChange('First: A+B\n\nSecond: A+B\n'));
  await expect(page.locator('.ProseMirror p').last()).toHaveText('Second: A+B');
  await page.keyboard.press(findKey);
  await page.locator('#find-query').fill('A+B');
  await page.locator('#find-next').click();
  await page.keyboard.press(replaceKey);
  await expect(page.locator('#find-count')).toHaveText('2 of 2');
  await expect(page.locator('#find-replacement')).toBeFocused();
  await page.locator('#find-replacement').fill('$1');
  await page.locator('#find-replacement').press('Enter');
  await expect.poll(() => page.evaluate(() => window.__host.text)).toBe('First: A+B\n\nSecond: $1\n');
  await expect(page.locator('#find-count')).toHaveText('1 of 1');
  await page.locator('#find-prev').click();
  await expect(page.locator('.find-current')).toHaveText('A+B');
});

test('a phrase spanning bold text is searchable without losing formatting on a no-op replace', async ({ page }) => {
  await open(page);
  await page.keyboard.press(findKey);
  await page.locator('#find-query').fill('visual Markdown');
  await expect(page.locator('#find-count')).toHaveText('1 of 1');
  await page.locator('#find-replacement').fill('visual Markdown');
  await page.locator('#replace-all').click();
  await expect(page.locator('.ProseMirror strong')).toHaveText('visual');
  expect(await page.evaluate(() => window.__host.edits)).toEqual([]);
});
