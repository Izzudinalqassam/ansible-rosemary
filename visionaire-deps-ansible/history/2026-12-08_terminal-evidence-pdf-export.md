---
date: 2026-12-08
project: visionaire-deps-ansible
tags: [devlog, ansible, verify-dependencies, pdf-export, terminal-snapshot]
status: done
---
# Bukti Terminal (Command Snapshot) & Export PDF pada `verify-dependencies.yml`

## Tujuan
Menambahkan bukti output terminal asli (`python3 --version`, `docker --version`, `systemctl is-active docker`, `docker-compose --version`, `nvidia-smi`, `apt-mark showhold`) bergaya screenshot terminal gelap serta tombol **Export PDF (Print)** untuk dokumentasi ke user/klien.

## Perubahan
- `roles/verify_deps/tasks/main.yml`: capture timestamp `audit_time`, full `nvidia-smi` (`verify_nvidia_smi_full`), dan daftar `apt-mark showhold` (`verify_nvidia_hold_list`), lalu bangun array `evidence` di dalam `verify_audit`.
- `roles/verify_deps/templates/deps-audit.html.j2`: tambah window terminal gelap `.term-window`, tombol **Buka/Tutup Bukti Terminal**, tombol **Export PDF (Print)**, stylesheet `@media print` A4 (`print-color-adjust: exact`, full-width agar tabel `nvidia-smi` tidak terpotong), serta handler `beforeprint`/`afterprint`.
- `README.md`, `history.md`: dokumentasi fitur baru.

## Command penting
```bash
cd /home/rosemary/ansible-alqa/visionaire-deps-ansible
ansible-playbook playbooks/verify-dependencies.yml --syntax-check
ansible-playbook playbooks/full-deploy.yml --syntax-check
```

## Verifikasi
- `--syntax-check` untuk `verify-dependencies.yml` & `full-deploy.yml` lulus (`exit 0`).
- Test lokal `ansible-playbook` menghasilkan `deps-audit-*.html` valid dengan `@media print`, `term-window`, `docker --version`, `docker-compose --version`, 16 kolom CSV, dan 0 token Jinja.
- Synthetic render test GPU memverifikasi tabel 80-kolom `nvidia-smi` & daftar hold NVIDIA tampil bersih di `.term-window`.

## Rollback
```bash
git checkout -- visionaire-deps-ansible/
```

## Catatan / TODO
- Jalankan `ansible-playbook playbooks/verify-dependencies.yml`, buka `reports/deps-audit-<timestamp>.html` di browser, lalu klik **Export PDF (Print)** -> **Save as PDF**.

## Update 11:50 — Hapus URL Browser (`127.0.0.1:3007/...`) saat Save PDF
- Set `@page { size: A4 portrait; margin: 0; }` + pembungkus `<table class="print-shell">` (`thead.print-spacer` & `tfoot.print-foot-spacer` tinggi 10mm, padding kiri-kanan 11mm) sehingga URL `127.0.0.1:3007/...`, path file, dan tanggal bawaan browser hilang otomatis saat Save as PDF.
- Rapikan `<title>` menjadi `VisionAIre-Dependencies-Audit-<ts>` untuk nama file PDF default yang lebih bersih, serta ubah `.card` `@media print` menjadi `break-inside: auto`.
- Re-verifikasi: `--syntax-check` & test lokal menghasilkan HTML valid dengan `@page margin: 0`, `.print-shell`, `.term-window`, dan 16 kolom CSV.

## Update 12:26 — Pilih Server Export (PDF/CSV), Auto-Open saat PDF, & Modularisasi `partials/`
- Pecah `deps-audit.html.j2` menjadi shell 88 baris + `partials/{report.css,host-card.html.j2,host-table.html.j2,report.js}` (62–249 baris per file).
- Tambah checkbox pilih server (`.host-pick` sync Card & Table view), tombol `Pilih Tampil` / `Reset Pilihan`, dan tombol **`PDF`** 1-klik per host (`body.print-subset` menyembunyikan KPI fleet global saat export sebagian/1 host).
- Guard `isPrintPrepared` pada `prepareForPrint()` agar `beforeprint` tidak menimpa state awal dan semua `<details>` terbuka otomatis di PDF.
- Verifikasi: `--syntax-check` & end-to-end lokal `ansible-playbook` lulus (0 token Jinja, 16 kolom CSV OK).
