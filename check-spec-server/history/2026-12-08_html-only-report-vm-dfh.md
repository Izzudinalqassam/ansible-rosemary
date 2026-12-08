---
date: 2026-12-08
project: check-spec-server
tags: [devlog, ansible, html-report, hardware-audit, storage]
status: done
---
# Upgrade Report HTML-Only, Klasifikasi VM/NUC/Bare-Metal, Mount df -h, dan Export CSV

## Tujuan
Menjadikan output `check-spec-server` fokus ke 1 file HTML yang mudah dibaca, menambahkan klasifikasi 3 tipe server (`Bare-Metal`, `Intel NUC`, `VM`), menampilkan detail partisi ala `df -h`, serta menyediakan tombol Export CSV langsung dari browser.

## Perubahan
- `roles/collect_spec/files/collect_hw_spec.py`: tambah field `server_type` (`Bare-Metal`, `Intel NUC`, `VM`) dengan deteksi `systemd-detect-virt` + fallback DMI hypervisor; tambah `fmt_size_h()` dan field `size_h`, `used_h`, `avail_h`, `use_pct_num` di `storage.mounts` + filter noise mount `/snap/`, `/var/lib/docker/`, dll.
- `roles/export_report/templates/server-specs.csv.j2`: tambah kolom `server_type` setelah `hostname`.
- `roles/export_report/tasks/main.yml`: hapus penulisan `.csv`, `.md`, dan `.json` ke disk (hanya tulis `reports/server-specs-<ts>.html` sementara CSV dirender in-memory ke `csv_text`); tambah `fleet_vm_count`.
- `roles/export_report/templates/server-specs.md.j2`: dihapus karena tidak digunakan lagi.
- `roles/export_report/templates/server-specs.html.j2`: desain ulang UI agar lebih ringkas & jelas — KPI & filter 3 kategori (`Bare-Metal`, `Intel NUC`, `VM`, `With GPU`, `Unreachable`), toggle **Card View / Table View**, tabel `df -h` lengkap dengan progress bar warna kapasitas langsung di tiap card, serta tombol **Export CSV** (filtered & all, UTF-8 BOM `\uFEFF`).
- `SYSTEM_MAP.md`, `README.md`, `history.md`: sinkronisasi dokumentasi.

## Command penting
```bash
cd /home/rosemary/ansible-alqa/check-spec-server
ansible-playbook playbooks/check-spec.yml --syntax-check
ANSIBLE_BECOME=false ansible-playbook -i /tmp/test_spec_inv.ini playbooks/check-spec.yml -e "spec_report_dir=/tmp/test-spec-reports ansible_become=false"
```

## Verifikasi
- `--syntax-check` lulus.
- `python3 roles/collect_spec/files/collect_hw_spec.py` menghasilkan `server_type: VM` dan field `df -h` (`size_h`, `used_h`, `avail_h`, `use_pct_num`).
- End-to-end test lokal ke `localhost` (`ok=8, failed=0`) hanya menulis 1 file `server-specs-*.html` tanpa `.csv`/`.md`/`.json` di folder report, dan validasi script memastikan 0 token Jinja tersisa + `csvPayload` valid 25 kolom.
- Synthetic 4-host render test memverifikasi `Bare-Metal`, `Intel NUC`, `VM`, `UNREACHABLE`, progress bar warna `<70%` / `70-84%` / `>=85%`, dan konsistensi 5 baris CSV.

## Rollback
```bash
git checkout -- check-spec-server/
```

## Catatan / TODO
- Jalankan ulang `ansible-playbook playbooks/check-spec.yml` ke server inventory (mis. `192.168.103.88`) untuk melihat laporan HTML baru beserta mount `df -h` dan badge `VM`.
