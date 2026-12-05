// Browser evidence uses the real scroll owner. Only synthetic fixture pages enter this helper.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as pause } from "node:timers/promises";

export async function captureRoute(page, directory, label, width) {
  const name = label.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replaceAll(" ", "-");
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map(img => img.decode().catch(() => {})));
  });
  const target = await page.$("#workspace-content");
  if (!target) {
    await page.screenshot({ path: join(directory, `${name}-${width}.jpg`), fullPage: true, quality: 72 });
    return;
  }
  const { height, full, original } = await target.evaluate(el => ({ height: el.clientHeight, full: el.scrollHeight, original: el.scrollTop }));
  const last = Math.max(0, full - height);
  let section = 1;
  for (let y = 0; ; y = Math.min(last, y + height - 32)) {
    await target.evaluate(async (el, value) => {
      el.scrollTop = value;
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }, y);
    await page.screenshot({ path: join(directory, `${name}-${width}-${section++}.jpg`), quality: 72 });
    if (y === last) break;
  }
  await target.evaluate((el, top) => { el.scrollTop = top; }, original);
  await target.dispose();
}

export async function settleOverlay(page, selector) {
  await page.$eval(selector, async el => {
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await Promise.all(el.getAnimations().map(animation => animation.finished));
  });
}

export async function motionSample(page, directory, samples, name, selector, pseudo = null) {
  const inspect = () => page.$eval(selector, (el, pseudo) => {
    const style = getComputedStyle(el, pseudo);
    return { animation: style.animationName, duration: style.animationDuration, transition: style.transitionProperty,
      transitionDuration: style.transitionDuration, easing: style.animationName === "none" ? style.transitionTimingFunction : style.animationTimingFunction };
  }, pseudo);
  const normal = await inspect();
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "reduce" }]);
  const reduced = await inspect();
  await page.emulateMediaFeatures([{ name: "prefers-reduced-motion", value: "no-preference" }]);
  assert.ok(reduced.transitionDuration.split(",").every(time => parseFloat(time) < .001), name + " reduced transition");
  assert.ok(parseFloat(reduced.duration) < .001, name + " reduced animation");
  samples[name] = { normal, reduced };
  await writeFile(join(directory, "motion.json"), JSON.stringify(samples, null, 2));
}

// Hold a real CSS animation at its midpoint, capture it, then resume native playback.
export async function temporalFrame(page, directory, selector, name) {
  const animated = await page.$eval(selector, el => {
    const anim = el.getAnimations({ subtree: true }).find(item => item.playState === "running") || el.getAnimations()[0];
    if (!anim) return false;
    anim.pause();
    anim.currentTime = Number(anim.effect.getComputedTiming().duration) / 2;
    return true;
  });
  assert.ok(animated, name + " must have a live animation");
  await page.screenshot({ path: join(directory, name + "-mid.jpg"), quality: 75 });
  await page.$eval(selector, el => el.getAnimations({ subtree: true }).forEach(anim => anim.play()));
  await pause(260);
  await page.screenshot({ path: join(directory, name + "-settled.jpg"), quality: 75 });
}
