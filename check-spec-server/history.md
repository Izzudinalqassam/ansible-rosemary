# History

## 2026-12-08 12:38 — Refactor laporan HTML ke Data-Driven JSON + Client-Side Lazy Render (Opsi 1)
- **Status:** done
- **Diubah:** `roles/export_report/tasks/main.yml`, `roles/export_report/templates/server-specs.html.j2`, `roles/export_report/templates/partials/{report.css,report.js}` (hapus `server-specs.csv.j2` & `partials/{server-card,server-table}.html.j2`) — ganti SSR Jinja per server dengan 1 baris `#reportData` JSON + renderer JS client-side (`esc()`, render hanya view aktif, pagination `20`/halaman, lazy `<details>`, builder CSV 30 kolom & auto-hydrate semua `<details>` saat PDF print).
- **Blocker:** none
- **Last State / Next Step:** Output HTML turun dari 1.308 baris (1 server) / puluhan ribu baris (50 server) menjadi konstan ~594 baris; lulus `node --check`, `--syntax-check`, real `ansible-playbook`, dan runtime test 50 server (pagination, XSS escape, 98 `<details>` print hydrate, 51 baris x 30 kolom CSV).

## 2026-12-08 12:26 — Auto-open DETAIL LENGKAP saat PDF, pilih server export (PDF/CSV), & modularisasi HTML partials
- **Status:** done
- **Diubah:** `roles/export_report/templates/server-specs.html.j2`, `roles/export_report/templates/partials/{report.css,server-card.html.j2,server-table.html.j2,report.js}`, `SYSTEM_MAP.md`, `README.md` — pecah template ~970 baris menjadi shell 89 baris + 4 partials modular (`partials/`), perbaiki `prepareForPrint()` agar membuka SEMUA `<details>` (`DETAIL LENGKAP` + `BUKTI TERMINAL`) dengan guard `isPrintPrepared`, tambah checkbox pilih server + `Pilih Tampil`/`Reset Pilihan` + tombol `PDF` per kartu untuk export PDF/CSV server tertentu.
- **Blocker:** none
- **Last State / Next Step:** `--syntax-check` & uji end-to-end `ansible-playbook` lokal lulus (HTML valid memuat `partials/*`, auto-expand `<details>`, subset print, 30-col CSV; semua file template 58–330 baris). Siap dijalankan ke fleet target.

## 2026-12-08 12:12 — Tambah screenshot `htop` interaktif langsung di tiap card server & PDF
- **Status:** done
- **Diubah:** `roles/collect_spec/files/collect_hw_spec.py`, `roles/export_report/templates/server-specs.html.j2`, `README.md` — ubah `sample_cpu_usage()` ke `sample_cpu_stats()` (agregat + per-core `user/sys/iowait`), tambah `collect_htop_snapshot()` (`Mem` + Buffers/Cache bar, `Swp` bar, `Tasks/Load/Uptime`, dan Top 10 proses via `ps`), serta tampilkan window screenshot `htop` berwarna penuh langsung terlihat di setiap kartu server (otomatis tercetak ke PDF).
- **Blocker:** none
- **Last State / Next Step:** `--syntax-check`, uji end-to-end lokal, dan render test 20-core VM lulus (`htop-window`, `htop-cores`, `htop-procs`, CSV 30 kolom, `@page margin: 0` OK). Siap dijalankan ulang user ke server target.

## 2026-12-08 12:03 — Tambah live CPU & RAM usage (progress bar, CSV 30 kolom, & screenshot `uptime && top -bn1`)
- **Status:** done
- **Diubah:** `roles/collect_spec/files/collect_hw_spec.py`, `roles/collect_spec/tasks/main.yml`, `roles/export_report/templates/{server-specs.csv.j2,server-specs.html.j2}`, `README.md` — sampling pemakaian CPU real-time (`/proc/stat` + `/proc/loadavg`) dan RAM/Swap (`/proc/meminfo`: `used_gb`, `avail_gb`, `usage_pct`), tambah snapshot terminal `Live CPU & RAM Usage (uptime & top)` (`uptime && top -bn1 | head -n 15`), tampilkan bar usage CPU & RAM di Card/Table view serta output console Ansible, dan tambah 5 kolom usage ke CSV (30 kolom).
- **Blocker:** none
- **Last State / Next Step:** Lulus `--syntax-check` & uji end-to-end lokal (`ok=8, failed=0`, HTML valid dengan `.usage-meter`, `Live CPU & RAM Usage`, `@page margin: 0`, CSV 30 kolom). Siap dijalankan user ke server target.

