# 番茄钟

## Sub-features

- 三档位 `launch` 3·10·3 / `cruise` 5·25·5（默认）/ `deep` 10·45·10，`#btn-preset` 单按钮循环，不平铺。
- 三阶段 `warmup` / `focus` / `rest` 独立点选，不自动连播。
- 开始 / 暂停 / 重置：`#btn-timer-toggle`、`#btn-timer-reset`，键盘 `Space` 与 `R`。
- 绑定待办：待办行 `[data-action="bind-task"]`，绑定后显示在 `#pomo-bound`。
- 归零即记录：仅 `focus` 阶段自然归零时写入 `pomodoro.sessions`，绑定任务 `pomodoroCount + 1`。
- 今日统计 `#pomo-today-stat`；页面标题同步为 `MM:SS 专注 · focus-ledger`。
- 最后 30 秒两段式数字动效（Issue #8，仅 `focus` + 运行中 + motion 开启）：`30–11s` 仅变化数字位轻弹（`.timer-slot.is-timer-bouncing`，0.32s）；`10–1s` 整体心跳（`#timer-display.is-timer-pulsing`，0.38s）+ 强调色 `#timer-display.is-timer-final` + 光晕。
- 沉浸全屏 `#btn-immersive-enter` / `Esc` 或 `#btn-immersive-exit` 退出；`html[data-immersive="true"]` 为沉浸态根标记。
- 沉浸配乐（Issue #12）：7 套主题（`fire`/`danxia`/`desert`/`forest`/`mist`/`deepblue`/`lavender`）各自循环编曲；默认开启 `settings.musicEnabled === true`；仅「沉浸全屏 + 计时运行中 + 配乐开启」自动播放，普通视图不播；支持 `#btn-music-immersive` 与设置页 `#toggle-music` 静音切换、切主题交叉淡变、切明暗不重启，暂停/重置/完成/退出/关闭页面淡出停止。

## How to get to it (user POV)

左上「番茄钟」卡片。点档位按钮换节奏，点「预热/专注/休息」选阶段，点「开始」进倒计时；要记进某个待办，先在左下待办点该行的 `▶` 绑定，再开始专注。

## Driving it with Playwright MCP

基础流程：

1. `browser_navigate` → `http://127.0.0.1:4173/`
2. `localStorage.clear()` + 重载，保证从默认 25:00 起。
3. 开始：`browser_click({ target: "#btn-timer-toggle" })`。
   断言 `#timer-status` 变成 `专注 · 进行中`、按钮变「暂停」，`document.title` 匹配 `^\d{2}:\d{2} 专注 · focus-ledger$`，持久化里 `pomodoro.status === "running"` 且 `endAt` 是未来时间戳。
4. 暂停 / 重置：再点一次 `#btn-timer-toggle` 断言 `status === "paused"`；点 `#btn-timer-reset` 断言 `status === "idle"`、`remainingMs` 回到档位时长。

归零要等 10 分钟以上，用"拨时钟"跑完真实结算路径（`init()` → `finish()` → `recordFocusSession()`）：

```js
() => {
  const k = Object.keys(localStorage)[0];
  const s = JSON.parse(localStorage.getItem(k));
  s.pomodoro.status = 'running';
  s.pomodoro.endAt = Date.now() + 3000;
  s.pomodoro.remainingMs = 3000;
  localStorage.setItem(k, JSON.stringify(s));
  return s.pomodoro;
}
```

然后 `browser_navigate` 重载，等 3–5 秒（`browser_evaluate` 里 `await new Promise(r => setTimeout(r, 4000))`），断言：

- `pomodoro.status === "finished"`，`sessions.length` 加 1，记录里 `preset` / `phase` 与档位一致；
- 绑定的任务 `pomodoroCount` 加 1；
- `#timer-status` 与 `#pomo-today-stat` 反映新记录。

### Issue #8：最后 30 秒两段式数字动效

前置：干净状态，`focus` 阶段、`running` 中，且未开启 `prefers-reduced-motion: reduce`、设置里「圆环动态场景」开启（`ringAnimationEnabled === true`）。计时权威值是 `endAt`，用"拨时钟"把剩余时间拨到窗口边界再重载，走真实 `startLoop()` → `syncDisplay()` 路径，不要直接调用内部函数。

1. 先点一次 `#btn-timer-toggle` 让状态落盘，再拨时钟到 `endAt = Date.now() + 33500` 并重载（显示约 `00:34`）。重载后在页面内轮询直到出现 `is-timer-bouncing`（跨入 `00:30` 时触发，最多等 6s）：
   - 断言 `#timer-display` 无 `is-timer-final`、无 `is-timer-pulsing`；
   - 仅发生变化的数字槽带 `is-timer-bouncing`（`31→30` 只有个位槽，`20→19` 十位与个位同时带），其余槽与 `:` 不带；约 350ms 后 `animationend` 清除；
   - 文字保持默认色（计算色不等于 `--accent` 探针色）。
