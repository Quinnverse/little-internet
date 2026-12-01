# 院子里的四件事，两件先做深了

## 钓鱼：原来没有"钓"，只有等一个随机数

旧版按一次抛竿，3.4 秒后随便给一句结果——不管你在不在看。现在：

- 抛竿后有 1.8–4.4 秒的等待，浮标只是慢慢晃；
- 某一刻它会**沉下去一次，只持续 1.15 秒**（`.fw-float.is-nibbling`，下沉 9px、压扁一点）；
- 这一秒内按「收线」才拿得到东西；提前按 = "拽早了，钩子出了水面，什么都没带上来"；没按 = "你晚了一步"；
- 拿上来的东西有四句轮换，末尾记一句「今天从水里上来 N 样东西，都放回原处了」——不放进任何收藏，水池不产资源。

**验的**：真实运行 1280×720，先进院子再点 Fish。第一次抛竿 0.9 秒就收线 → 状态文字 "Too early. The hook came out of the water with nothing on it."；第二次脚本每 150ms 读 `[data-phase]`，等到 `nibble` 立刻点收线 → "a piece of moonlight that sank and came back up"，下面的计数变成 "1 thing came up today, all put back."。

## 棋：对手的棋子原来每一步都在乱跳

旧渲染是 `theirs = (i + moves.length) % 7 === 0`——每次你落子，对方所有棋子的位置都变一次，看起来像对手记不住自己刚下在哪。现在两边的子都存进 localStorage（`li-chess:board` / `li-chess:them`），对方按"中间优先、再四角"的顺序占一格，落下去就不动了。

**验的**：连着下两手，读 localStorage：
- 第一手后 `me:[6] them:[12]`
- 第二手后 `me:[6,13] them:[12,8]` —— **12 号那颗子留在原地**，只多了一颗 8。

## 没动

- 琴还是七根弦、各响一声，没有曲调记忆。
- 茶还是"注水 → 3.2 秒 → 好了"，没有真正的时间流逝。
- 四件事都还没有任何"明天再来"的钩子。

## 它记得上一次（后加的）

关掉再打开同一件事，上面会多一行斜体的「上次：……」。钓鱼会记住你上次钓上来什么，或者"浮标沉下去过一次，我没赶上"。存在 `li-pastime:<id>`，只在这台设备上，不进项目、不上传。

验的：钓到 "a piece of glass worn round by the water" → 关掉表 → 重新点 Fish → 顶部出现 `Last time: a piece of glass worn round by the water`（截图 `05-last-time.png`）。

## 琴：记住你刚弹的那几个音

七根弦各响一声之外，现在会把你最近拨的 8 个音记下来（`li-qin:phrase`），拨到 3 个以上就出现「再听一遍刚才那几个音」，它按 420ms 一个音重放，并且**让那根弦亮一下**（`.qin-string.is-sounding`）。

验的：连拨 Do / Mi / La / Fa → 状态显示 `Do · Mi · La · Fa`，重放按钮出现，点下去采样到 `.is-sounding` 有一根弦在亮。

## 茶：真的按一壶水的时间走

旧版 3.2 秒就"好了"。现在把注水时刻写进 `li-tea:start`，**离开院子再回来也不会重来**：

- 0:00–0:45 水在响（heating）
- 0:45–1:45 茶好了（ready），点「喝一口」结束
- 超过 1:45 茶凉了（stewed），只能倒掉重煮

验的：把 `li-tea:start` 设成 60 秒前 → 打开显示 `data-step="ready"`、"Tea is ready at 1:01. Leave it longer and it goes cold."；设成 130 秒前 → `data-step="stewed"`、"The tea went cold (2:11)."。
