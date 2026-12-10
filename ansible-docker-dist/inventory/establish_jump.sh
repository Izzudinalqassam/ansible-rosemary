#!/bin/bash
# LEGACY / DEPRECATED: Script ini tidak lagi digunakan oleh playbook (playbooks memakai delegate_to: server01).
# Tujuan      : Pre-establish SSH ControlMaster ke server01 Cikeas (jumphost Bali)
# Caller      : Manual legacy setup sebelum target bali_servers
# Dependensi  : sshpass, ssh
# Side Effects: Buka persistent SSH connection ke server01, socket di /tmp/ansible-jump-cikeas01

JUMP_HOST="10.200.168.41"
JUMP_USER="${JUMP_USER:-your_ssh_user}"
JUMP_PASS="${JUMP_PASS:?Set JUMP_PASS env var before running}"
SOCKET="/tmp/ansible-jump-cikeas01"

# Cek apakah socket sudah aktif
if ssh -o ControlMaster=no -o ControlPath="$SOCKET" -O check "$JUMP_USER@$JUMP_HOST" 2>/dev/null; then
  echo "✅ Jumphost tunnel sudah aktif: $SOCKET"
  exit 0
fi

echo "🔗 Membuka SSH ControlMaster ke jumphost $JUMP_HOST ..."
sshpass -p "$JUMP_PASS" ssh \
  -o ControlMaster=yes \
  -o ControlPath="$SOCKET" \
  -o ControlPersist=300s \
  -o StrictHostKeyChecking=no \
  -o UserKnownHostsFile=/dev/null \
  -N -f \
  "$JUMP_USER@$JUMP_HOST"

if [ $? -eq 0 ]; then
  echo "✅ Jumphost tunnel aktif (300s), socket: $SOCKET"
else
  echo "❌ Gagal establish jumphost tunnel"
  exit 1
fi