2. 拨时钟到 `endAt = Date.now() + 13500` 并重载（显示约 `00:14`），在页面内轮询直到出现 `is-timer-pulsing`（跨入 `00:10` 时触发，最多等 6s）：
   - 断言 `#timer-display` 同时带 `is-timer-pulsing` 与 `is-timer-final`，且不再带任何 `.timer-slot.is-timer-bouncing`；
   - 计算样式 `animationName === "timer-heartbeat"`、`color` 等于 `--accent` 探针计算色，`#timer-display::after` 的 `opacity > 0`；
   - 约 450ms 后 `is-timer-pulsing` 被 `animationend` 移除；`is-timer-final` 在后续整秒仍在 `00:10`–`00:01` 区间时保留（自然归零进入 `finished` 后移除）。
3. 边界与停止条件：
   - 切到 `warmup` 或 `rest` 运行，拨到 11s 与 5s，断言无 `is-timer-bouncing` / `is-timer-pulsing` / `is-timer-final`；
   - 在 `00:08` 左右点 `#btn-timer-toggle` 暂停、点 `#btn-timer-reset` 重置，断言立即清除 `is-timer-bouncing` / `is-timer-pulsing` / `is-timer-final` 且颜色回到默认；
   - 自然归零进入 `finished` 后断言 `#timer-display` 显示 `00:00`，无上述动效类、颜色恢复默认。
4. 降级：先 `browser_evaluate` 用 `matchMedia('(prefers-reduced-motion: reduce)').matches` 确认未降级；再通过 Playwright `emulateMedia({ reducedMotion: 'reduce' })`（或设置里点 `#toggle-animation` 关掉「圆环动态场景」）后重拨到 11s 与 5s：
   - 断言无 `is-timer-bouncing`、无 `is-timer-pulsing`，`animationName === "none"`；
   - `10–1s` 仍保留 `#timer-display.is-timer-final`（文字高亮为 `--accent`），`::after` 光晕 `display: none`；`30–11s` 保持默认色、无任何动效类。

```js
// 重载后轮询：mode="bounce" 等 30–11s 数字槽轻弹；mode="pulse" 等 10–1s 心跳
async (mode) => {
  const display = document.getElementById('timer-display');
  const digits = Array.from(display.querySelectorAll('.timer-digit'));
  const probe = document.createElement('span');
  probe.style.color = 'var(--accent)';
  document.body.appendChild(probe);
  const accent = getComputedStyle(probe).color;
  probe.remove();
  const start = performance.now();
  while (performance.now() - start < 6000) {
    const bouncing = digits.map((el, i) => el.classList.contains('is-timer-bouncing') ? i : -1).filter(i => i >= 0);
    const pulsing = display.classList.contains('is-timer-pulsing');
    const hit = mode === 'pulse' ? pulsing : bouncing.length > 0;
    if (hit) {
      return {
        text: display.textContent.replace(/\s+/g, ''),
        bouncing, pulsing,
        final: display.classList.contains('is-timer-final'),
        color: getComputedStyle(display).color,
        accent
      };
    }
    await new Promise(r => setTimeout(r, 16));
  }
  return { timeout: true };
}
```

```js
// 拨到剩余 ms 后重载（先确保已有状态：点过开始/暂停或做过交互）
() => {
  const k = Object.keys(localStorage)[0];
  const s = JSON.parse(localStorage.getItem(k));
  s.pomodoro.phase = 'focus';
  s.pomodoro.status = 'running';
  s.pomodoro.endAt = Date.now() + 11500;
  s.pomodoro.remainingMs = 11500;
  localStorage.setItem(k, JSON.stringify(s));
  return s.pomodoro;
}
```

### Issue #12：沉浸专注 7 主题循环配乐

前置：干净状态；用 `browser_click` 等真实手势触发 `unlock()`，否则 `AudioContext` 处于 `suspended`，`getMusicState()` 可能仍为 `playing: false`。每次断言前等 0.8–1.2s 让淡入/交叉淡变落定。

