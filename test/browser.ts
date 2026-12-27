/** Chrome or Edge without a window, where there is one: opens a page and asks it things. */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const { version } = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
export const browser = [process.env.CHROME ?? '', 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome', '/usr/bin/chromium', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'].find((f) => f && fs.existsSync(f));

/** How many times longer to wait on a computer that is shared or slow: what is right there never waits, and what is slow gets there instead of failing. */
export const patience = process.env.CI ? 4 : process.env.DESKPILOT_SLOW ? 3 : 1;
/** `first` runs before the page does. How the screen is divided counts as already seen; without "screen" in `localStorage`, it is asked. Nor is the tutorial given, unless `taught` is taken away. */
/** DESKPILOT_FONT=Verdana looks at everything with another letter: each system has its own, some much wider. */
const font = process.env.DESKPILOT_FONT;
export async function openPage(first: string, scale = 1) {
  if (font) first += `;addEventListener('DOMContentLoaded',()=>document.head.insertAdjacentHTML('beforeend','<style>*{font-family:${font}!important}</style>'))`;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'phonedeck-page-'));
  const child = spawn(browser!, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--disable-gpu', ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore' });
  const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
  const stop = async () => {
    const gone = new Promise((r) => child.once('exit', r));
    child.kill();
    await Promise.race([gone, wait(5000)]);
    try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the browser may still hold it */ }
  };
  try {
    let port = '';
    for (let i = 0; i < 120 * patience && !port; i++) { await wait(250); try { port = fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').split('\n')[0]; } catch { /* not yet */ } }
    const tabs = await (await fetch(`http://127.0.0.1:${port}/json`)).json() as { type: string; webSocketDebuggerUrl: string }[];
    const ws = new WebSocket(tabs.find((t) => t.type === 'page')!.webSocketDebuggerUrl);
    await new Promise((r) => (ws.onopen = r));
    const asked = new Map<number, (r: any) => void>(), errors: string[] = [];
    let n = 0;
    ws.onmessage = (m) => {
      const d = JSON.parse(String(m.data));
      if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description ?? d.params.exceptionDetails.text);
      asked.get(d.id)?.(d.result); asked.delete(d.id);
    };
    const cdp = (method: string, params = {}) => new Promise<any>((r) => { asked.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
    await cdp('Page.enable'); await cdp('Runtime.enable');
    await cdp('Page.addScriptToEvaluateOnNewDocument', { source: `try{localStorage.screen??='{"long":0,"short":0,"size":"normal","asked":true}';localStorage.taught??='${version}'}catch{};${first}` });
    // DESKPILOT_SLOW=8 looks as a computer eight times slower would.
    if (process.env.DESKPILOT_SLOW) await cdp('Emulation.setCPUThrottlingRate', { rate: Number(process.env.DESKPILOT_SLOW) });
    return {
      wait, stop, errors, cdp,
      size: (width: number, height: number) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: true }),
      open: (url: string) => cdp('Page.navigate', { url }),
      async run<R>(expression: string): Promise<R> {
        const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
        return r.result.value;
      },
      /** A finger on the glass: 'touchStart', 'touchMove' or 'touchEnd'. */
      touch: (type: string, x = 0, y = 0) => cdp('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] }),
      picture: async () => Buffer.from((await cdp('Page.captureScreenshot', { format: 'png' })).data, 'base64'),
    };
  } catch (e) { await stop(); throw e; }
}
