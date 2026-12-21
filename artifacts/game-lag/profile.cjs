const { chromium } = require('playwright');
const fs = require('node:fs/promises');
const path = require('node:path');
const assert = require('node:assert/strict');

const url = process.argv[2] || 'http://127.0.0.1:3186';
const out = process.argv[3] || '/tmp/survival-lag-profile';
const repetitions = Number(process.env.REPETITIONS || 3);
const scenarios = (process.env.SCENARIOS || 'solo,crossings,capital,capital-upper').split(',');
const diagnostics = process.env.DIAGNOSTICS === '1';
const viewport = { width: Number(process.env.VIEWPORT_WIDTH || 1280), height: Number(process.env.VIEWPORT_HEIGHT || 800) };
const deviceScaleFactor = Number(process.env.DEVICE_SCALE_FACTOR || 1);
const executablePath = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const upperWaypoints = [[-12.7, 18.3], [-16.3, 18.3]];
const stairLoop = [[-16.3, 21.7], [-19.7, 21.7], [-19.7, 18.3], [-16.3, 18.3]];
const landingHeights = [8.5, 14, 17.5];
for (const floor of landingHeights) {
    upperWaypoints.push(...stairLoop, [-12.7, 18.3, floor]);
    if (floor !== landingHeights.at(-1)) upperWaypoints.push(stairLoop.at(-1));
}
upperWaypoints.push([-12.7, -16], [12.7, -16]);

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
                // The harness steers directly. Browser pointer-lock events can resume the game during warm-up.
                Element.prototype.requestPointerLock = async () => {};
                Document.prototype.exitPointerLock = () => {};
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
            const cdp = diagnostics ? await page.context().newCDPSession(page) : null;
            if (cdp) {
                await cdp.send('Profiler.enable');
                await cdp.send('Profiler.setSamplingInterval', { interval: 1000 });
            }
            for (const scenario of scenarios) {
                if (scenario.startsWith('capital')) {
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
                    if (scenario.startsWith('capital')) {
                        // Warm the renderer at the starting pose. Resume guards with the input.
                        game.gameActive = false;
                        game.myHealth = 1000;
                        game.isLocked = true;
                        document.getElementById('click-lock-prompt').style.display = 'none';
                    }
                    if (scenario === 'capital') setPosition(game.CAPITAL.x, game.CAPITAL.z + 30);
                    if (scenario === 'capital-upper') {
                        camera.position.set(game.CAPITAL.x - 12.7, game.CAPITAL.baseY + 1.6, game.CAPITAL.z + 15.6);
                        game.velocity.set(0, 0, 0);
                        game.highestYSinceGrounded = camera.position.y;
                        camera.lookAt(game.CAPITAL.x - 12.7, camera.position.y - .15, game.CAPITAL.z + 18.3);
                    }
                }, scenario);
                await page.waitForTimeout(2200);
                let traceComplete;
                if (cdp) {
                    traceComplete = new Promise(resolve => cdp.once('Tracing.tracingComplete', resolve));
                    await cdp.send('Tracing.start', { categories: 'devtools.timeline,blink.user_timing,disabled-by-default-devtools.timeline.frame', transferMode: 'ReturnAsStream' });
                    await cdp.send('Profiler.start');
                }
                const data = await page.evaluate(async ({ scenario, waypoints }) => {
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
                    const landings = [];
                    let waypoint = 0;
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
                                    if (scenario.startsWith('capital')) game.gameActive = true;
                                    game.onKeyDown({ code: 'KeyW', preventDefault() {} });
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
                                if (scenario === 'capital-upper' && waypoint < waypoints.length) {
                                    const [tx, tz, floor] = waypoints[waypoint];
                                    if (Math.hypot(game.CAPITAL.x + tx - x, game.CAPITAL.z + tz - z) < .22) {
                                        if (floor !== undefined) landings.push({ floor, feet: y - 1.6, elapsed });
                                        waypoint++;
                                    }
                                    if (waypoint < waypoints.length) {
                                        const [nextX, nextZ] = waypoints[waypoint];
                                        const dx = game.CAPITAL.x + nextX - x;
                                        const dz = game.CAPITAL.z + nextZ - z;
                                        game.camera.rotation.set(-Math.atan2(Math.min(.85, Math.hypot(dx, dz) * .28), Math.hypot(dx, dz)), Math.atan2(-dx, -dz), 0);
                                    }
                                }
                                if (poses.length === 0 || elapsed - poses.at(-1)[0] >= 500) poses.push([elapsed, x, y, z]);
                                const walking = scenario === 'capital-upper'
                                    ? waypoint < waypoints.length && elapsed < 30000 : elapsed < 7200;
                                if (walking) requestAnimationFrame(frame);
                                else resolve();
                            }
                            requestAnimationFrame(frame);
                        });
                    } finally {
                        game.onKeyUp({ code: 'KeyW' });
                        renderer.render = render;
                        performance.mark('route-' + scenario + '-end');
                    }
                    return { frames, work, chunks, poses, landings, waypoint, startPosition, endPosition: game.camera.position.toArray(), health: game.myHealth };
                }, { scenario, waypoints: scenario === 'capital-upper' ? upperWaypoints : [] });
                if (cdp) {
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
                }
                await fs.writeFile(path.join(out, run + '-' + scenario + '.json'), JSON.stringify(data));
                const summary = {
                    run, scenario, hardware,
                    frames: data.frames.length,
                    median: percentile(data.frames, 0.5),
                    p95: percentile(data.frames, 0.95),
                    p99: percentile(data.frames, 0.99),
                    max: percentile(data.frames, 1),
                    missed60Hz: data.frames.filter(ms => ms > 25).length,
                    long: data.frames.filter(ms => ms > 50).length,
                    renderCpuMedian: percentile(data.work.map(row => row[1]), 0.5),
                    renderCpuP95: percentile(data.work.map(row => row[1]), 0.95),
                    callsMedian: percentile(data.work.map(row => row[2]), 0.5),
                    trianglesMedian: percentile(data.work.map(row => row[3]), 0.5),
                    chunks: data.chunks,
                    landings: data.landings,
                    waypoint: data.waypoint,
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
                    assert.deepEqual(data.startPosition, [-3480, 4.6, 3960], 'Started at the Capital gate approach');
                    assert(data.health > 0, 'Finished the Capital route alive');
                    assert(data.endPosition[2] < 3950, 'Entered the Capital courtyard');
                }
                if (scenario === 'capital-upper') {
                    assert.deepEqual(data.startPosition, [-3492.7, 4.6, 3945.6], 'Started at the west stair approach');
                    assert.equal(data.waypoint, upperWaypoints.length, 'Finished the tower and fourth-floor walk');
                    assert.deepEqual(data.landings.map(({ floor }) => floor), landingHeights);
                    for (const { floor, feet } of data.landings) assert(Math.abs(floor - feet) < .02);
                    assert(Math.abs(data.endPosition[1] - 19.1) < .02, 'Finished on the fourth floor');
                    assert(data.health > 0, 'Finished the upper route alive');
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
