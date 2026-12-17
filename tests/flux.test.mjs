import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

let browser;
before(async () => {
  browser = await chromium.launch({ channel: 'chrome' });
});
after(async () => {
  await browser?.close();
});

async function setup(t) {
  const context = await browser.newContext({ viewport: { width: 980, height: 720 } });
  context.setDefaultTimeout(6000);
  const errors = [];
  t.after(async () => {
    await context.close();
    assert.deepEqual(errors, []);
  });
  async function open(name) {
    const page = await context.newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(new URL('../' + name + '.html', import.meta.url).href);
    return page;
  }
  const page = await open('flux-prototype');
  await page.waitForSelector('.scene.current');
  return { page, open, key: (key) => page.keyboard.press(key) };
}

// Wait for the application to render a keyboard event even while paused.
async function pixels(page, selector = '#screen') {
  return page.locator(selector).evaluate(async (canvas) => {
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const { width, height } = canvas;
    const data = canvas.getContext('2d').getImageData(0, 0, width, height).data;
    let hash = 0;
    for (let i = 0; i < data.length; i += 32)
      hash = (Math.imul(31, hash) + data[i] + 347 * data[i + 1] + 521 * data[i + 2]) | 0;
    return [width, height, hash];
  });
}

test('scenes, independent decks, held effects, layers and caption editing', async (t) => {
  const { page, key } = await setup(t);
  await key('p');
  const scenes = new Set();
  for (let i = 1; i <= 6; i++) {
    await key(String(i));
    scenes.add((await pixels(page))[2]);
  }
  assert.equal(scenes.size, 6);
  await key('1');
  const initial = await pixels(page);
  await key('w');
  await key('4');
  assert.deepEqual(await pixels(page), initial);
  await key('l');
  assert.notDeepEqual(await pixels(page), initial);
  await key('j');
  for (const k of ['a', 's', 'd', 'f', 'Space']) {
    await page.keyboard.down(k);
    assert.notDeepEqual(await pixels(page), initial, k);
    await page.keyboard.up(k);
    assert.deepEqual(await pixels(page), initial, k);
  }
  await key('Shift+2');
  assert.notDeepEqual(await pixels(page), initial);
  await key('0');
  assert.deepEqual(await pixels(page), initial);
  await key('e');
  await page.keyboard.type('asdf 123?');
  await key('Shift+Enter');
  await page.keyboard.insertText('東京');
  assert.equal(await page.locator('#copy').inputValue(), 'asdf 123?\n東京');
  await page.selectOption('#font', 'serif');
  await page.fill('#opacity', '45');
  await page.click('#applyText');
  assert.notDeepEqual(await pixels(page), initial);
  await key('x');
  assert.deepEqual(await pixels(page), initial);
  await key('e');
  assert.equal(await page.inputValue('#opacity'), '45');
  await key('Escape');
  await key('m');
  await page.waitForFunction(() => document.querySelector('#mix').valueAsNumber === 100);
});

test('independent tab attaches, mirrors only committed frames, and owns fullscreen', async (t) => {
  const { page, key, open } = await setup(t);
  const out = await open('flux-output');
  await out.setViewportSize({ width: 800, height: 450 });
  const attach = async () => {
    await key('n');
    await page.locator('#targets button').click();
    await out.waitForSelector('body.live');
    await page.waitForSelector('#routing', { state: 'hidden' });
  };
  await key('p');
  await attach();
  const frame = await pixels(page);
  assert.deepEqual(frame, await pixels(out, 'canvas'));
  await key('e');
  await page.fill('#copy', '未確定');
  assert.deepEqual(await pixels(out, 'canvas'), frame);
  await key('Enter');
  const next = await pixels(page);
  assert.notDeepEqual(next, frame);
  await out.waitForFunction((old) => {
    const canvas = document.querySelector('canvas');
    const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
    let hash = 0;
    for (let i = 0; i < data.length; i += 32)
      hash = (Math.imul(31, hash) + data[i] + 347 * data[i + 1] + 521 * data[i + 2]) | 0;
    return hash !== old;
  }, frame[2]);
  assert.deepEqual(await pixels(out, 'canvas'), next);
  await out.click('canvas');
  await page.waitForSelector('#outputMode.expanded');
  assert.equal(await page.evaluate(() => !!document.fullscreenElement), false);
  assert.equal(await out.evaluate(() => !!document.fullscreenElement), true);
  await key('Shift+n');
  await out.waitForSelector('body:not(.live)');
  await attach();
  await page.waitForSelector('#outputMode.expanded');
  await out.keyboard.press('Enter');
  await page.waitForSelector('#outputMode:not(.expanded)');
  await out.close();
  await page.waitForSelector('#endDisplay', { state: 'hidden' });
});

