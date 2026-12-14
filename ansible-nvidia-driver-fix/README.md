# 🛠️ ansible-nvidia-driver-fix

Otomasi Ansible untuk mendiagnosis dan memperbaiki error driver NVIDIA secara massal di banyak server GPU Ubuntu sekaligus — **idempotent**, **rolling batch (`serial`)**, dan **aman untuk container Docker GPU**.

---

## 🎯 Masalah yang Ditangani

| Kondisi `nvidia-smi` | Status Diagnosa | Aksi Otomatis Ansible |
|---|---|---|
| `nvidia-smi` normal (exit 0) | `OK` | Tidak reboot & tidak reinstall; hanya terapkan `apt-mark hold` + blacklist `unattended-upgrades` jika belum ter-hold (`enforce_hold_on_healthy: true`) |
| `NVML: Driver/library version mismatch` | `MISMATCH` | **Reboot server** → verifikasi `nvidia-smi` → **`apt-mark hold`** + blacklist `unattended-upgrades`. Jika pasca-reboot masih gagal, otomatis eskalasi ke clean reinstall (`escalate_mismatch_to_reinstall: true`) |
| `NVIDIA-SMI has failed because it couldn't communicate with the NVIDIA driver` | `COMM_FAILED` | Tunggu apt lock → pasang `ubuntu-drivers-common`, `dkms`, `build-essential`, `linux-headers-$(uname -r)` → deteksi driver rekomendasi sesuai GPU & cek `apt-cache` → **unhold & purge bersih paket driver lama** → install driver rekomendasi → cek DKMS → **reboot** → verifikasi → **`apt-mark hold`** |
| Binary `nvidia-smi` belum ada / terhapus | `NO_DRIVER` | Sama seperti alur `COMM_FAILED` (install bersih driver rekomendasi sesuai GPU → reboot → hold) |
| Error lain (mis. `GPU is lost` / hardware) | `OTHER_ERROR` | Default **`SKIP (MANUAL CHECK)`** agar aman; bisa dioverride dengan `-e fix_other_errors=reboot` atau `reinstall` |
| Tidak ada GPU NVIDIA (CPU-only / Mini PC) | `NO_GPU` | **Skip** otomatis (deteksi via `/sys/bus/pci/devices` vendor `0x10de`) |

> **Keamanan Docker / VisionAIre:** Proses purge pada `COMM_FAILED` / `NO_DRIVER` hanya menghapus paket driver (`nvidia-driver-*`, `nvidia-dkms-*`, `libnvidia-*`, dll.) dan **secara eksplisit mengecualikan** `nvidia-docker*`, `nvidia-container-*`, dan `libnvidia-container*` agar runtime GPU Docker tidak ikut terhapus.

---

## 🚀 Quick Start

### 1. Siapkan inventory & group_vars (sekali saja)

```bash
cd ansible-nvidia-driver-fix

cp inventory/hosts.ini.example inventory/hosts.ini
cp inventory/group_vars/all.yml.example inventory/group_vars/all.yml
```

Isi IP server di `inventory/hosts.ini` dan credential SSH/sudo di `inventory/group_vars/all.yml`.
*(Kedua file tersebut sudah di-gitignore agar credential tidak ter-commit.)*

### 2. Test koneksi SSH & sudo

```bash
ansible-playbook playbooks/ping_all.yml
```

### 3. Cek status seluruh fleet dulu (Read-Only, aman)

```bash
ansible-playbook playbooks/check_nvidia.yml
```

Playbook ini tidak mengubah sistem sama sekali dan menampilkan tabel status tiap server (`OK`, `MISMATCH`, `COMM_FAILED`, `NO_DRIVER`, `NO_GPU`, status `HOLD`, dan paket rekomendasi).

### 4. Simulasi perbaikan (Dry-Run)

```bash
ansible-playbook playbooks/fix_nvidia.yml -e "dry_run=true"
```

### 5. Jalankan perbaikan otomatis

```bash
# Jalankan ke semua server (rolling 5 server per batch secara default)
ansible-playbook playbooks/fix_nvidia.yml

# Atau uji coba di 1-2 server dulu
ansible-playbook playbooks/fix_nvidia.yml --limit server01,server02
```

---

## ⚙️ Opsi & Variasi Pemakaian

```bash
# Ubah ukuran batch reboot/reinstall paralel (mis. 3 server per gelombang)
ansible-playbook playbooks/fix_nvidia.yml -e "fix_serial=3"

# Paksa versi driver seragam untuk semua server yang direinstall (mis. 550)
ansible-playbook playbooks/fix_nvidia.yml -e "nvidia_driver_version=550"

# Pilih varian driver: recommended (default) | auto | open | proprietary
ansible-playbook playbooks/fix_nvidia.yml -e "nvidia_driver_flavor=proprietary"

# Matikan eskalasi otomatis MISMATCH -> reinstall jika hanya mau reboot saja
ansible-playbook playbooks/fix_nvidia.yml -e "escalate_mismatch_to_reinstall=false"

# Kelola hold/unhold secara mandiri tanpa reboot
ansible-playbook playbooks/hold_nvidia.yml
ansible-playbook playbooks/hold_nvidia.yml -e "nvidia_hold_action=unhold" --limit server01
```

---

## 📁 Struktur Folder

```text
ansible-nvidia-driver-fix/
├── ansible.cfg
├── .gitignore
├── README.md
├── SYSTEM_MAP.md
├── history.md
├── history/
├── inventory/
│   ├── hosts.ini.example
│   └── group_vars/all.yml.example
├── playbooks/
│   ├── ping_all.yml          # Cek SSH + sudo
│   ├── check_nvidia.yml      # Audit read-only
│   ├── fix_nvidia.yml        # Auto-diagnose & auto-fix (mismatch + reinstall + hold)
│   └── hold_nvidia.yml       # Hold / unhold mandiri
├── roles/
│   ├── nvidia_diagnose/      # Deteksi GPU & klasifikasi error nvidia-smi
│   ├── nvidia_fix_mismatch/  # Reboot -> verify -> hold (+ eskalasi reinstall)
│   ├── nvidia_fix_reinstall/ # Lock wait -> prereq -> recommended -> purge -> install -> reboot -> hold
│   ├── nvidia_hold/          # apt-mark hold/unhold + /etc/apt/apt.conf.d/99nvidia-hold-unattended
│   └── nvidia_report/        # Tabel ringkasan terminal & simpan report harian
├── logs/                     # Runtime ansible.log (gitignored)
└── reports/                  # Output laporan per tanggal YYYY-MM-DD/ (gitignored)
```

---

## 🔍 Troubleshooting Jika Status `FAILED`

Jika setelah `reinstall` + `reboot` masih muncul `[ FAILED ]`, cek bagian `DIAGNOSTICS:` di akhir tabel output:

1. **`Secure Boot ENABLED`**
   Modul kernel NVIDIA yang di-build lokal via DKMS akan ditolak oleh kernel Linux jika Secure Boot aktif dan MOK key belum di-enroll.
   **Solusi:** Matikan Secure Boot di BIOS server atau enroll MOK key lalu reboot.
2. **Error `GPU has fallen off the bus` / `No devices were found`**
   Biasanya masalah hardware (riser/PCIe/power GPU), bukan driver. Cek kabel power GPU, slot PCIe, atau temperatur server.
3. **Repository `apt` lambat atau `ubuntu-drivers` tidak punya rekomendasi**
   Jalankan dengan pin versi eksplisit: `-e "nvidia_driver_version=550"`.
