#!/usr/bin/env node
// Makes a narrated video from script.json and video.html. Usage: references/video.md.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const CACHE = process.env.EXPLAIN_CHANGE_CACHE ?? join(homedir(), '.cache', 'explain-change');
const WINDOWS = process.platform === 'win32';
const PYTHON = join(CACHE, 'venv', ...(WINDOWS ? ['Scripts', 'python.exe'] : ['bin', 'python']));
const FPS = 25;
const LEAD = 0.5;
const GAP = 0.32;

class Failure extends Error {}

function run(command, args, options = {}) {
  const done = spawnSync(command, args, { encoding: 'utf8', maxBuffer: 1 << 28, ...options });
  if (done.error) throw new Failure(`${command}: ${done.error.message}`);
  if (done.status !== 0) throw new Failure(`${command} failed:\n${(done.stderr ?? '').slice(-2000)}`);
  return done.stdout;
}

/** When each line starts and ends, from how long the voice takes to say it. */
export function timeline(lines, durations) {
  let at = LEAD;
  const timed = lines.map((line, i) => {
    const start = at;
    const end = start + durations[i];
    at = end + (line.gap ?? GAP);
    return { id: line.id, text: line.text, start, end };
  });
  return { timed, total: at };
}

/** The script, or a Failure that names the first line that cannot be used. */
export function checkScript(script) {
  if (!Array.isArray(script.lines) || script.lines.length === 0) throw new Failure('script.json has no lines');
  const seen = new Set();
  for (const line of script.lines) {
    if (!/^[a-z]\d+$/.test(line.id ?? '')) throw new Failure(`line id "${line.id}" is not a letter and a number`);
    if (seen.has(line.id)) throw new Failure(`line id "${line.id}" is there twice`);
    if (!line.text?.trim()) throw new Failure(`line "${line.id}" has no text`);
    seen.add(line.id);
  }
  return script;
}

/** The format and the samples of a PCM WAV file. */
export function readWav(buffer) {
  let format;
  for (let at = 12; at + 8 <= buffer.length; ) {
    const id = buffer.toString('latin1', at, at + 4);
    const size = buffer.readUInt32LE(at + 4);
    if (id === 'fmt ') format = { channels: buffer.readUInt16LE(at + 10), rate: buffer.readUInt32LE(at + 12), bits: buffer.readUInt16LE(at + 22) };
    if (id === 'data') return { ...format, samples: buffer.subarray(at + 8, at + 8 + size) };
    at += 8 + size + (size % 2);
  }
  throw new Failure('a WAV file has no samples');
}

/** A mono 16-bit WAV file. */
export function writeWav(rate, samples) {
  const head = Buffer.alloc(44);
  head.write('RIFF', 0);
  head.writeUInt32LE(36 + samples.length, 4);
  head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16);
  head.writeUInt16LE(1, 20);
  head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24);
  head.writeUInt32LE(rate * 2, 28);
  head.writeUInt16LE(2, 32);
  head.writeUInt16LE(16, 34);
  head.write('data', 36);
  head.writeUInt32LE(samples.length, 40);
  return Buffer.concat([head, samples]);
}

function findPlaywright() {
  for (const root of [process.cwd(), CACHE]) {
    const load = createRequire(join(root, 'package.json'));
    for (const name of ['playwright', '@playwright/test']) {
      try {
        return load(name);
      } catch {}
    }
  }
  return null;
}

function setup() {
  mkdirSync(CACHE, { recursive: true });
  if (!existsSync(PYTHON)) run(WINDOWS ? 'python' : 'python3', ['-m', 'venv', join(CACHE, 'venv')]);
  run(PYTHON, ['-m', 'pip', 'install', '--quiet', 'piper-tts', 'imageio-ffmpeg']);
  if (!findPlaywright()) {
    writeFileSync(join(CACHE, 'package.json'), '{"private":true}\n');
    run('npm', ['install', '--silent', 'playwright'], { cwd: CACHE, shell: WINDOWS });
    run('npx', ['playwright', 'install', 'chromium'], { cwd: CACHE, shell: WINDOWS });
  }
  console.log(`ready: ${CACHE}`);
}

function needSetup() {
  if (!existsSync(PYTHON)) throw new Failure('run the command "setup" first');
}

