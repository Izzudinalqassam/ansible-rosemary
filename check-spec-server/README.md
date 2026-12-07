# check-spec-server

Playbook Ansible **read-only** untuk mengaudit spesifikasi hardware & OS secara detail dari 1 hingga 100+ server — mencakup **Bare-Metal Server**, **Intel NUC / Mini PC**, maupun **VM** — lalu otomatis mengekspor laporan ke **4 format** di `reports/`.

## Spesifikasi yang Dikumpulkan
1. **System, Chassis & BIOS:** Hostname, OS, kernel, uptime, form factor (`Bare-Metal Server` / `Intel NUC / Mini PC` / `Virtual Machine`), manufacturer, product name, **System Serial Number**, UUID, asset tag, **Motherboard vendor/model/serial**, dan versi BIOS.
2. **CPU:** Model CPU, arsitektur, jumlah socket, physical cores, logical threads, dan max MHz.
3. **RAM (Total & Per-Keping DIMM):** Total GB, jumlah slot terpakai/tersedia, serta detail tiap slot (**kapasitas, merk/manufacturer, tipe DDR4/DDR5, speed MT/s, part number, serial**).
4. **Storage:** Daftar disk fisik (`NVMe` / `SSD` / `HDD`, vendor, model, kapasitas GB, transport, **disk serial**), plus ringkasan filesystem mounts (`/` & `/data`).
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
Setiap selesai dijalankan, otomatis terbentuk **4 file** di `reports/`:
- **`server-specs-<timestamp>.csv`** — siap dibuka di **Excel / Google Sheets**.
- **`server-specs-<timestamp>.md`** — ringkasan fleet + rincian tabel per server (DIMM RAM, Disk, GPU, NIC).
- **`server-specs-<timestamp>.html`** — laporan visual interaktif offline (filter `All / Bare-Metal / Intel NUC / With GPU / Unreachable`, search IP/serial/merk RAM/CPU/GPU, detail per server, dan tombol **Download CSV**).
- **`server-specs-<timestamp>.json`** — JSON mentah terstruktur untuk integrasi/skrip lanjutan.
