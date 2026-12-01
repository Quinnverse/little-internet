# 整片：用带 server 的版本重录

## 这一版到底在录什么

一条连续镜头，1280×720，61.6 MB WebM。两个人在两个独立的 Chromium 实例里，不是两个标签页：

1. **到场**：门口留名字，进屋（Boo 在门口说 Welcome home）。
2. **看屋子**：轻轻转一点视角再转回来，不把镜头甩到空墙上。
3. **雾镜写字**：点「Write on the fog」，在玻璃上画一道弧，点「Keep the writing」→ "Kept in your private album"。
4. **院子**：从地图进灯笼花园，左上角是 **"2 here"**，场景里能看到另一个人的名牌（Guest XQCI）。
5. **小寺**：两个人都进寺，各敲木鱼，下面那行是 **"4 knocks in this hall, yours and anyone else's."** —— 计数是两个人共享的。

关键帧：`01-home.png`（进屋）、`02-room.png`（转过一点）、`04-fog.png`（画完）、`05-kept.png`（留住）、`06-garden-two.png`（2 here）、`07-garden-walk.png`（往里走）、`08-temple-two.png`（2 here + 共享木鱼）。

## 怎么跑起来的（这一版和以前不一样的地方）

以前"带 server 的版本"是 `PORT=8787 APP_DIR=dist node server/index.ts` 直接开页面，但在 SwiftShader + 录屏下，首屏的 `.arrival-plate` 会长时间停在降级文案 "The little house could not be drawn on this device, but you can still go in."，录制脚本等不到名字输入框；同一份 `dist` 用 `vite preview` 打开是正常的。

这版改成：**生产构建 `dist` + `vite preview --port 4173`，并把 `/presence` 用 WebSocket 代理转到 8787 上真正的 `server/index.ts`**。也就是说画面是构建产物，人是真的在同一个房间里，不是本地假数据。

```bash
npm run build
PORT=8787 APP_DIR=dist node server/index.ts      # 真服务：静态站点 + presence + 留言
npx vite preview --port 4173                      # 录屏用：dist + /presence 代理
node docs/v8.2/evidence/film/record.mjs           # 两实例、录 A 的屏
```

代理只写在 `vite.config.ts` 的 `server` / `preview` 里（`apply: 'serve'` 语义，构建产物不受影响）。

## 没做到的，和为什么

- **Boo 的喂食没进片子。** 代码里 `careForPet()`、`petCare.fedAt/meals`、"Feed it" 按钮都是现成的（`OwnerGhost.tsx`），但屋子里的 Boo 身上那层 `.hotspot[data-id="pet"]` 被 `room-canvas` 盖住了（`document.elementFromPoint` 拿到的是 canvas），点它只会触发 3D 里的反应，不会打开 Boo 面板；从"全部功能"里点 Boo 也没能把面板留在屏幕上。**这是真 bug，不是录制问题**，所以这一版片子不假装有。
- **相册是空的。** 新设备上 `MemoryWall` 的钉板没有任何东西，`MemoryDrift` 显示 "0 things kept"。写字能留住（会进收藏），但不会自动钉到墙上。片子里就没有剪进空相册那一段。
- **另一位客人的名字是 Guest XQCI。** 这是设计：`presenceClient` 的 `li-show-name` 默认关闭，公共场合只显示匿名 ID，除非本人打开。
- **8787 直接开页面的空白首屏没修。** 只确认了"等 ~10 秒降级文案会消失、名字框会出现"，但开着录屏时 60 秒都没出现，真因未确认；这版绕开了它，没有改 server。

## 片子的节奏

没有剪辑、没有加速：门口的等待、场景加载、走过去的时间都留着。这也是它看起来"慢"的原因——三分钟的分镜本来就是要让人看见等。
