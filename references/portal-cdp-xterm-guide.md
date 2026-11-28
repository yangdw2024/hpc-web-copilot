# 通用 Web 超算门户 CDP + WebShell 内核桥接协议

本指南总结适用于 **中科可控 KKVIEW / 曙光 AC Console、Open OnDemand、华为 Donau、联想 LiCO、JupyterLab Terminal** 等各类 Web 超算门户的通用直连方案，彻底替代低速、易错位的桌面截图模拟点击。

---

## 一、为什么必须用「独立配置目录」拉起 CDP 浏览器？

从 Chromium / Edge 136+ 起，浏览器出于安全限制**禁止对系统默认用户数据目录开启 `--remote-debugging-port=9222`**（加了参数也会被静默忽略）。

正确解法：
- 指定独立的 `--user-data-dir="%USERPROFILE%\.dsh\cdp-browser-profile"`（由 `scripts/launch_cdp_browser.ps1` 自动管理）；
- 与用户日常浏览器完全隔离、互不冲突；
- 登录态、Cookie 与密码持久化保留，只需首次手动登录一次高校 SSO。

---

## 二、常见 WebShell 终端内核探测与无乱序注入

Web 超算终端前端几乎全部基于 **`xterm.js`**（或少量旧版 Open OnDemand 用 `hterm`）。

### 通用 `xterm.js` 实例查找与执行模板（通过 `browser_evaluate` 运行）

```javascript
(async () => {
  // 1. 兼容 Vue 2 (__vue__.term)、Vue 3、以及挂载在 DOM/window 上的 xterm 实例
  const findTerm = () => {
    let cur = document.querySelector('.xterm');
    while (cur) {
      if (cur.__vue__ && cur.__vue__.term) return cur.__vue__.term;
      if (cur.__vueParentComponent?.proxy?.term) return cur.__vueParentComponent.proxy.term;
      if (cur._terminal) return cur._terminal;
      cur = cur.parentElement;
    }
    if (window.term && typeof window.term.paste === 'function') return window.term;
    return null;
  };

  const term = findTerm();
  if (!term) return { ok: false, error: 'xterm instance not found; inspect DOM or fallback to textarea InputEvent' };

  const readBuf = () => {
    const b = term.buffer.active;
    const lines = [];
    for (let i = 0; i < b.length; i++) {
      const l = b.getLine(i);
      if (l) lines.push(l.translateToString(true));
    }
    return lines.join('\n').trimEnd();
  };

  const marker = '__HPC_PROBE_DONE__';
  const userCmd = 'sinfo -s; squeue -u $(whoami)';
  term.paste(userCmd + '; echo ' + marker + '\n');

  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, 300));
    const txt = readBuf();
    const firstEcho = txt.indexOf('echo ' + marker);
    if (txt.includes(marker) && txt.lastIndexOf(marker) > firstEcho + 10) {
      return { ok: true, output: txt.slice(-12000) };
    }
  }
  return { ok: false, timeout: true, output: readBuf().slice(-12000) };
})()
```

### 通用注意事项
1. **避免使用桌面模拟逐字按键 `type`**：在 WebShell 中极易因输入法/异步事件导致字符错序（如 `cat ~/.bashrc` 变成 `cat /~.basrhc`）。务必用 `term.paste(...)` 或剪贴板粘贴。
2. **用完关闭临时终端标签页**：建议以 `new_tab: true` 打开 WebShell 执行只读探测，结束后 `browser_close_tab` 关闭，保持用户门户页面整洁。
3. **跨平台复制粘贴快捷键提醒**：提示用户手工在浏览器终端操作时，默认推荐 **`Ctrl + Shift + C`** / **`Ctrl + Shift + V`**（兼容无 `Insert` 键的紧凑键盘）或点击页面内置“粘贴文本”按钮。
