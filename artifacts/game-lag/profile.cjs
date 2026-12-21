const { chromium } = require('playwright');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');

const url = process.argv[2] || 'http://127.0.0.1:3186';
const out = process.argv[3] || '/tmp/survival-lag-profile';
const repetitions = Number(process.env.REPETITIONS || 3);
const viewport = { width: Number(process.env.VIEWPORT_WIDTH || 1280), height: Number(process.env.VIEWPORT_HEIGHT || 800) };
const deviceScaleFactor = Number(process.env.DEVICE_SCALE_FACTOR || 1);
const executablePath = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

function percentile(values, fraction) {
    const sorted = [...values].sort((a, b) => a - b);
    return Number(sorted[Math.ceil(sorted.length * fraction) - 1].toFixed(2));
}

async function main() {
    await fs.mkdir(out, { recursive: true });
    const browser = await chromium.launch({ executablePath, headless: true });
    const results = [];
    try {
        for (let run = 0; run < repetitions; run++) {
            const page = await browser.newPage({ viewport, deviceScaleFactor });
            const errors = [];
            page.on('pageerror', error => errors.push(error.message));
            page.on('console', message => {
                if (message.type() === 'error' && /THREE\.WebGLProgram|GL_INVALID/.test(message.text())) {
                    errors.push(message.text());
                }
            });
            await page.addInitScript(() => {
                let seed = 137;
                Math.random = () => {
                    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
                    return seed / 2 ** 32;
                };
            });
            await page.goto(url);
            await page.waitForFunction(() => window.__gameTestAPI, null, { polling: 100 });
            await page.evaluate(() => {
                const game = window.__gameTestAPI;
                game.cheatsEnabled = true;
                game.startNewWorld();
                game.setWeather('clear');
                game.isLocked = true;
                document.getElementById('click-lock-prompt').style.display = 'none';
            });
            const hardware = await page.evaluate(() => {
                const gl = window.__gameTestAPI.renderer.getContext();
                const debug = gl.getExtension('WEBGL_debug_renderer_info');
                return { browser: navigator.userAgent, renderer: debug && gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) };
            });
            const cdp = await page.context().newCDPSession(page);
            await cdp.send('Profiler.enable');
            await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
            for (const scenario of ['solo', 'crossings', 'capital']) {
                if (scenario === 'capital') {
                    await page.keyboard.press('t');
                    await page.locator('#chat-input').fill('/tp capital');
                    await page.keyboard.press('Enter');
                }
                await page.evaluate(scenario => {
                    const game = window.__gameTestAPI;
                    const camera = game.camera;
                    const setPosition = (x, z) => {
                        camera.position.set(x, game.getTerrainHeight(x, z) + 1.6, z);
                        game.velocity.set(0, 0, 0);
                        game.highestYSinceGrounded = camera.position.y;
                    };
                    camera.rotation.set(0, 0, 0);
                    if (scenario === 'solo') setPosition(60, 20);
                    if (scenario === 'crossings') {
                        setPosition(593, 610);
                        camera.rotation.y = -Math.PI / 4;
                    }
                    if (scenario === 'capital') {
                        // Let the guards and their effects run without ending the timed walk.
                        game.myHealth = 1000;
                        game.isLocked = true;
                        document.getElementById('click-lock-prompt').style.display = 'none';
                    }
                }, scenario);
                await page.waitForTimeout(2200);
                const traceComplete = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
                await cdp.send('Tracing.start', { categories: 'devtools.timeline,blink.user_timing,disabled-by-default-devtools.timeline.frame', transferMode: 'ReturnAsStream' });
                await cdp.send('Profiler.start');
                await page.keyboard.down('w');
                const data = await page.evaluate(async scenario => {
                    const game = window.__gameTestAPI;
                    const renderer = game.renderer;
                    const render = renderer.render;
                    const work = [];
                    const frames = [];
                    let start;
                    let previous;
                    let lastChunk;
                    const chunks = [];
                    const poses = [];
                    renderer.render = function (...args) {
                        const begin = performance.now();
                        render.apply(this, args);
                        work.push([begin, performance.now() - begin, this.info.render.calls, this.info.render.triangles]);
                    };
                    const startPosition = game.camera.position.toArray();
                    try {
                        await new Promise(resolve => {
                            function frame(now) {
                                if (start === undefined) {
                                    start = now;
                                    performance.mark('route-' + scenario + '-start');
                                }
                                const elapsed = now - start;
                                if (previous !== undefined) frames.push(now - previous);
                                previous = now;
                                const { x, y, z } = game.camera.position;
                                const chunk = [x, z].map(value => Math.floor((value + 200) / 400)).join(',');
                                if (chunk !== lastChunk) {
                                    chunks.push({ chunk, elapsed });
                                    performance.mark('chunk-' + chunk);
                                    lastChunk = chunk;
                                }
                                if (scenario === 'capital' && elapsed > 3600) {
                                    game.camera.rotation.y = -Math.min(1, (elapsed - 3600) / 1800) * 0.9;
                                }
                                if (poses.length === 0 || elapsed - poses.at(-1)[0] >= 500) poses.push([elapsed, x, y, z]);
                                if (elapsed < 7200) requestAnimationFrame(frame);
                                else resolve();
                            }
                            requestAnimationFrame(frame);
                        });
                    } finally {
                        renderer.render = render;
                        performance.mark('route-' + scenario + '-end');
                    }
                    return { frames, work, chunks, poses, startPosition, endPosition: game.camera.position.toArray(), health: game.myHealth };
                }, scenario);
                await page.keyboard.up('w');
                const { profile } = await cdp.send('Profiler.stop');
                await cdp.send('Tracing.end');
                const { stream } = await traceComplete;
                const file = await fs.open(path.join(out, run + '-' + scenario + '.trace.json'), 'w');
                try {
                    while (true) {
                        const part = await cdp.send('IO.read', { handle: stream });
                        await file.write(part.base64Encoded ? Buffer.from(part.data, 'base64') : part.data);
                        if (part.eof) break;
                    }
                } finally {
                    await file.close();
                    await cdp.send('IO.close', { handle: stream });
                }
                await fs.writeFile(path.join(out, run + '-' + scenario + '.cpuprofile'), JSON.stringify(profile));
                await fs.writeFile(path.join(out, run + '-' + scenario + '.json'), JSON.stringify(data));
                const summary = {
                    run, scenario, hardware,
                    frames: data.frames.length,
                    median: percentile(data.frames, 0.5),
                    p95: percentile(data.frames, 0.95),
                    max: percentile(data.frames, 1),
                    missed60Hz: data.frames.filter(ms => ms > 25).length,
                    long: data.frames.filter(ms => ms > 50).length,
                    renderCpuMedian: percentile(data.work.map(row => row[1]), 0.5),
                    renderCpuP95: percentile(data.work.map(row => row[1]), 0.95),
                    callsMedian: percentile(data.work.map(row => row[2]), 0.5),
                    trianglesMedian: percentile(data.work.map(row => row[3]), 0.5),
                    chunks: data.chunks,
                    start: data.startPosition,
                    end: data.endPosition,
                    health: data.health,
                };
                console.log(JSON.stringify(summary));
                results.push(summary);
                assert(data.frames.length > 10);
                assert(Math.hypot(data.endPosition[0] - data.startPosition[0], data.endPosition[2] - data.startPosition[2]) > 5);
                if (scenario === 'crossings') assert(data.chunks.length >= 3);
                if (scenario === 'capital') {
                    assert(data.health > 0, 'Finished the Capital route alive');
                    assert(data.poses.some(([time, , , z]) => time >= 1000 && time <= 3000 && z < 3955), 'Walked toward the Capital gate');
                    assert(data.endPosition[2] < 3950, 'Entered the Capital courtyard');
                }
            }
            assert.deepEqual(errors, []);
            await page.close();
        }
        await fs.writeFile(path.join(out, 'summary.json'), JSON.stringify(results, null, 2) + '\n');
    } finally {
        await browser.close();
    }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
