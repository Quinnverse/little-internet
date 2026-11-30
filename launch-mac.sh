#!/bin/bash
# Little Internet 一键启动脚本 (适用于 Mac M4)
# 启动完整的前后端服务

set -e

echo "🚀 启动 Little Internet..."

# 检查 Node.js 版本
NODE_VERSION=$(node --version | cut -d'.' -f1 | tr -d 'v')
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "❌ 需要 Node.js 18+，当前版本: $(node --version)"
    echo "建议: brew install node@18"
    exit 1
fi

# 检查端口占用
check_port() {
    lsof -ti :$1 > /dev/null 2>&1
}

if check_port 5173; then
    echo "⚠️  端口 5173 被占用 (Vite dev server)"
    read -p "是否终止占用进程? (y/n): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        kill $(lsof -ti :5173) 2>/dev/null || true
    fi
fi

if check_port 3000; then
    echo "⚠️  端口 3000 被占用 (Presence server)"
    read -p "是否终止占用进程? (y/n): " -n 1 -r
    echo
    if [[ $REPLY =~ ^[Yy]$ ]]; then
        kill $(lsof -ti :3000) 2>/dev/null || true
    fi
fi

# 安装依赖
echo "📦 安装依赖..."
npm install

# 创建开发数据目录
mkdir -p data/dev
mkdir -p data/production

# 启动开发服务器 (后端 + WebSocket)
echo "🔌 启动 Presence 服务器 (WebSocket 多人功能)..."
npm run server &
SERVER_PID=$!

# 等待服务器启动
sleep 2

# 启动前端开发服务器
echo "🎨 启动前端开发服务器..."
npm run dev &
VITE_PID=$!

# 等待 Vite 启动
sleep 5

# 显示启动信息
echo ""
echo "========================================"
echo "✅ Little Internet 启动成功！"
echo ""
echo "📱 访问地址:"
echo "   本地: http://localhost:5173"
echo "   手机: http://$(ipconfig getifaddr en0):5173"
echo ""
echo "🎮 功能入口:"
echo "   全新用户: http://localhost:5173/#new"
echo "   完整演示: http://localhost:5173/#demo"
echo "   多人空间: http://localhost:5173/#sky"
echo "   小花园:   http://localhost:5173/#garden"
echo ""
echo "🔧 服务器状态:"
echo "   Presence: ws://localhost:3000/presence"
echo "   HTTP API: http://localhost:3000"
echo ""
echo "📋 快捷操作:"
echo "   ⌃C 停止所有服务"
echo "   重新启动: ./launch-mac.sh"
echo "========================================"
echo ""

# 打开浏览器
if command -v open &> /dev/null; then
    open "http://localhost:5173/#demo" &
fi

# 等待用户中断
wait $VITE_PID