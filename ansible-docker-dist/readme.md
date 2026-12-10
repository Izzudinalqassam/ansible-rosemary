# 🐳 Ansible Docker Distribute

Ansible playbook untuk **pull sekali, distribute ke semua server** secara otomatis.  
Image di-pull di server01 Cikeas, disimpan sebagai `tar.gz`, lalu didistribusikan ke:
- **14 server Cikeas** — langsung dari laptop via Ansible
- **19 server Bali (Polda Bali)** — laptop tidak bisa SSH ke Bali, semua operasi Bali dijalankan oleh **server01 Cikeas sebagai perantara**

> 🔒 **Distribusi Bali default dilakukan satu per satu** (`bali_serial: 1`) dan otomatis menduplikasi-skip host yang berbagi IP (`bali11/12`, `13/14`, `15/16`, `18/19`) supaya network aman dan tidak terjadi race condition.

---

## 🗺️ Arsitektur Jaringan

```
┌──────────────────────────────────────────────────────┐
│  Laptop / WSL (Ansible Control Node)                 │
└────────────┬─────────────────────────────────────────┘
             │
             │ SSH langsung (password)
             │
     ┌───────▼────────────────────────────────────────┐
     │  Server Cikeas — 14 server                     │
     │  server01  10.200.168.41  ← SOURCE + JUMPHOST  │
     │  server02  10.200.168.42                       │
     │  ...                                           │
     │  server14  10.200.168.54                       │
     └───────┬────────────────────────────────────────┘
             │
             │ SSH dari server01 (password)
             │ Laptop TIDAK BISA akses Bali langsung
             │
     ┌───────▼────────────────────────────────────────┐
     │  Server Bali (Polda Bali) — 19 server          │
     │  bali01  10.18.200.201                         │
     │  bali02  10.18.200.202                         │
     │  ...                                           │
     │  bali19  10.18.200.96                          │
     └────────────────────────────────────────────────┘
```

---

## 🔄 Alur Distribusi Image

```
[docker_distribute.yml — Full Flow]
PHASE 1 & 2 — di server01 Cikeas
  docker pull [image]
  docker save → /tmp/docker_images/[image].tar.gz

PHASE 3a & 4a — ke server Cikeas (server01 push ke server02-14)
  server01 ──SCP──→ server02-14 Cikeas : copy tar.gz ke /data/docker_images (cikeas_serial: 2)
  Laptop   ──SSH──→ server02-14 Cikeas : docker load                        (cikeas_serial: 2)

PHASE 3b & 4b — ke server Bali (server01 yang kerja)
  server01 ──SCP──→ bali01-19 : copy tar.gz ke /tmp    (bali_serial: 1, dedup shared IP)
  server01 ──SSH──→ bali01-19 : docker load             (bali_serial: 1, dedup shared IP)
  (Laptop hanya orchestrate via Ansible delegate_to)

[bali_distribute.yml — SCP ke Bali saja, satu per satu]
PHASE 1 — Cek file tar.gz tersedia di server01
PHASE 2 — server01 ──SCP──→ bali01, bali02, ... bali19 (serial: 1)
  ↳ Satu per satu supaya network server01 tidak jebol
  ↳ Skip otomatis jika file sudah ada di target
```

---

## 📋 Daftar Isi

