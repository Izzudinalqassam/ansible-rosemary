# Ansible Node Healthcheck & Auto-Restart (VisionAIre)

Otomasi pengecekan kesehatan 26 node VisionAIre dari server **V4 Master** (`10.200.168.54:4004/streams/<id>`) sekaligus restart otomatis **hanya** pada service `docker-compose` node yang mati (`!= HTTP 200`), lalu verifikasi ulang hingga pulih dengan tampilan tabel terminal yang rapi.

---

## Arsitektur 14 Server (1 Master + 13 Analytic)

| Group | Server | IP | Node VisionAIre | Compose Dir |
|---|---|---|---|---|
| `v4_master` | Load Balance (`master01`) | `10.200.168.54` | - | V4 Master API (`:4004`) |
| `analytic_nodes` | Analytic 1 (`analytic01`) | `10.200.168.41` | `node 1`, `node 26` | `v4-node-1`, `v4-node-26` |
| `analytic_nodes` | Analytic 2 (`analytic02`) | `10.200.168.42` | `node 2`, `node 24` | `v4-node-2`, `v4-node-24` |
| `analytic_nodes` | Analytic 3 (`analytic03`) | `10.200.168.43` | `node 3`, `node 25` | `v4-node-3`, `v4-node-25` |
| `analytic_nodes` | Analytic 4 (`analytic04`) | `10.200.168.44` | `node 4`, `node 14` | `v4-node-04`, `v4-node-14` |
| `analytic_nodes` | Analytic 5 (`analytic05`) | `10.200.168.45` | `node 5`, `node 15` | `v4-node-05`, `v4-node-15` |
| `analytic_nodes` | Analytic 6 (`analytic06`) | `10.200.168.33` | `node 6`, `node 16` | `v4-node-06`, `v4-node-16` |
| `analytic_nodes` | Analytic 7 (`analytic07`) | `10.200.168.47` | `node 7`, `node 17` | `v4-node-07`, `v4-node-17` |
| `analytic_nodes` | Analytic 8 (`analytic08`) | `10.200.168.48` | `node 8`, `node 18` | `v4-node-8`, `v4-node-18` (`/home/your_ssh_user`) |
| `analytic_nodes` | Analytic 9 (`analytic09`) | `10.200.168.49` | `node 9`, `node 19` | `v4-node-09`, `v4-node-19` |
| `analytic_nodes` | Analytic 10 (`analytic10`) | `10.200.168.50` | `node 10`, `node 20` | `v4-node-10`, `v4-node-20` |
| `analytic_nodes` | Analytic 11 (`analytic11`) | `10.200.168.51` | `node 11`, `node 21` | `v4-node-11`, `v4-node-21` |
| `analytic_nodes` | Analytic 12 (`analytic12`) | `10.200.168.52` | `node 12`, `node 22` | `v4-node-12`, `v4-node-22` |
| `analytic_nodes` | Analytic 13 (`analytic13`) | `10.200.168.53` | `node 13`, `node 23` | `v4-node-13`, `v4-node-23` |

---

## Persiapan Awal (Jika Clone Baru)

Jika `inventory/hosts.ini` dan `inventory/group_vars/all.yml` belum ada (karena di-gitignore):

```bash
cd ansible-node-healthcheck
cp inventory/hosts.ini.example inventory/hosts.ini
cp inventory/group_vars/all.yml.example inventory/group_vars/all.yml
# Edit inventory/hosts.ini (IP asli) dan inventory/group_vars/all.yml (user & password SSH/sudo)
```

Prasyarat di control node: `ansible`, `sshpass`, `python3`, dan collection `community.general` (untuk `stdout_callback = community.general.yaml`).

---

## Cara Pakai

Semua perintah dijalankan dari dalam folder `ansible-node-healthcheck/`:

### 1. Uji koneksi SSH ke 14 server
```bash
ansible-playbook playbooks/ping_all.yml
```

### 2. Cek status semua node saja (Read-Only, pengganti `check-analytic.sh`)
```bash
ansible-playbook playbooks/check_nodes.yml
```

### 3. Cek semua node & auto-restart yang DOWN + verifikasi ulang
```bash
# Default (metode down_up: docker-compose down -> jeda 5s -> up -d)
ansible-playbook playbooks/check_and_restart.yml

# Mode cepat (metode restart: docker-compose restart)
ansible-playbook playbooks/check_and_restart.yml -e "restart_method=restart"
```

### 4. Simulasi / Dry-Run (cek tanpa eksekusi restart)
```bash
ansible-playbook playbooks/check_and_restart.yml -e "dry_run=true"
```

### 5. Cek & restart node tertentu saja
```bash
ansible-playbook playbooks/check_and_restart.yml -e "target_nodes=14,26"
```

### 6. Mode strict untuk cron/alerting (exit non-zero jika masih ada yang DOWN setelah restart)
```bash
ansible-playbook playbooks/check_and_restart.yml -e "fail_if_still_down=true"
```

---

## Pilihan Metode Restart (`down_up` vs `restart`)

Playbook menyediakan variabel `restart_method` untuk memilih cara me-restart service node yang `DOWN`. Hanya dua nilai yang valid: `down_up` (default) atau `restart` (selain itu playbook akan berhenti dengan pesan validasi yang jelas).

### Perbandingan Metode

