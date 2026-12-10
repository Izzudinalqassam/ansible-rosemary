---
date: 2026-12-10
project: ansible-node-healthcheck
tags: [devlog, ansible, reports, partitioning]
status: done
---
# Partisi Folder Harian Otomatis untuk Reports

## Tujuan
Menyimpan laporan healthcheck dan auto-restart ke dalam subfolder partisi tanggal otomatis (`reports/YYYY-MM-DD/`) supaya file harian tidak menumpuk di satu folder.

## Perubahan
- `roles/check_master_streams/tasks/main.yml` — hitung `run_date_dir`, `run_file_ts`, dan `report_dir` dari `run_timestamp`, buat direktori `{{ report_dir }}` sebelum menulis `check-{{ run_file_ts }}.txt`.
- `roles/verify_restarted_nodes/tasks/main.yml` — pastikan `{{ report_dir }}` tersedia dan arahkan kedua `ansible.builtin.copy` (`all-healthy` maupun `pre-check + post-check`) ke `{{ report_dir }}/healthcheck-{{ run_file_ts }}.txt`.
- `README.md` & `SYSTEM_MAP.md` — perbarui dokumentasi jalur file output partisi harian.

## Command penting
```bash
ansible-playbook --syntax-check playbooks/check_and_restart.yml playbooks/check_nodes.yml playbooks/ping_all.yml
ansible-playbook playbooks/check_nodes.yml
ansible-playbook playbooks/check_and_restart.yml
```

## Verifikasi
- `--syntax-check` lulus untuk ketiga playbook.
- `git check-ignore -v` mengonfirmasi `reports/2026-12-10/check-test.txt` otomatis ter-ignore.
- Simulasi lokal `check_nodes.yml` & `check_and_restart.yml` menghasilkan folder `reports/2026-12-10/` beserta file `check-*.txt` dan `healthcheck-*.txt`.

## Rollback
Kembalikan `dest:` ke `{{ playbook_dir }}/../reports/...` di kedua role jika ingin menonaktifkan partisi harian.

## Catatan / TODO
- [[2026-12-09_init-ansible-node-healthcheck]]

---

## Update 16:56 — Penamaan File Report Pakai Jam Selesai Eksekusi

### Tujuan
Memastikan nama file laporan di `reports/YYYY-MM-DD/` mencantumkan jam-menit-detik selesai eksekusi (`YYYY-MM-DD_HH-MM-SS`) agar mudah dibaca dan sesuai waktu selesai playbook.

### Perubahan
- `roles/check_master_streams/tasks/main.yml` — ambil `report_finish_ts` (`%Y-%m-%d_%H-%M-%S`) tepat sebelum menulis `check_{{ report_finish_ts }}.txt`.
- `roles/verify_restarted_nodes/tasks/main.yml` — gabungkan penyimpanan laporan ke satu blok di akhir Phase 3 tepat setelah ringkasan selesai, memakai `healthcheck_{{ report_finish_ts }}.txt`.
- `README.md` & `SYSTEM_MAP.md` — perbarui format nama file report.

### Verifikasi
- `--syntax-check` lulus untuk semua playbook.
- Simulasi lokal `check_nodes.yml` & `check_and_restart.yml` menghasilkan file dengan jam selesai eksekusi (`≥ verify_timestamp`) di `reports/2026-12-10/`.