## 2026-12-08 11:50 — Hapus URL browser saat Save PDF (`@page margin: 0`) & perkaya bukti RAM DIMM
- **Status:** done
- **Diubah:** `roles/export_report/templates/server-specs.html.j2`, `roles/collect_spec/files/collect_hw_spec.py` — set `@page { size: A4 portrait; margin: 0; }` + `.print-shell` table spacer (margin A4 10mm/11mm tetap rapi tanpa memunculkan URL `127.0.0.1:3007/...` di header/footer PDF), rapikan `<title>`, dan tambahkan ringkasan slot DIMM RAM ke snapshot terminal Memory.
- **Blocker:** none
- **Last State / Next Step:** `--syntax-check` & uji end-to-end lokal lulus (`@page margin: 0`, `.print-shell`, `.term-window`, CSV 25 kolom OK). Perlu re-run `ansible-playbook playbooks/check-spec.yml` agar file `.html` baru terbentuk dengan perubahan ini.

## 2026-12-08 11:18 — Tambah Bukti Terminal (Command Snapshot) & Export PDF (`@media print`)
- **Status:** done
- **Diubah:** `roles/collect_spec/files/collect_hw_spec.py`, `roles/export_report/templates/server-specs.html.j2`, `README.md` — tambah `collect_evidence()` read-only (`uname`, `lscpu`, `free -h`, `lsblk`, `df -h`, `nvidia-smi`/`lspci`) dengan cap waktu `collected_at`, window terminal gelap bergaya screenshot per server, tombol **Buka/Tutup Bukti Terminal**, tombol **Export PDF (Print)** + stylesheet `@media print` A4, serta hook `beforeprint`/`afterprint` yang otomatis membuka bukti terminal seluruh server yang tampil.
- **Blocker:** none
- **Last State / Next Step:** Lulus `--syntax-check`, test `collect_hw_spec.py` & end-to-end `ansible-playbook` lokal (`failed=0`), HTML tervalidasi memuat `@media print`, `term-window`, `free -h`, `df -hT`, `lsblk -d`, dan 0 token Jinja tersisa. Siap dipakai untuk dokumentasi PDF ke klien.

## 2026-12-08 10:26 — Upgrade report HTML-only, 3 kategori server (Bare-Metal/Intel NUC/VM), df -h mounts, & Export CSV
- **Status:** done
- **Diubah:** `roles/collect_spec/files/collect_hw_spec.py`, `roles/export_report/tasks/main.yml`, `roles/export_report/templates/{server-specs.html.j2,server-specs.csv.j2}`, `SYSTEM_MAP.md`, `README.md` (hapus `server-specs.md.j2`) — tambah `server_type` 3 kelas (`Bare-Metal`, `Intel NUC`, `VM` + DMI hypervisor fallback), format mount ala `df -h` (`size_h`, `used_h`, `avail_h`, `use_pct_num`), ubah output disk ke 1 file `.html` saja dengan UI Card/Table view, panel `df -h` + progress bar langsung terlihat di tiap card, serta tombol Export CSV (filtered & all) di browser.
- **Blocker:** none
- **Last State / Next Step:** Lulus `--syntax-check`, test end-to-end `ansible-playbook` lokal (terbentuk hanya 1 file `.html`, `failed=0`), dan render test 4-host (`Bare-Metal`, `Intel NUC`, `VM`, `UNREACHABLE`, `df -h` & CSV 25 kolom). Siap dijalankan user ke fleet `192.168.103.88` dst.

## 2026-12-07 19:28 — Fix type str round(1) pada export_report
- **Status:** done
- **Diubah:** `roles/export_report/templates/{server-specs.md.j2,server-specs.html.j2}`, `roles/export_report/tasks/main.yml` — tambahkan `| float` sebelum `| round(1)` pada `fleet_total_ram_gb` dan `fleet_total_disk_gb` (karena `set_fact` Ansible menyimpan hasil template sebagai `str`).
- **Blocker:** none
- **Last State / Next Step:** End-to-end run `ansible-playbook playbooks/check-spec.yml` di `localhost` lulus 100% (`ok=11 failed=0`, 4 file report CSV/MD/HTML/JSON terbentuk bersih). Siap dijalankan ulang ke `192.168.103.88` dan seluruh fleet.

## 2026-12-07 19:10 — Inisialisasi project check-spec-server (Audit Hardware Fleet)
- **Status:** done
- **Diubah:** `ansible.cfg`, `.gitignore`, `SYSTEM_MAP.md`, `README.md`, `inventory/{hosts.ini,group_vars/all.yml}.example`, `playbooks/check-spec.yml`, `roles/collect_spec/{files/collect_hw_spec.py,tasks/main.yml}`, `roles/export_report/{tasks/main.yml,templates/server-specs.{csv,md,html}.j2}` — bangun playbook audit hardware read-only (System/Board Serial, CPU, RAM per DIMM/merk, Storage/Disk serial, GPU NVIDIA/Intel iGPU/BMC, NIC) dengan export otomatis ke 4 format (`CSV`, `Markdown`, `HTML`, `JSON`).
- **Blocker:** none
- **Last State / Next Step:** Playbook lulus `--syntax-check` & `--list-tasks`, script collector `collect_hw_spec.py` diuji langsung di mesin lokal, dan render 4 format report tervalidasi pada campuran data lokal + mock Bare-Metal Dell R740 + mock Intel NUC + unreachable host. Siap diisi IP & credential di `inventory/` untuk audit ke server target.
