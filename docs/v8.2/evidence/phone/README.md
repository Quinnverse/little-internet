# 390×844 手机尺寸走了一遍（发现两处重叠，都修了）

## 修之前

- **小寺底部**：「敲一下木鱼」按钮和一句说明挤进 `.place-pastimes`，那一块是绝对定位的横排、不换行、不限宽，于是按钮被拉成一个竖着排字的大椭圆，压在 Wave / Heart / Cheer 上面。说明文字也叠在表情行上。
- **屋里**：左下三张手势卡的第三张（Fold a heart）被 Boo 的对话框压住，只露出半张。

## 怎么修的

- 木鱼的说明文字从 nav 里拿出来，改成独立的 `.place-note`（深色底上的浅色一行，`pointer-events:none`），手机上直接隐藏——那时候 Boo 本来就在说话。
- `.place-pastimes` 加 `max-width` + `flex-wrap`；≤460px 时把它抬到 `bottom: 284px`，量过 `.place-do`（y 568–664）之后定的，正好在表情行上方 8px。
- 手势卡在 ≤460px 时抬到 `bottom: 196px`，让出 Boo 对话框的位置，三张都能看见。

## 验的

同一台虚拟机、`vite preview` 生产构建、viewport 390×844（DPR 2、`isMobile`、`hasTouch`）：

- `document.documentElement.scrollWidth === clientWidth === 390`，没有横向溢出；
- 量框：`.place-pastimes` y 516–560，`.place-do` y 568–664，不重叠；
- 截图 `01-home-390.png`（三张手势卡 + Boo 全可见）、`02-temple-390.png`（木鱼按钮独立一行，表情三键完整）。

## 还没做

- 只走了"进屋 → 地图 → 小寺"这条，仓库其它面板（Bag、Decorate、网站工坊）在 390 下没逐屏验收。
- 手机上地图节点、寺院里多人时的名牌位置没专门调。