| Aspek | `down_up` (**Default**) | `restart` |
|---|---|---|
| **Perintah yang dijalankan** | `docker-compose down` → jeda `5` detik → `docker-compose up -d` | `docker-compose restart` |
| **Kecepatan eksekusi** | Sedikit lebih lama (ada jeda lepas resource + recreate container) | Cepat (hanya restart proses di container yang sudah ada) |
| **Recreate container & network** | Ya — membuat ulang container dan network Docker bersih | Tidak — tetap memakai container & network lama |
| **Reload perubahan `docker-compose.yaml`** | Ya | Tidak |
| **Menangani GPU/CUDA/port nyangkut** | Kuat — jeda `restart_down_up_delay` memberi waktu VRAM GPU & port dilepas penuh | Terbatas — tidak menyembuhkan container/network yang stale atau korup |
| **Data volume / bind mount** | Aman (hanya container & network yang dihapus sementara) | Aman |
| **Kapan sebaiknya dipakai** | Operasional harian & auto-heal produksi (paling aman untuk VisionAIre) | Saat butuh pemulihan super cepat untuk service yang sekadar hang/freeze ringan |

### Contoh Pemakaian via CLI (`-e`)

```bash
# 1. Default (down_up): paling direkomendasikan untuk masalah GPU/RTSP/network stale
ansible-playbook playbooks/check_and_restart.yml

# 2. Mode cepat (restart): langsung docker-compose restart pada node yang DOWN
ansible-playbook playbooks/check_and_restart.yml -e "restart_method=restart"

# 3. Simulasi dry-run menggunakan metode restart (tanpa mengeksekusi restart)
ansible-playbook playbooks/check_and_restart.yml -e "restart_method=restart dry_run=true"

# 4. Restart node tertentu saja (misal node 14 dan 26) dengan metode cepat
ansible-playbook playbooks/check_and_restart.yml -e "restart_method=restart target_nodes=14,26"
```

### Mengubah Default Permanen

Jika ingin mengubah default metode restart tanpa perlu mengetik `-e` setiap kali menjalankan playbook, edit baris `restart_method` di `inventory/group_vars/all.yml`:

```yaml
# Pilihan: "down_up" (default, down -> up -d) atau "restart" (cepat, docker-compose restart)
restart_method: "restart"
```

*(Jika memakai `down_up`, jeda antar `down` dan `up -d` dapat disesuaikan melalui `restart_down_up_delay` di file yang sama — default `5` detik.)*

---

## Contoh Output Terminal

```text
══════════════════════════════════════════════════════════════════════════════════════════
 VISIONAIRE NODE HEALTHCHECK (MASTER 10.200.168.54:4004) — 2026-12-09 13:15:00
══════════════════════════════════════════════════════════════════════════════════════════
NODE     │ SERVER       │ IP              │ COMPOSE DIR  │ HTTP  │ TIME    │ STATUS
─────────┼──────────────┼─────────────────┼──────────────┼───────┼─────────┼──────────────────
node 1   │ Analytic 1   │ 10.200.168.41   │ v4-node-1    │ 200   │ 18ms    │ [ OK ]
...
node 14  │ Analytic 4   │ 10.200.168.44   │ v4-node-14   │ 502   │ 42ms    │ [ DOWN ]
...
node 26  │ Analytic 1   │ 10.200.168.41   │ v4-node-26   │ 000   │ 5002ms  │ [ DOWN ] (timeout)
──────────────────────────────────────────────────────────────────────────────────────────
 TOTAL: 26 nodes │ OK: 24 │ DOWN: 2 (node 14, node 26)
══════════════════════════════════════════════════════════════════════════════════════════
```

Jika ada node yang `DOWN`, Ansible otomatis lanjut ke **PHASE 2** (restart hanya folder compose yang mati) lalu **PHASE 3** (ringkasan `BEFORE → ACTION → AFTER → RESULT`). Setiap eksekusi otomatis membuat folder partisi harian `reports/YYYY-MM-DD/` (seperti partisi harian) dan menyimpan laporan dengan **jam selesai eksekusi** (`HH-MM-SS`) ke:
- `reports/YYYY-MM-DD/healthcheck_YYYY-MM-DD_HH-MM-SS.txt` (untuk `check_and_restart.yml`)
- `reports/YYYY-MM-DD/check_YYYY-MM-DD_HH-MM-SS.txt` (untuk `check_nodes.yml`)

---

## Contoh Integrasi Crontab (Opsional)

```cron
# Cek & auto-heal tiap 10 menit
*/10 * * * * cd /path/to/ansible-alqa/ansible-node-healthcheck && /usr/bin/ansible-playbook playbooks/check_and_restart.yml >/dev/null 2>&1
```

---

## Troubleshooting Singkat

- **`DIR_NOT_FOUND` saat Phase 2**: periksa apakah folder di `/data/compose/` bernama `v4-node-4` atau `v4-node-04` lalu sesuaikan `node_map` di `inventory/hosts.ini` (role sudah otomatis mencoba format non-padded dan 2-digit padded).
- **`COMPOSE_CLI_MISSING`**: pastikan `docker-compose` atau plugin `docker compose` terpasang di server analytic target.
- **`SSH_UNREACHABLE`**: uji konektivitas terlebih dahulu lewat `ansible-playbook playbooks/ping_all.yml`.
