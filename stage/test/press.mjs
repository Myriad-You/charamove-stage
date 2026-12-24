// The console's small buttons (跳过, 暂停, 结束, 公开 / 私聊) take a press only once the pointer has settled on them
// (shell/Quick.tsx), as a hand does.
export async function press(button) {
  await button.hover()
  await button.page().waitForTimeout(300)
  await button.click()
}