async function makeVideo(page, colour, mime) {
  const bytes = await page.evaluate(
    async ({ colour, mime }) => {
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 90;
      const ctx = canvas.getContext('2d'),
        stream = canvas.captureStream(24);
      const recorder = new MediaRecorder(stream, { mimeType: mime });
      const chunks = [];
      const result = new Promise((resolve, reject) => {
        recorder.ondataavailable = (e) => chunks.push(e.data);
        recorder.onstop = () => resolve(new Blob(chunks).arrayBuffer());
        recorder.onerror = reject;
      });
      recorder.start();
      for (let n = 0; n < 12; n++) {
        ctx.fillStyle = colour;
        ctx.fillRect(0, 0, 160, 90);
        ctx.fillStyle = 'white';
        ctx.fillRect(n, 0, 1, 1);
        await new Promise((resolve) => setTimeout(resolve, 45));
      }
      recorder.stop();
      stream.getTracks().forEach((track) => track.stop());
      return Array.from(new Uint8Array(await result));
    },
    { colour, mime },
  );
  return Buffer.from(bytes);
}

test('local MP4 and WebM clips mix at the selected ratio', async (t) => {
  const { page, key } = await setup(t);
  for (const [deck, colour, mime, ext] of [
    ['q', 'red', 'video/mp4;codecs=avc1.42001E', 'mp4'],
    ['w', 'blue', 'video/webm;codecs=vp8', 'webm'],
  ]) {
    const buffer = await makeVideo(page, colour, mime);
    await key(deck);
    const chooser = page.waitForEvent('filechooser');
    await key('v');
    const name = deck + '.' + ext;
    await (await chooser).setFiles({ name, mimeType: mime.split(';')[0], buffer });
    await page.waitForFunction(
      (n) => document.querySelector('.scene.current strong').textContent === n,
      name,
    );
  }
  async function sample() {
    await pixels(page);
    return page
      .locator('#screen')
      .evaluate((c) =>
        Array.from(c.getContext('2d').getImageData(c.width / 2, c.height / 2, 1, 1).data),
      );
  }
  await key('j');
  const a = await sample();
  await key('l');
  const b = await sample();
  assert.ok(a[0] > 230 && b[2] > 230);
  await key('k');
  const mix = await sample();
  assert.ok(mix.every((v, i) => Math.abs(v - (a[i] + b[i]) / 2) <= 2));
  await page.fill('#mix', '30');
  const mix30 = await sample();
  assert.ok(mix30.every((v, i) => Math.abs(v - (0.7 * a[i] + 0.3 * b[i])) <= 2));
  await key('Delete');
  assert.equal(await page.locator('.scene.movie').count(), 0);
  await key('q');
  assert.equal(await page.locator('.scene.movie').count(), 1);
});

test('React controls stay synchronized across pointer, keyboard and layout changes', async (t) => {
  const { page, key } = await setup(t);
  await page.click('#pause');
  await page.click('#deckB');
  await page.locator('.scene').nth(3).click();
  await page.click('#center');
  assert.equal(await page.inputValue('#mix'), '50');
  assert.equal(await page.textContent('#deckB strong'), 'Solar');
  await page.click('#layersButton');
  const layer = page.locator('.layerRow').first();
  await layer.locator('input').fill('38');
  assert.equal(await layer.locator('output').textContent(), '38%');
  assert.equal(await layer.locator('button').getAttribute('aria-pressed'), 'true');
  await page.click('#closeLayers');
  await key('Shift+ArrowRight');
  assert.equal(await page.textContent('#layout'), 'Rack');
  await key('Shift+ArrowRight');
  assert.equal(await page.textContent('#layout'), 'Focus');
  await key('Shift+ArrowRight');
  assert.equal(await page.textContent('#layout'), 'Console');
  assert.equal(await page.textContent('#layerCount'), '1');
  assert.equal(await page.inputValue('#mix'), '50');
  await key('0');
  assert.ok(await page.locator('#layerCount').isHidden());
  await page.click('#edit');
  await page.fill('#copy', 'FLUX 01');
  await page.click('#applyText');
  const frame = await pixels(page);
  await key('e');
  await page.fill('#copy', 'cancel this');
  await key('Escape');
  await page.waitForSelector('#editor', { state: 'detached' });
  assert.deepEqual(await pixels(page), frame);
  await key('e');
  assert.equal(await page.inputValue('#copy'), 'FLUX 01');
  await page.click('#removeText');
  assert.ok(await page.locator('#visibility').isDisabled());
  await key('/');
  await page.waitForSelector('#guide[open]');
  await key('Escape');
  await page.waitForSelector('#guide', { state: 'detached' });
  const pad = page.locator('.effect').first();
  await pad.hover();
  await page.mouse.down();
  assert.equal(await pad.getAttribute('aria-pressed'), 'true');
  await page.mouse.move(5, 5);
  await page.mouse.up();
  assert.equal(await pad.getAttribute('aria-pressed'), 'false');
  await key('q');
  assert.equal(await page.textContent('#deckA strong'), 'Drift');
});
