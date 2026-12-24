#!/bin/bash
# 一键备份：MySQL 数据库 jdi + .env（含 DATA_ENCRYPTION_KEY）
#
# 用法（服务器上执行）：
#   bash ~/jdi/action-agent-nest/deploy/backup-mysql.sh
#
# 定时备份（可选）：
#   chmod +x ~/jdi/action-agent-nest/deploy/backup-mysql.sh
#   crontab -e
#   0 3 * * * /home/你的用户名/jdi/action-agent-nest/deploy/backup-mysql.sh >> /var/log/jdi-mysql-backup.log 2>&1
#
# 重要：备份产物必须下载到本地另存一份！服务器到期清空后，留在服务器上的备份也会没了。
#       数据库备份 + .env 里的 DATA_ENCRYPTION_KEY，两样齐了才能恢复数据。

set -euo pipefail

# ── 可按实际环境覆盖 ──
PROJECT_DIR="$(cd "$(dirname "$0")/../.." && pwd)"   # 默认 ~/jdi
ENV_FILE="${ENV_FILE:-$PROJECT_DIR/action-agent-nest/.env}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/jdi-mysql}"
DB_NAME="${DB_NAME:-jdi}"
RETAIN_DAYS="${RETAIN_DAYS:-14}"
# ────────────────────

TS="$(date +%Y%m%d_%H%M%S)"
mkdir -p "$BACKUP_DIR"
OUT="${BACKUP_DIR}/jdi_${TS}.sql.gz"
TMP="${BACKUP_DIR}/.jdi_${TS}.sql.gz.tmp"
ERR="${BACKUP_DIR}/.dump_${TS}.err"

# 从 .env 读取数据库账号密码（不打印到终端，兼容 Windows 上传的 CRLF 换行）
DB_USER=""; DB_PASS=""; DB_HOST="127.0.0.1"; DB_PORT="3306"
if [ -f "$ENV_FILE" ]; then
  while IFS='=' read -r k v; do
    case "$k" in
      MYSQL_USER)     DB_USER="$v" ;;
      MYSQL_PASSWORD) DB_PASS="$v" ;;
      MYSQL_HOST)     DB_HOST="${v:-127.0.0.1}" ;;
      MYSQL_PORT)     DB_PORT="${v:-3306}" ;;
      MYSQL_DATABASE) DB_NAME="${v:-$DB_NAME}" ;;
    esac
  done < <(grep -E '^[[:space:]]*MYSQL_(USER|PASSWORD|HOST|PORT|DATABASE)=' "$ENV_FILE" | tr -d '\r' || true)
fi

DUMP_OK=0
# 方式 1：用 .env 里的账号密码（适用于 mysql 用户密码登录）
if [ -n "$DB_USER" ] && [ -n "$DB_PASS" ]; then
  if mysqldump -h "$DB_HOST" -P "$DB_PORT" -u "$DB_USER" --password="$DB_PASS" \
      --single-transaction --routines --triggers --default-character-set=utf8mb4 \
      "$DB_NAME" 2>"$ERR" | gzip > "$TMP"; then
    DUMP_OK=1
  fi
fi

# 方式 2：回退到 sudo + 本地 socket（Ubuntu 默认 root 走 auth_socket）
if [ "$DUMP_OK" -eq 0 ]; then
  if sudo mysqldump --single-transaction --routines --triggers \
      --default-character-set=utf8mb4 "$DB_NAME" 2>"$ERR" | gzip > "$TMP"; then
    DUMP_OK=1
  fi
fi

if [ "$DUMP_OK" -eq 0 ]; then
  rm -f "$TMP"
  echo "❌ 备份失败，MySQL 报错如下：" >&2
  cat "$ERR" >&2
  rm -f "$ERR"
  exit 1
fi

mv "$TMP" "$OUT"
rm -f "$ERR"

# 顺带备份 .env（含 DATA_ENCRYPTION_KEY），权限设为仅当前用户可读
ENV_OUT=""
if [ -f "$ENV_FILE" ]; then
  ENV_OUT="${BACKUP_DIR}/env_${TS}.bak"
  cp "$ENV_FILE" "$ENV_OUT"
  chmod 600 "$ENV_OUT"
fi

# 清理旧备份
find "$BACKUP_DIR" -type f -name 'jdi_*.sql.gz' -mtime +"$RETAIN_DAYS" -delete
find "$BACKUP_DIR" -type f -name 'env_*.bak'    -mtime +"$RETAIN_DAYS" -delete

echo "[$(date -Iseconds)] ✅ 备份完成"
echo "  数据库：$OUT  ($(du -h "$OUT" | cut -f1))"
[ -n "$ENV_OUT" ] && echo "  配置+密钥：$ENV_OUT"
echo ""
echo "⚠️ 下一步一定要把这两个文件下载到本机保存（FinalShell 右侧 SFTP 直接拖，或在本地 PowerShell 执行）："
echo "  scp 用户名@服务器IP:$OUT ./"
[ -n "$ENV_OUT" ] && echo "  scp 用户名@服务器IP:$ENV_OUT ./"
