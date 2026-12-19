#!/bin/bash
# 律所 CRM 运维脚本（服务器端）
# 用法：./tools/server-start.sh start|stop|restart|status|log
APP_DIR=/opt/lawcrm
PORT=8085
NODE=/usr/local/bin/node
PIDF=$APP_DIR/app.pid

get_pid() {
  if [ -f "$PIDF" ]; then
    P=$(cat "$PIDF" 2>/dev/null)
    if [ -n "$P" ] && kill -0 "$P" 2>/dev/null; then echo "$P"; return; fi
  fi
  pgrep -f "lawcrm/server/index.js" | head -1
}

start() {
  P=$(get_pid)
  if [ -n "$P" ]; then echo "已在运行，PID=$P"; return 0; fi
  cd "$APP_DIR" || exit 1
  # 邮件服务配置（SMTP 账号密码）单独放 mail.env，避免写进代码
  if [ -f "$APP_DIR/mail.env" ]; then set -a; . "$APP_DIR/mail.env"; set +a; fi
  PORT=$PORT HOST=0.0.0.0 DATA_DIR="$APP_DIR/data" \
    setsid nohup "$NODE" server/index.js >> "$APP_DIR/app.log" 2>&1 < /dev/null &
  echo $! > "$PIDF"
  sleep 2
  if curl -s -m 5 -o /dev/null "http://127.0.0.1:$PORT/api/health"; then
    echo "启动成功：http://0.0.0.0:$PORT  PID=$(cat $PIDF)"
  else
    echo "启动失败，请查看 $APP_DIR/app.log"; tail -20 "$APP_DIR/app.log"
  fi
}

stop() {
  P=$(get_pid)
  if [ -z "$P" ]; then echo "未在运行"; return 0; fi
  kill "$P" 2>/dev/null
  sleep 1.5
  kill -9 "$P" 2>/dev/null
  rm -f "$PIDF"
  echo "已停止 PID=$P"
}

status() {
  P=$(get_pid)
  if [ -n "$P" ]; then
    echo "运行中 PID=$P  端口=$PORT"
    curl -s -m 5 "http://127.0.0.1:$PORT/api/health"; echo
  else
    echo "未运行"
  fi
}

case "$1" in
  start) start ;;
  stop) stop ;;
  restart) stop; start ;;
  status) status ;;
  log) tail -50 "$APP_DIR/app.log" ;;
  *) echo "用法: $0 start|stop|restart|status|log" ;;
esac
