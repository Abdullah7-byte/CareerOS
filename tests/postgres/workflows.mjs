import assert from "node:assert/strict";
import { join } from "node:path";
import { settleOverlay } from "./visual.mjs";

export async function verifyResumeActions({ page, origin, db, who, clickButton, eventually, captures }) {
  await page.goto(origin + "/dashboard/candidate/resume");
  await clickButton("+ New resume");
  await page.type("#new-resume-name", "Temporary editing copy");
  await clickButton("Create resume", "[role=dialog] button");
  await page.waitForFunction(() => location.search.includes("resume="));
  const id = new URL(page.url()).searchParams.get("resume");
  const chooser = '#active-resume';
  const menu = 'button[aria-label^="Resume actions for "]';
  await page.setViewport({ width: 768, height: 900 });
  await page.waitForSelector(menu, { visible: true });
  const tablet = await page.evaluate(() => {
    const toolbar = document.querySelector("#resume-toolbar");
    const selector = document.querySelector("#active-resume").getBoundingClientRect();
    const menu = toolbar.querySelector('[title="Resume actions"]').getBoundingClientRect();
    const create = [...toolbar.querySelectorAll("button")].find(button => button.textContent.includes("New resume"));
    return {
      gutter: toolbar.getBoundingClientRect().left,
      rightGutter: innerWidth - menu.right,
      selectorHeight: selector.height,
      menuWidth: menu.width,
      createBelow: create.getBoundingClientRect().top >= selector.bottom,
      actionHeights: [...toolbar.querySelectorAll('a[href="#document-preview"], button')]
        .map(control => control.getBoundingClientRect().height),
    };
  });
  assert.equal(tablet.gutter, 16);
  assert.equal(tablet.rightGutter, 16);
  assert.equal(tablet.selectorHeight, 44);
  assert.equal(tablet.menuWidth, 44);
  assert.ok(tablet.createBelow && tablet.actionHeights.every(height => height >= 44));
  const stored = (await db.query("select updated_at from resumes where id=$1", [id])).rows[0];
  const date = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" });
  assert.ok((await page.$eval(chooser, el => el.selectedOptions[0].text)).endsWith("Updated " + date.format(stored.updated_at)));

  await page.locator('[aria-label="Professional summary"]').fill("Unsaved editing draft.");
  const alternate = await page.$eval(chooser, el => [...el.options].find(option => option.value !== el.value).value);
  const rejectedSwitch = new Promise(resolve => page.once("dialog", async dialog => {
    const message = dialog.message();
    await dialog.dismiss();
    resolve(message);
  }));
  await page.select(chooser, alternate);
  assert.match(await rejectedSwitch, /unsaved changes/i);
  assert.equal(await page.$eval(chooser, el => el.value), id);
  assert.equal(await page.$eval('form [role=status]', el => el.textContent), "Unsaved changes");
  await page.click(menu);
  await clickButton("Rename", '[role=menuitem]');
  await page.waitForSelector("#rename-resume-name", { visible: true });
  await settleOverlay(page, ".motion-dialog-content");
  await page.locator("#rename-resume-name").fill("Renamed editing copy");
  await clickButton("Save", "[role=dialog] button");
  await page.waitForFunction(() => document.querySelector('button[aria-label="Resume actions for Renamed editing copy"]'));
  assert.equal(await page.$eval('[aria-label="Professional summary"]', el => el.value), "Unsaved editing draft.");
  await clickButton("Save", "form button");
  await page.waitForFunction(() => document.querySelector('form [role=status]')?.textContent === 'Saved');
  assert.deepEqual((await db.query("select title,summary from resumes where id=$1", [id])).rows[0],
    {title:"Renamed editing copy",summary:"Unsaved editing draft."});
  await page.click(menu);
  await clickButton("Set as default", '[role=menuitem]');
  await eventually(async () => (await db.query("select id from resumes where profile_id=$1 and is_default", [who])).rows[0]?.id === id);
  const other = await page.$eval(chooser, el => [...el.options].find(o => o.value !== el.value).value);
  await page.select(chooser, other);
  await page.waitForFunction(expected => location.search.includes(expected), {}, other);
  await page.select(chooser, id);
  await page.waitForFunction(expected => location.search.includes(expected), {}, id);
  await page.click(menu);
  await clickButton("Delete", '[role=menuitem]');
  await page.waitForFunction(() => document.activeElement?.textContent === "Cancel");
  await page.keyboard.press("Escape");
  await page.waitForFunction(() => document.activeElement?.getAttribute("aria-label")?.startsWith("Resume actions for"));
  await page.click(menu);
  await clickButton("Delete", '[role=menuitem]');
  await clickButton("Delete resume", '[role=dialog] button');
  await eventually(async () => !(await db.query("select 1 from resumes where id=$1", [id])).rowCount);
  await page.waitForFunction(deleted => !location.search.includes(deleted), {}, id);
  await page.setViewport({width:320,height:640});
  await page.click(menu);
  await settleOverlay(page, '[role="menu"]');
  const bounds = await page.$eval('[role=menu]', el => el.getBoundingClientRect().toJSON());
  assert.ok(bounds.left >= 0 && bounds.right <= 320);
  await page.screenshot({path:join(captures,"resume-actions-320.jpg"),quality:75});
  await page.keyboard.press("Escape");
  console.log("PASS rename with unsaved data, save, set default, switch, cancel/delete and 320px menu");
}

export async function registerEmployer({page,origin,api,clickButton,inbox,eventually,login}) {
  const before = inbox.messages.length;
  await page.goto(origin + "/register");
  await clickButton("Employer\nHire talent", "button[aria-pressed]");
  await page.type("#email", "new-employer@careeros.example");
  await page.type("#password", "Synthetic-Test-Password-42");
  await page.type("#confirm-password", "Synthetic-Test-Password-42");
  await page.click('button[type=submit]');
  await page.waitForFunction(() => document.body?.innerText.includes("Check your email"));
  await eventually(() => inbox.messages.length > before);
  const mail = inbox.messages.at(-1).replace(/=\n/g,"").replaceAll("=3D","=").replaceAll("&amp;","&");
  const link = new URL(mail.match(/href="([^"]+)"/i)[1]);
  assert.equal(link.origin, api);
  await page.goto(link.href);
  await page.waitForFunction(() => document.body?.innerText.includes("Email confirmed."));
  await login("new-employer", "/dashboard/employer");
  await page.waitForFunction(() => document.body?.innerText.includes("Post your first job"));
  await page.goto(origin + "/dashboard");
  await page.waitForFunction(() => location.pathname === "/dashboard/employer");
  console.log("PASS employer registration, email confirmation, role redirect and empty workspace");
}
