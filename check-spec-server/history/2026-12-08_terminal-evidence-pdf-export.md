---
date: 2026-12-08
project: check-spec-server
tags: [devlog, ansible, pdf-export, terminal-snapshot, documentation]
status: done
---
# Bukti Terminal (Command Snapshot) & Export PDF pada `check-spec-server`

## Tujuan
Menambahkan bukti output terminal asli (`uname`, `lscpu`, `free -h`, `lsblk`, `df -h`, `nvidia-smi`/`lspci`) dalam tampilan terminal gelap serta tombol **Export PDF (Print)** yang siap dikirim ke user/klien.

## Perubahan
- `roles/collect_spec/files/collect_hw_spec.py`: tambah `collect_evidence(system_info)` & timestamp `collected_at` (tetap 100% read-only).
- `roles/export_report/templates/server-specs.html.j2`: tambah tombol **Export PDF (Print)**, tombol **Buka/Tutup Bukti Terminal**, grid `.term-window` bergaya screenshot terminal gelap dengan escaping `| e`, stylesheet `@media print` A4 (`print-color-adjust: exact`), serta handler `beforeprint`/`afterprint` untuk membuka otomatis semua snapshot terminal saat cetak PDF.
- `README.md`, `history.md`: dokumentasi fitur baru.

## Command penting
```bash
cd /home/rosemary/ansible-alqa/check-spec-server
ansible-playbook playbooks/check-spec.yml --syntax-check
```

## Verifikasi
- `--syntax-check` lulus (`exit 0`).
- `collect_hw_spec.py` menghasilkan `collected_at` dan 5 item `evidence`.
- End-to-end test lokal `ansible-playbook` menghasilkan `server-specs-*.html` valid dengan `@media print`, `.term-window`, `free -h`, `df -hT`, `lsblk -d`, dan 0 token Jinja.

## Rollback
```bash
git checkout -- check-spec-server/
```

## Catatan / TODO
- Jalankan `ansible-playbook playbooks/check-spec.yml`, buka HTML di browser, lalu klik **Export PDF (Print)** -> **Save as PDF**.

## Update 11:50 — Hapus URL Browser saat Save PDF & Perkaya Bukti RAM DIMM
- Set `@page { size: A4 portrait; margin: 0; }` + pembungkus `<table class="print-shell">` (`thead.print-spacer` & `tfoot.print-foot-spacer` tinggi 10mm, padding kiri-kanan 11mm) agar browser tidak mencetak URL preview (`127.0.0.1:3007/...`) dan tanggal pada PDF.
- Rapikan `<title>` menjadi `Server-Hardware-Spec-Audit-<ts>` dan ubah `.card` `@media print` menjadi `break-inside: auto` agar card panjang mengalir rapi antar halaman.
- Tambah ringkasan slot DIMM (`dmidecode -t memory`) di snapshot terminal `Memory Usage & DIMM Slots` pada `collect_hw_spec.py`.
- Re-verifikasi: `--syntax-check` & test lokal menghasilkan HTML valid dengan `@page margin: 0`, `.print-shell`, `.term-window`, dan 25 kolom CSV.

## Update 12:03 — Live CPU & RAM Usage + Snapshot `uptime && top -bn1`
- Tambah `sample_cpu_usage(0.5)` (`/proc/stat` + `/proc/loadavg`) ke `collect_cpu()` dan `used_gb`, `avail_gb`, `usage_pct`, `swap_total_gb`, `swap_used_gb` (`/proc/meminfo`) ke `collect_memory()`.
- Tambah snapshot terminal `Live CPU & RAM Usage (uptime & top)` (`uptime && top -bn1 | head -n 15`) ke `collect_evidence()` agar bukti pemakaian CPU & RAM muncul di HTML & PDF.
- Tampilkan bar pemakaian CPU & RAM (`.usage-meter` hijau/amber/merah) langsung di tile CPU & RAM pada Card View, di Table View, di ringkasan debug Ansible, serta di 5 kolom baru CSV (total 30 kolom).
- Verifikasi: `--syntax-check` & uji end-to-end lokal lulus (`ok=8, failed=0`, 30 kolom CSV, `.usage-meter` & `uptime && top -bn1` tampil di HTML).

## Update 12:12 — Screenshot `htop` Langsung Terlihat di Kartu Server & PDF
- Upgrade `sample_cpu_stats(0.5)` untuk mengumpulkan pemakaian CPU agregat & per-core (`user`, `sys`, `iowait`, `total`) dari `/proc/stat`.
- Tambah `collect_htop_snapshot()` (100% read-only, tanpa perlu install paket `htop` di server target) untuk menangkap bar per-core CPU, detail bar Memori (Used/Buffers/Cache) & Swap, Tasks/Load/Uptime, dan Top 10 proses (`ps --sort=-%cpu`).
- Render window screenshot `htop` berwarna penuh (`.htop-window`) langsung terbuka di setiap kartu server agar pemakaian CPU & RAM langsung terlihat di layar maupun di PDF.
- Verifikasi: `--syntax-check`, uji lokal `ansible-playbook`, dan render test 20-core VM lulus bersih.

## Update 12:26 — Auto-Open DETAIL LENGKAP saat PDF, Pilih Server Export, & Modularisasi `partials/`
- Pecah `server-specs.html.j2` (~970 baris) menjadi shell 89 baris + `partials/{report.css,server-card.html.j2,server-table.html.j2,report.js}` (58–330 baris per file).
- Perbaiki `prepareForPrint()` dengan `isPrintPrepared` guard agar membuka **semua** `<details>` (`DETAIL LENGKAP` dan `BUKTI TERMINAL`) pada kartu yang dicetak, lalu mengembalikan statusnya di `afterprint`.
- Tambah checkbox pilih server (`.host-pick` sync Card & Table view), tombol `Pilih Tampil` / `Reset Pilihan`, dan tombol **`PDF`** 1-klik di setiap server card untuk mencetak atau mengexport CSV server tertentu saja (menyembunyikan KPI fleet total otomatis via `body.print-subset`).
- Verifikasi: `--syntax-check` & end-to-end lokal `ansible-playbook` lulus (0 token Jinja, 30 kolom CSV OK).

## Update 12:38 — Refactor Opsi 1 (Data-Driven JSON + Client-Side Lazy Render)
- Hilangkan duplikasi loop SSR Jinja2 (`server-specs.csv.j2` + `partials/{server-card,server-table}.html.j2`); Ansible kini hanya menyisipkan 1 baris JSON `#reportData`.
- `partials/report.js` merender hanya mode view yang aktif (Card atau Table), pagination `20` server per halaman, lazy-hydrate `DETAIL LENGKAP` & `Bukti Terminal`, serta auto-hydrate + buka semua `<details>` saat cetak PDF dan membangun CSV 30 kolom langsung di browser.
- Verifikasi: ukuran HTML hasil generate menjadi konstan ~594 baris (berapapun jumlah servernya); lulus `node --check`, `--syntax-check`, real `ansible-playbook`, serta uji runtime Node.js 50 server (`pagination=20`, XSS `<script>` escaped, `98` `<details>` hydrated saat print, `51` baris x `30` kolom CSV).