function voice(folder) {
  needSetup();
  const script = checkScript(JSON.parse(readFileSync(join(folder, 'script.json'), 'utf8')));
  const parts = mkdtempSync(join(tmpdir(), 'explain-change-'));
  try {
    run(PYTHON, [fileURLToPath(new URL('speak.py', import.meta.url)), parts], {
      input: JSON.stringify({ voice: script.voice ?? 'en_US-ryan-high', cache: CACHE, lines: script.lines.map((line) => line.say ?? line.text) }),
    });
    const spoken = script.lines.map((_, i) => readWav(readFileSync(join(parts, `${String(i).padStart(3, '0')}.wav`))));
    const { rate } = spoken[0];
    const { timed, total } = timeline(script.lines, spoken.map(({ samples }) => samples.length / 2 / rate));
    const audio = Buffer.alloc(Math.ceil(total * rate) * 2);
    timed.forEach(({ start }, i) => spoken[i].samples.copy(audio, Math.round(start * rate) * 2));
    writeFileSync(join(folder, 'voice.wav'), writeWav(rate, audio));
    writeFileSync(join(folder, 'timing.js'), `window.TIMING = ${JSON.stringify(timed)};\nwindow.TOTAL = ${total};\n`);
    for (const { id, start, end, text } of timed) console.log(`${id}  ${start.toFixed(1)}-${end.toFixed(1)}  ${text}`);
    console.log(`total ${total.toFixed(1)} s`);
    if (total > 120) console.log('NOTE: longer than 120 s; cut an idea');
  } finally {
    rmSync(parts, { recursive: true, force: true });
  }
}

async function open(folder) {
  if (!existsSync(join(folder, 'timing.js'))) throw new Failure('run the command "voice" first');
  const playwright = findPlaywright();
  if (!playwright) throw new Failure('no Playwright here; run the command "setup"');
  const browser = await playwright.chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(pathToFileURL(join(folder, 'video.html')).href);
  await page.evaluate(() => document.fonts.ready);
  if (errors.length > 0) {
    await browser.close();
    throw new Failure(`video.html: ${errors.join('; ')}`);
  }
  return { browser, page };
}

async function frames(folder, times) {
  if (times.length === 0 || times.some(Number.isNaN)) throw new Failure('give the times in seconds');
  const { browser, page } = await open(folder);
  for (const time of times) {
    await page.evaluate((t) => window.render(t), time);
    const path = join(folder, `frame-${time}.png`);
    await page.screenshot({ path });
    console.log(path);
  }
  await browser.close();
}

async function render(folder) {
  needSetup();
  const ffmpeg = run(PYTHON, ['-c', 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())']).trim();
  const { browser, page } = await open(folder);
  const total = await page.evaluate(() => window.TOTAL);
  const video = join(folder, 'explainer.mp4');
  const encoder = spawn(ffmpeg, [
    ...['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(FPS), '-i', '-'],
    ...['-i', join(folder, 'voice.wav'), '-vf', 'scale=out_range=tv,format=yuv420p'],
    ...['-c:v', 'libx264', '-crf', '21', '-c:a', 'aac', '-b:a', '112k', '-movflags', '+faststart', '-shortest', video],
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const closed = new Promise((done, fail) => encoder.on('close', done).on('error', fail));
  encoder.stdin.on('error', () => {});
  for (let i = 0; i < Math.floor(total * FPS) && encoder.exitCode === null; i++) {
    await page.evaluate((t) => window.render(t), i / FPS);
    const picture = await page.screenshot({ type: 'jpeg', quality: 94 });
    if (!encoder.stdin.write(picture)) await Promise.race([new Promise((r) => encoder.stdin.once('drain', r)), closed]);
  }
  encoder.stdin.end();
  const status = await closed;
  if (status !== 0) throw new Failure(`the encoder stopped with ${status}`);
  const poster = await page.evaluate(() => {
    const cue = document.querySelector('[data-poster]')?.dataset.poster;
    return cue ? Number(cue) : window.TOTAL / 3;
  });
  await page.evaluate((t) => window.render(t), poster);
  await page.screenshot({ path: join(folder, 'poster.jpg'), type: 'jpeg', quality: 88 });
  await browser.close();
  console.log(`${video} (${total.toFixed(0)} s)`);
}

const [command, folder, ...rest] = process.argv.slice(2);
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    if (command === 'setup') setup();
    else if (!folder || !['voice', 'frames', 'render'].includes(command)) throw new Failure('usage: video.mjs setup | voice <folder> | frames <folder> <seconds>... | render <folder>');
    else if (command === 'voice') voice(resolve(folder));
    else if (command === 'frames') await frames(resolve(folder), rest.map(Number));
    else await render(resolve(folder));
  } catch (error) {
    console.error(error instanceof Failure ? `ERROR: ${error.message}` : error);
    process.exitCode = 1;
  }
}