1. 普通视图不播：点 `#btn-timer-toggle` 开始计时，等 1.5s，断言 `FocusSound.getMusicState().playing === false`；此时 `#btn-music-immersive` 不可见。
2. 沉浸 + 运行自动起播：点 `#btn-immersive-enter` 进入沉浸（`html[data-immersive="true"]`），等 1.2s，断言 `FocusSound.getMusicState()` 为 `{ playing: true, theme: "fire" }`（默认主题 `fire`），`#btn-music-immersive` 可见且 `aria-pressed="true"`。
3. 沉浸但未运行不播：先按 `Escape` 退出沉浸，点 `#btn-timer-reset` 重置为 `idle`（断言 `playing === false`），再点 `#btn-immersive-enter` 进入沉浸并切一次主题，断言 `playing === false`（未运行不起播）。
4. 静音切换与设置同步：重新开始计时并进入沉浸，等起播后点 `#btn-music-immersive`，断言 `playing === false`、`aria-pressed="false"`、按钮带 `.is-muted`、`aria-label="开启沉浸配乐"`、持久化 `settings.musicEnabled === false`。按 `Escape` 退出沉浸（沉浸态下 `.topbar` 隐藏，`#btn-settings` 不可点），打开 `#btn-settings` 断言 `#toggle-music` 的 `aria-checked === "false"` 且 `#toggle-sound` 仍为 `"true"`；关闭设置后重新进入沉浸，点 `#btn-music-immersive` 恢复 `playing === true`、`aria-pressed="true"`、`musicEnabled === true`。
5. 切主题换曲交叉淡变：运行中依次点 `#btn-palette-immersive`，断言 `getMusicState().theme` 依次变为 `danxia → desert → forest → mist → deepblue → lavender → fire`；每次切换后 `playing === true` 且 `theme` 与新主题一致，无叠轨（`getMusicState()` 只返回单轨）。
6. 切明暗不重启：记录 `getMusicState()` 后点 `#btn-theme-immersive`，断言 `ui.theme` 翻转但 `getMusicState()` 的 `playing` 与 `theme` 都不变（不换曲、不重新淡入）。
7. 停播条件逐项断言 `playing === false`：
   - 暂停：沉浸态下 `.pomo-controls` 隐藏，点圆环 `#card-pomodoro .ring-stage` 或按 `Space` 暂停，等 0.5s；
   - 重置：继续起播后按 `Escape` 退出沉浸，点 `#btn-timer-reset`，等 0.5s；
   - 完成：拨时钟到 `endAt = Date.now() + 6000` 并重载为 `running`，立即进入沉浸并等约 1.2s 确认起播，再等约 5s，断言 `#timer-status` 含 `已完成` 且 `playing === false`（`finish()` 先停配乐再播结束提示音）；
   - 退出：重新起播后按 `Escape`（或点 `#btn-immersive-exit`），断言 `html[data-immersive="true"]` 消失且 `playing === false`；
   - 关闭页面：`pagehide` 触发 `stopMusic({ fadeOutSec: 0.05 })`，用 `browser_evaluate` 派发 `pagehide` 后断言 `playing === false`。
8. 全阶段一致：把 `pomodoro.phase` 分别设为 `warmup` / `focus` / `rest` 且 `running`，写回 `localStorage` 后重载（普通视图），再进入沉浸，均断言 `playing === true` 且 `theme` 等于当前 `ui.palette`。
9. 旧数据兼容：在无 `musicEnabled` 字段的 `localStorage` 状态上重载，断言归一化后 `settings.musicEnabled === true`（打开 `#btn-settings` 后 `#toggle-music` 的 `aria-checked === "true"`）。

## Gotchas

- 只有 `focus` 归零才记入 `sessions`；预热和休息归零不记，别把它当 bug。
- 新开页面 `localStorage` 是空的，第一次交互后才写盘 —— 拨时钟前必须先点一次「开始」或做别的操作，否则没有可改的 state。
- 记录里的时长取档位标称值（`PRESETS[preset].focus`），不是实际经过时间。
- 切档位或切阶段会静默重置当前计时并清空 `remainingMs`，这是产品设计。
- 计时权威值是 `endAt`，`remainingMs` 只是派生缓存；运行中不逐秒写盘。所以"快进"是改 `endAt` 再重载，走的是真实恢复与结算路径，不是伪造结果。
- `prefers-reduced-motion` 或设置里关掉「圆环动态场景」时动效不跑，别断言动画帧；`10–1s` 的 `is-timer-final` 文字高亮仍保留，只有光晕（`::after`）与位移/缩放被禁用。
- 最后 30 秒动效只在 `focus` + `running` + 整秒递减时触发；`syncDisplay(true)`（重载/暂停/重置/切配置）走 `force` 分支，不会补播动画，拨时钟后要等真实跨秒。
- `20→19` 这类跨十位的整秒会有两个数字槽同时带 `is-timer-bouncing`，不要断言永远只有一位。
- 页面标题每秒刷新，断言用正则，不要比对精确秒数。
- 配乐不是提示音：配乐仅在「沉浸 + 运行中 + `musicEnabled`」播放，普通视图开始计时只响 `playStart`，别断言有配乐；反之关闭 `soundEnabled` 不影响配乐。
- 配乐需要用户手势解锁；不能用听觉验证 —— 断言 `typeof window.FocusSound?.getMusicState === 'function'`、`getMusicState()` 的 `{ playing, theme }`，并检查 `browser_console_messages` 除 `favicon.ico` 404 外无报错。`FocusSound` 只暴露 `unlock` / `playStart` / `playFinish` / `startMusic` / `switchMusic` / `stopMusic` / `getMusicState`，不要断言未暴露的内部方法。
