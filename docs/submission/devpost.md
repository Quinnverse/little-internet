# Little Internet: Your Personal Corner of the Web

## Project Name
Little Internet

## Tagline
A quiet corner of the internet, just for you.

## Inspiration
We're witnessing the decline of personal websites in the era of social media giants. Remember GeoCities? Personal homepages? The web used to be filled with unique, creative spaces built by individuals. Little Internet brings that spirit back with modern technology - real-time 3D spaces, hand gestures, and privacy-first design.

## What it does
Little Internet is a complete personal internet platform where you can:

1. **Build your digital home** - A cozy 3D room with furniture, decorations, and personal touches
2. **Grow a little garden** - Plant seeds that grow with real time, discover daily finds
3. **Create with your hands** - Use hand gestures to draw starlight, create heart keepsakes, and make fog window art
4. **Meet others** - Visit public spaces with real-time WebSocket presence, wave, light lanterns together
5. **Publish your website** - A drag-and-drop editor that exports to clean, independent HTML/CSS/RSS

## How we built it
- **Frontend**: TypeScript + Preact + Three.js for 3D rendering
- **Real-time**: WebSocket server for multiplayer presence
- **Hand Tracking**: MediaPipe + WebWorker optimization
- **Privacy**: Complete data separation - private stays private, public exports are clean
- **Export System**: Self-contained HTML/CSS that works anywhere

## Challenges we ran into
1. **Performance**: Maintaining 60fps while rendering complex 3D scenes with hand tracking
2. **Privacy**: Ensuring private data (gardens, personal photos) never leaks to public exports
3. **Cross-platform**: Making gesture control work equally well on desktop and mobile
4. **Real-time sync**: Handling WebSocket connections, graceful disconnects, and presence state

## Accomplishments that we're proud of
✅ **Complete privacy** - Your private garden, photos, and keepsakes never appear in website exports
✅ **Real multiplayer** - Wave to others, light lanterns together, see who's in the same space
✅ **Touch & gesture** - Works equally well with mouse, touch, and hand tracking
✅ **Independent exports** - Your website is truly yours, no platform lock-in
✅ **699 passing tests** - Comprehensive testing for privacy, export fidelity, and user experience

## What we learned
- Modern browsers are powerful enough for complex 3D experiences without plugins
- People still crave personal, non-commercial spaces on the internet
- Privacy can be a feature, not a limitation
- The joy of creating something by hand (literally!) still matters

## What's next for Little Internet
1. **Mobile apps** - Native iOS/Android for better performance
2. **More public spaces** - Libraries, cafes, concert halls
3. **Voice integration** - Natural conversation with your digital companion
4. **Creator tools** - Let users design their own furniture and decorations
5. **Federation** - Connect multiple Little Internet instances together

## Built With
- TypeScript
- Preact
- Three.js
- WebSocket
- MediaPipe
- Vite
- Node.js
- SQLite

## Try it out
**Live Demo**: https://preview-little.quinnverse.tech  
**Source Code**: https://github.com/Quinnverse/little-internet  
**Video Demo**: https://youtu.be/[video-id]  

## For Hackathon Judges
We recommend trying:
1. **New user experience**: `/#new` - Create your character and home
2. **Hand gestures**: Enable camera in Settings, try "star picker" gesture
3. **Multiplayer**: Go to Sky Hill (`/#sky`) and wave to others
4. **Website editing**: Open Computer → Website to design your site
5. **Export**: Publish your site and download the HTML

---

## 中文版 (Chinese Version)

# Little Internet：属于你的互联网小角落

## 项目名称
Little Internet

## 标语
互联网上一个安静的小角落，只属于你。

## 灵感来源
我们正在目睹个人网站在社交媒体巨头时代的衰落。还记得GeoCities吗？个人主页？互联网曾经充满了个人建立的独特创意空间。Little Internet用现代技术重新带回这种精神 - 实时3D空间、手势控制和隐私至上的设计。

## 功能亮点
1. **建造数字家园** - 温馨的3D房间，家具装饰，个人风格
2. **培育小花园** - 种植随时间真实生长的植物，每日发现小物品
3. **用手创造** - 手势绘制星光，制作心形纪念品，创造雾窗艺术
4. **与他人相遇** - 实时WebSocket公共空间，挥手，一起点亮灯笼
5. **发布个人网站** - 拖拽编辑器，导出干净独立的HTML/CSS/RSS

## 技术架构
- **前端**: TypeScript + Preact + Three.js 3D渲染
- **实时通信**: WebSocket多人服务器
- **手势追踪**: MediaPipe + WebWorker优化
- **隐私保护**: 完全数据分离 - 私密数据绝不公开
- **导出系统**: 独立HTML/CSS，随处可运行

## 技术成就
✅ **完整隐私保护** - 你的花园、照片、纪念品从不进入网站导出
✅ **真实多人互动** - 向他人挥手，一起点亮灯笼，看见同在空间的人
✅ **触控与手势** - 鼠标、触摸、手势控制同等优秀
✅ **独立导出** - 你的网站真正属于你，无平台锁定
✅ **699项测试通过** - 隐私保护、导出保真度、用户体验全面测试

## 立即体验
**在线演示**: https://preview-little.quinnverse.tech  
**源代码**: https://github.com/Quinnverse/little-internet  
**视频演示**: https://youtu.be/[video-id]  

**推荐体验路径**：
1. 创建新家：`/#new`
2. 尝试手势：设置中启用摄像头，试试"摘星"手势
3. 多人互动：前往星空山丘(`/#sky`)向他人挥手
4. 网站编辑：打开电脑 → 网站设计你的页面
5. 导出发布：发布网站并下载HTML文件