- [Prasyarat](#-prasyarat)
- [Struktur Project](#-struktur-project)
- [Inventory & Konfigurasi](#-inventory--konfigurasi)
- [Quick Start](#-quick-start)
- [Skenario Penggunaan](#-skenario-penggunaan)
  - [Distribute ke SEMUA server](#1-distribute-ke-semua-server-cikeas--bali)
  - [Distribute ke Cikeas saja](#2-distribute-ke-cikeas-saja)
  - [Distribute ke Bali saja — full flow](#3-distribute-ke-bali-saja)
  - [SCP ke Bali saja — satu per satu](#4-scp-ke-bali-satu-per-satu-bali_distributeyml)
  - [Test koneksi semua server](#5-test-koneksi-semua-server)
  - [Ganti image / versi baru](#6-ganti-image--versi-baru)
  - [Jalankan per phase](#7-jalankan-per-phase-bertahap)
- [Variabel](#-variabel)
- [Troubleshooting](#-troubleshooting)

---

## 🛠 Prasyarat

| Kebutuhan | Di mana | Keterangan |
|---|---|---|
| Ansible ≥ 2.12 | Laptop / WSL | Control node |
| `sshpass` | **Laptop** | Untuk auth SSH via password ke Cikeas |
| `sshpass` | **server01 Cikeas** | Untuk server01 push ke server Bali |
| Docker | Semua server | Source & target |
| Akses internet | server01 Cikeas saja | Untuk `docker pull` |
| Disk `/tmp` di server01 | ≥ 50% ukuran uncompressed image | Menyimpan tar.gz sementara |
| Disk `/data/docker_images` di target Cikeas | ≥ ukuran tar.gz + 100 MB | Tujuan copy tar.gz Cikeas |
| Disk `/tmp` di target Bali | ≥ ukuran tar.gz + 100 MB | Tujuan copy tar.gz Bali |

### Install sshpass di laptop (sekali saja)
```bash
sudo apt install -y sshpass
```

### Install sshpass di server01 Cikeas (sekali saja)
```bash
# Jalankan dari laptop:
sshpass -p '<CIKEAS_SSH_PASSWORD>' ssh your_ssh_user@10.200.168.41 \
  "sudo apt install -y sshpass"
```

---

## 📁 Struktur Project

```
ansible-docker-dist/
├── ansible.cfg                          # Konfigurasi Ansible global
├── inventory/
│   ├── hosts.ini                        # Daftar semua server (Cikeas + Bali, gitignored)
│   ├── hosts.ini.example                # Template inventory tanpa IP asli
│   ├── group_vars/
│   │   ├── all.yml                      # Variabel non-secret terpusat (image, path, opts)
│   │   ├── cikeas_servers.yml           # Credential SSH server Cikeas (gitignored)
│   │   ├── bali_servers.yml             # Credential SSH server Bali (gitignored)
│   │   ├── source_server.yml.example    # Template credential registry (opsional)
│   │   └── *.example                    # Template group_vars tanpa credential asli
│   ├── bali_ssh.cfg                     # (legacy, tidak dipakai playbook)
│   └── establish_jump.sh                # (legacy, tidak dipakai playbook)
├── playbooks/
│   ├── docker_distribute.yml            # Playbook utama: pull → save → SCP → load (Cikeas + Bali) + report
│   ├── bali_distribute.yml              # SCP dari server01 ke tiap bali (serial default 1) + report
│   ├── docker_pull.yml                  # Docker login & pull image di server01 + report
│   └── ping_all.yml                     # Test koneksi semua server + report
├── tasks/
│   ├── record_failure.yml               # Klasifikasi alasan FAILED / UNREACHABLE untuk report
│   └── write_report.yml                 # Render & simpan report ke reports/YYYY-MM-DD/
├── templates/                           # Template Jinja2 tabel report (ping, bali-dist, distribute, pull)
├── reports/                             # Output report berpartisi harian reports/YYYY-MM-DD/*.txt
└── roles/
    ├── 01_pull_image/tasks/main.yml     # docker login (opsional) & docker pull di server01
    ├── 02_save_image/tasks/main.yml     # cek disk & docker save → tar.gz atomik di server01
    ├── 03_distribute_image/tasks/main.yml  # SCP tar.gz dari server01 ke Cikeas (.tmp + mv)
    └── 04_load_image/tasks/main.yml     # docker load, verifikasi, & cleanup di Cikeas
```

---

## ⚙️ Inventory & Konfigurasi

### `inventory/hosts.ini`

```ini
[source_server]
server01 ansible_host=10.200.168.41       # Pull & save image di sini

[cikeas_servers]                           # Bisa diakses langsung dari laptop
server01 ansible_host=10.200.168.41
server02 ansible_host=10.200.168.42
...
server14 ansible_host=10.200.168.54

[bali_servers]                             # Hanya bisa diakses dari server01
bali01  ansible_host=10.18.200.201
bali02  ansible_host=10.18.200.202
...
bali19  ansible_host=10.18.200.96

[target_servers:children]                  # Gabungan Cikeas + Bali
cikeas_servers
bali_servers

[all:vars]
ansible_python_interpreter=/usr/bin/python3
ansible_user=your_ssh_user
```

### `inventory/group_vars/cikeas_servers.yml`

```yaml
ansible_ssh_pass: "password_cikeas"
ansible_become_pass: "password_cikeas"
```

### `inventory/group_vars/bali_servers.yml`

```yaml
ansible_ssh_pass: "password_bali"       # Dipakai server01 saat push ke Bali
ansible_become_pass: "password_bali"
ansible_user: your_ssh_user
```

> **Catatan:** Laptop tidak pernah SSH langsung ke Bali. Credential Bali dipakai oleh **server01** lewat `sshpass` saat menjalankan task `delegate_to: server01`.

---

## 🚀 Quick Start

```bash
# Clone project
git clone <repo-url>
cd ansible-docker-dist

# 1. Test koneksi semua server dulu
ansible-playbook playbooks/ping_all.yml

# 2. Syntax check
ansible-playbook playbooks/docker_distribute.yml --syntax-check

# 3. Distribute ke semua server (Cikeas + Bali)
ansible-playbook playbooks/docker_distribute.yml
```

---

## 📖 Skenario Penggunaan

---

### 1. Distribute ke SEMUA server (Cikeas + Bali)

Jalankan semua phase sekaligus — pull, save, distribute, dan load ke 14 Cikeas + 19 Bali.

```bash
ansible-playbook playbooks/docker_distribute.yml
```

**Urutan yang terjadi:**
1. Pull image di `server01` Cikeas (`phase1`)
2. Save image ke `tar.gz` di `server01` secara atomik (`phase2`)
3. SCP `tar.gz` ke `server02–14` Cikeas dari `server01` (`phase3a`, `cikeas_serial: 2`)
4. SCP `tar.gz` ke `bali01–19` dari `server01` (`phase3b`, `bali_serial: 1`, skip otomatis shared IP)
5. `docker load` & cleanup di `server02–14` Cikeas (`phase4a`, `cikeas_serial: 2`)
6. `docker load`, verifikasi, & cleanup di `bali01–19` via `server01` (`phase4b`, `bali_serial: 1`)

> **Private Registry:** Jika image membutuhkan login registry, export `DOCKER_REGISTRY_PASSWORD` sebelum menjalankan playbook (atau isi `inventory/group_vars/source_server.yml` yang sudah di-gitignore). Untuk pull manual terpisah, jalankan:
> ```bash
> export DOCKER_REGISTRY_PASSWORD="<TOKEN_OR_PASSWORD>"
> ansible-playbook playbooks/docker_pull.yml
> ```

---

### 2. Distribute ke Cikeas saja

Kalau Bali belum siap atau tidak perlu update sekarang.

```bash
# Hanya target Cikeas
ansible-playbook playbooks/docker_distribute.yml --limit cikeas_servers
```

Atau kalau mau jalankan hanya Phase 3a + 4a (skip pull & save karena tar.gz sudah ada):

```bash
# Phase 3a: SCP ke Cikeas
ansible-playbook playbooks/docker_distribute.yml \
  --tags phase3a

# Phase 4a: Docker load di Cikeas
ansible-playbook playbooks/docker_distribute.yml \
  --tags phase4a
```

---

### 3. Distribute ke Bali saja

Kalau Cikeas sudah update, tinggal push ke Bali. Pastikan tar.gz sudah ada di server01 (`/tmp/docker_images/`).

```bash
# Hanya target Bali — SCP + docker load (server01 yang kerja, serial: 3)
ansible-playbook playbooks/docker_distribute.yml --limit bali_servers
```

> **Penting:** `--limit bali_servers` tetap butuh server01 sebagai delegate. Pastikan server01 Cikeas bisa diakses dari laptop.

Atau jalankan per phase:

```bash
# Phase 3b: SCP dari server01 ke semua Bali
ansible-playbook playbooks/docker_distribute.yml \
  --tags phase3b

# Phase 4b: Docker load di semua Bali (via server01)
ansible-playbook playbooks/docker_distribute.yml \
  --tags phase4b
```

---

### 4. SCP ke Bali satu per satu (`bali_distribute.yml`)

Playbook khusus jika hanya ingin **SCP file ke Bali**, tanpa docker pull/save/load. Server01 yang push ke tiap bali **satu per satu** (`serial: 1`) agar network tidak jebol.

**Prasyarat:** File tar.gz sudah ada di `/tmp/docker_images/` di server01 (sudah ada setelah Phase 2 `docker_distribute.yml` dijalankan).

```bash
# SCP ke semua bali server (satu per satu)
ansible-playbook playbooks/bali_distribute.yml

# SCP ke bali tertentu saja
ansible-playbook playbooks/bali_distribute.yml --limit bali05,bali06

# Syntax check
ansible-playbook playbooks/bali_distribute.yml --syntax-check
```

**Yang terjadi:**
1. Cek file tar.gz tersedia di server01 — **fail fast** jika tidak ada
2. server01 SCP → bali01, tunggu selesai
3. server01 SCP → bali02, tunggu selesai
4. ... dst sampai bali19
5. Skip otomatis jika file sudah ada di target

> 💡 Gunakan playbook ini jika koneksi ke Bali lambat atau tidak stabil — jalankan satu per satu lebih aman daripada serial 3 sekaligus.

---

### 5. Test koneksi semua server

Wajib dijalankan pertama kali, dan tiap ada perubahan server.

```bash
ansible-playbook playbooks/ping_all.yml
```

**Output yang diharapkan:**
```
✅ server01 (10.200.168.41) — CONNECTED
✅ server02 (10.200.168.42) — CONNECTED
...
✅ bali01 (10.18.200.201) — CONNECTED (via server01)
✅ bali02 (10.18.200.202) — CONNECTED (via server01)
...
```

Test koneksi per group saja:

```bash
# Cikeas saja
ansible cikeas_servers -m ping

# Bali saja (via server01, pakai shell bukan ping module)
ansible-playbook playbooks/ping_all.yml --tags ping_bali
```

---

### 6. Ganti image / versi baru

Edit variabel terpusat di `inventory/group_vars/all.yml`, atau override langsung lewat `-e` saat run. `image_tar_filename` otomatis diturunkan dari `docker_image`:

```yaml
# inventory/group_vars/all.yml
docker_image: "registry.gitlab.com/nodefluxio/visionaire4:4.58.0"
# image_tar_filename otomatis menjadi: visionaire4_4.58.0.tar.gz
```

Atau langsung lewat CLI tanpa mengedit file:

```bash
ansible-playbook playbooks/docker_distribute.yml \
  -e "docker_image=registry.gitlab.com/nodefluxio/visionaire4:4.58.0"
```

Setelah ubah, jalankan ulang dari awal:

```bash
ansible-playbook playbooks/docker_distribute.yml
```

> **Playbook idempoten** — kalau `tar.gz` sudah ada dengan ukuran byte identik atau image sudah di-load, step tersebut akan di-skip otomatis. Gunakan `-e "force_pull=true force_save=true"` jika ingin menimpa image/arsip tag yang sama.

---

### 7. Jalankan per phase (bertahap)

Berguna saat debug atau koneksi lambat. Gunakan `--tags` agar preflight dan task terkait tetap konsisten:

```bash
# Phase 1 — Pull image di server01
ansible-playbook playbooks/docker_distribute.yml --tags phase1

# Phase 2 — Save image ke tar.gz di server01
ansible-playbook playbooks/docker_distribute.yml --tags phase2

# Phase 3a — SCP ke Cikeas saja (server02..14)
ansible-playbook playbooks/docker_distribute.yml --tags phase3a

# Phase 3b — SCP ke Bali (server01 yang push)
ansible-playbook playbooks/docker_distribute.yml --tags phase3b

# Phase 4a — Load di Cikeas (server02..14)
ansible-playbook playbooks/docker_distribute.yml --tags phase4a

# Phase 4b — Load di Bali (via server01)
ansible-playbook playbooks/docker_distribute.yml --tags phase4b
```

---

### 8. Cek disk space sebelum distribusi

Wajib dicek kalau image besar (playbook juga otomatis memeriksa free disk sebelum `save` dan `SCP`).

```bash
# Cek /tmp di server01 (tempat save tar.gz)
ansible source_server -m shell -a "df -h /tmp/docker_images 2>/dev/null || df -h /tmp"

# Cek /data/docker_images di semua server Cikeas
ansible cikeas_servers -m shell -a "df -h /data/docker_images 2>/dev/null || df -h /data"

# Cek koneksi semua server (termasuk Bali via server01)
ansible-playbook playbooks/ping_all.yml
```

---

## 📦 Variabel

Semua default berada di `inventory/group_vars/all.yml`:

| Variabel | Default | Keterangan |
|---|---|---|
| `docker_image` | `registry.gitlab.com/nodefluxio/visionaire4:4.57.51-rc1` | Image yang di-pull & distribute |
| `image_tar_filename` | Auto-derived dari `docker_image` | Nama file tar.gz (bisa dioverride via `-e`) |
| `image_save_dir` | `/tmp/docker_images` | Direktori temp di `server01` |
| `cikeas_dest_dir` | `/data/docker_images` | Direktori tujuan tar.gz di Cikeas |
| `bali_dest_dir` | `/tmp` | Direktori tujuan tar.gz di Bali |
| `cleanup_tar` | `true` | Hapus tar.gz & `.tmp` setelah load & verifikasi sukses |
| `force_pull` | `false` | Paksa `docker pull` ulang meski tag sudah ada di `server01` |
| `force_save` | `false` | Paksa `docker save` ulang meski tar.gz sudah ada di `server01` |
| `cikeas_serial` | `2` | Jumlah host Cikeas paralel per batch (`-e cikeas_serial=4`) |
| `bali_serial` | `1` | Jumlah host Bali paralel per batch (`-e bali_serial=3`) |
| `registry_url` | `registry.gitlab.com` | Registry untuk `docker login` |
| `registry_user` | Env `DOCKER_REGISTRY_USER` (default: `your_registry_user`) | Username registry |
| `registry_password` | Env `DOCKER_REGISTRY_PASSWORD` | Token/password registry (opsional di `source_server.yml`) |
| `save_report` | `true` | Simpan output report ke `reports/YYYY-MM-DD/` |
| `report_base_dir` | `{{ playbook_dir }}/../reports` | Root folder report |
| `fail_on_error` | `true` | Exit non-zero setelah report ditulis jika ada host `FAILED`/`UNREACHABLE` pada distribute/pull |
| `ping_fail_on_error` | `false` | Default `false` agar `ping_all.yml` tetap selesai mencetak/menyimpan tabel tanpa abort |

---

## 📊 Reports (Partisi Harian)

Setiap eksekusi playbook (`ping_all.yml`, `docker_pull.yml`, `bali_distribute.yml`, `docker_distribute.yml`) otomatis mencetak tabel ringkasan ke terminal dan menyimpannya ke partisi harian:

```text
reports/
└── YYYY-MM-DD/
    ├── ping-YYYYMMDD-HHMMSS.txt
    ├── pull-YYYYMMDD-HHMMSS.txt
    ├── bali-dist-YYYYMMDD-HHMMSS.txt
    └── distribute-YYYYMMDD-HHMMSS.txt
```

Jika ada host yang `[ UNREACHABLE ]` atau `[ FAILED ]`, report menampilkan penyebabnya langsung di kolom `KETERANGAN / ALASAN` dan rincian lengkap di bagian `DETAIL KEGAGALAN:` (mis. `SSH Connection timed out`, `Auth SSH gagal (sshpass rc=5)`, `No space left on device`, `Connection reset by peer`, `Sudo auth gagal`, dsb.).

---

## 🩺 Troubleshooting

| Error | Penyebab | Solusi |
|---|---|---|
| `sshpass required` (di laptop) | sshpass belum install | `sudo apt install -y sshpass` |
| `sshpass: not found` (di server01) | sshpass belum install di server01 | `sshpass -p '<CIKEAS_SSH_PASSWORD>' ssh your_ssh_user@10.200.168.41 "sudo apt install -y sshpass"` |
| `permission denied` saat SCP ke Bali | server01 tidak bisa SSH ke Bali | Cek password di `bali_servers.yml`, cek dari server01 manual: `sshpass -p '<BALI_SSH_PASSWORD>' ssh your_ssh_user@10.18.200.201 echo ok` |
| `no space left` saat save | Disk `/tmp` server01 penuh | Bersihkan `/tmp` atau ganti `image_save_dir` ke partisi lain |
| `no space left` saat SCP | Disk tujuan penuh | Cek `df -h /data/docker_images` (Cikeas) atau `df -h /tmp` (Bali), hapus file lama |
| `docker load` gagal | File tar.gz corrupt | Hapus tar.gz di target, jalankan ulang Phase 3 |
| `permission denied` docker | User bukan grup docker | `sudo usermod -aG docker your_ssh_user` di server target |
| Bali `unreachable` | server01 tidak bisa SSH ke Bali | Test manual dari server01: `sshpass -p '<BALI_SSH_PASSWORD>' ssh your_ssh_user@10.18.200.201 echo ok` |
| `Connection reset by 10.200.168.41` | fail2ban server01 block IP | Tunggu ~10 menit, atau whitelist IP di server01 |

---

## 🧠 Cara Kerja Detail

### Kenapa Bali pakai `delegate_to`?

Laptop tidak bisa SSH ke server Bali sama sekali (tidak ada VPN/routing langsung). Solusinya:

- Semua task untuk Bali di-**delegate ke server01** Cikeas
- Server01 yang eksekusi `sshpass scp` dan `sshpass ssh` ke Bali
- Laptop hanya orchestrate: kirim perintah ke server01, server01 yang kerja

```
TANPA delegate_to (❌ tidak bisa):
  Laptop ──SSH──→ bali01   ← blocked, tidak ada routing

DENGAN delegate_to (✅ bisa):
  Laptop ──SSH──→ server01 ──SSH──→ bali01
  (Laptop minta server01 untuk push ke bali01)
```

### Idempoten & Integritas File

Playbook aman dijalankan berulang:
- `tar.gz` sudah ada di target **dengan ukuran byte identik** dengan file sumber? → skip SCP (jika beda ukuran, otomatis kirim ulang)
- Host Bali berbagi IP (`bali11/12`, `13/14`, `15/16`, `18/19`)? → hanya host primer yang transfer & load
- SCP selalu menulis ke `.tmp` lalu `mv -f` atomik dan cek `stat -c %s`
- Image sudah di-load? → skip `docker load`

### Serial SCP

| Playbook | Target | Default Serial | Override CLI | Catatan |
|---|---|---|---|---|
| `docker_distribute.yml` | Cikeas (`server02..14`) | `cikeas_serial: 2` | `-e cikeas_serial=4` | `server01` push ke Cikeas lain |
| `docker_distribute.yml` | Bali (`bali01..19`) | `bali_serial: 1` | `-e bali_serial=3` | `server01` push ke Bali (dedup shared IP) |
| `bali_distribute.yml` | Bali (`bali01..19`) | `bali_serial: 1` | `-e bali_serial=2` | SCP saja ke Bali |

Gunakan `bali_distribute.yml` jika hanya perlu SCP ke Bali tanpa `pull`/`save`/`load`.

---

## 📝 Catatan Operasional

- **Jangan jalankan banyak instance playbook bersamaan** — bisa flood server01 dan trigger fail2ban
- **`cleanup_tar: true` aktif secara default** di `group_vars/all.yml` agar `/data/docker_images` dan `/tmp` tidak penuh setelah image terverifikasi berhasil di-load; set `-e "cleanup_tar=false"` jika ingin mempertahankan file `tar.gz`
- Server01 punya **dual role**: source server (`pull`/`save`) + jump/push host (distribusi ke `server02..14` dan Bali)
- **Gunakan `bali_distribute.yml`** jika hanya perlu SCP ke Bali dan ingin kontrol serial satu per satu