# check-spec-server

Playbook Ansible **read-only** untuk mengaudit spesifikasi hardware & OS secara detail dari 1 hingga 100+ server — dengan klasifikasi 3 tipe (**Bare-Metal**, **Intel NUC**, dan **VM**) — lalu mengekspor laporan **HTML interaktif** di `reports/` yang sudah dilengkapi tombol **Export CSV**.

## Spesifikasi yang Dikumpulkan
1. **System, Chassis & BIOS:** Hostname, OS, kernel, uptime, klasifikasi 3 tipe (`Bare-Metal` / `Intel NUC` / `VM`) + detail hypervisor (`vmware`, `kvm`, `qemu`, dll.), manufacturer, product name, **System Serial Number**, UUID, asset tag, **Motherboard vendor/model/serial**, dan versi BIOS.
2. **CPU & Usage:** Model CPU, arsitektur, jumlah socket, physical cores, logical threads, max MHz, **pemakaian CPU live (%)**, dan **load average**.
3. **RAM (Total, Usage & Per-Keping DIMM):** Total GB, **used / available GB & persentase pemakaian**, swap, jumlah slot terpakai/tersedia, serta detail tiap slot (**kapasitas, merk/manufacturer, tipe DDR4/DDR5, speed MT/s, part number, serial**).
4. **Storage & Mountpoints (`df -h`):** Daftar disk fisik (`NVMe` / `SSD` / `HDD`, vendor, model, kapasitas GB, transport, **disk serial**), plus tabel partisi/mount ala `df -h` (`Mountpoint`, `Filesystem`, `Type`, `Size`, `Used`, `Avail`, `Use%` + progress bar warna kapasitas).
5. **GPU:** Deteksi **NVIDIA** (model, VRAM, driver, CUDA, serial/UUID, PCI bus) baik via `nvidia-smi` maupun PCI (`lspci`/sysfs walau driver belum terinstall), **Intel iGPU** (pada Intel NUC), **AMD**, serta menandai **BMC / Onboard VGA** (ASPEED/Matrox).
6. **Network:** Interface fisik, MAC address, IPv4, speed Mbps, dan status link.

---

## Quickstart

### 1. Isi `inventory/group_vars/all.yml` & `inventory/hosts.ini`
Salin dari `*.example` (file asli sudah di-ignore Git) lalu isi credential SSH/sudo dan daftar IP server di `[all_servers]`:

```ini
[all_servers]
192.168.100.1
192.168.100.2
nuc-01 ansible_host=192.168.100.3
```

### 2. Jalankan Audit
```bash
cd /home/rosemary/ansible-alqa/check-spec-server

# Audit semua server (100% read-only)
ansible-playbook playbooks/check-spec.yml

# Audit server tertentu saja
ansible-playbook playbooks/check-spec.yml --limit 192.168.100.1

# Opsional: izinkan install dmidecode & pciutils kalau di target belum ada (untuk detail merk RAM & PCI)
ansible-playbook playbooks/check-spec.yml -e "install_missing_tools=true"
```

---

## Output Laporan (`reports/`)
Setiap selesai dijalankan, otomatis terbentuk **1 file HTML** yang mudah dibaca di `reports/`:
- **`server-specs-<timestamp>.html`** — laporan visual interaktif offline:
  - KPI & filter **3 kategori server** (`All`, `Bare-Metal`, `Intel NUC`, `VM`, `With GPU`, `Unreachable`) + search box.
  - Mode tampilan **Card View** dan **Table View**.
  - Informasi **Storage & Mountpoints (`df -h`)** langsung terlihat di tiap server lengkap dengan `Size / Used / Avail / Use%`.
  - Panel **`htop` Live CPU, RAM & Top Processes** bergaya screenshot `htop` (meter per-core CPU user/sys/iowait, Mem/Swap bar, Tasks/Load, dan Top 10 proses) tampil langsung di tiap kartu server & PDF.
  - Panel **Bukti Terminal / Command Snapshot** (`uname -a`, `lscpu`, `free -h` + DIMM slots, `lsblk`, `df -h`, `nvidia-smi` / `lspci`) bergaya screenshot terminal gelap.
  - Arsitektur **data-driven JSON + client-side lazy render** (file HTML tetap ~590 baris walau mengaudit 50–100 server, dilengkapi pagination `20` server per halaman agar buka di browser cepat).
  - Tombol **Export PDF (Print)** untuk menyimpan dokumentasi PDF siap kirim ke klien (otomatis membuka seluruh `DETAIL LENGKAP` & `Bukti Terminal` saat dicetak), **checkbox pilih server** + tombol **`PDF`** di tiap kartu untuk export server tertentu saja, dan **Export CSV** (UTF-8 BOM untuk Excel/Google Sheets).
