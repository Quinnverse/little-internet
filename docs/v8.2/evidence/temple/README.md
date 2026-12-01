# 小寺（The little temple）

一间木殿，殿前一尾木鱼。这是第一个"为了一起待着"而存在的公共地点。

## 做了什么

- `world/places.ts`：新增 `temple`（radius 16、night、地图左下 0.14/0.76），花园西侧开一道门通往小寺；寺内东北角一道门回花园。进门正面朝木殿，回程门挪到侧边，不再挡在画面中央。
- `core/presence.ts`：`PLACES` 加 `temple`，服务端才肯收这个房间的人。
- `room3d/outdoor.ts`：`templeHall()`（石台、六根木柱、深色屋顶、壁龛里一盏暖灯，只在夜里亮）、`woodenFish()`（木身+槌子+音口）、三张坐垫、四盏灯柱。
- `editor/ui/PlaceScreen.tsx`：殿里多一个「敲一下木鱼」，敲下去放 tock 声，并把这一声用**已有的 burst 广播**发出去——所以别人敲的，你也听得见，计数是这间殿里的公共计数。

## 怎么验的

`node server/index.ts`（PORT=8787、APP_DIR=dist）+ 两个独立浏览器 context，Alice 和 Bobby 各自从地图走进小寺：

- 两边左上都是 **2 here**；
- Bobby 画面里能看到 Alice 站在木鱼前（标签 Guest Q8RP）；
- **Alice 敲两下，Bobby 那边的计数也变成 2**（"2 knocks in this hall so far, yours and anyone else's"）——不是本地动画，是真从服务端过来的。

截图：`01-the-hall.png`（单人进殿的构图）、`02-two-people-knocking.png`（Bobby 视角，2 here + 计到 2）、`03-alice-side.png`。

## 还没做

- 木鱼只有一种声音、一下；没有连续敲的节奏、没有烛火随声摇。
- 寺院还没有"坐满人一起静坐"的节拍（现在只是各自敲）。
- 门外没有匾额/石灯，从花园看过去只有一道发光拱门。
