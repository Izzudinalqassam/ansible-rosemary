# History

## 2026-12-09 10:35 — Hapus terminal snapshot `NVIDIA Docker Runtime & Package Hold` dari report deps-audit
- **Status:** done
- **Diubah:** `roles/verify_deps/tasks/main.yml`, `README.md` — hapus task `verify_nvidia_hold_list` dan blok bukti terminal `docker info | grep -i runtimes && apt-mark showhold | grep -E 'nvidia|libnvidia'` agar laporan PDF/HTML ringkas (status Hold & Runtime tetap dicek dan tampil di tile ringkasan).
- **Blocker:** none
- **Last State / Next Step:** Lulus `--syntax-check` dan `git diff --check`. Siap re-run `ansible-playbook playbooks/verify-dependencies.yml`.

## 2026-12-08 12:38 — Refactor laporan HTML ke Data-Driven JSON + Client-Side Lazy Render (Opsi 1)
- **Status:** done
- **Diubah:** `roles/verify_deps/tasks/main.yml`, `roles/verify_deps/templates/deps-audit.html.j2`, `roles/verify_deps/templates/partials/{report.css,report.js}` (hapus `deps-audit.csv.j2` & `partials/{host-card,host-table}.html.j2`) — ganti SSR Jinja per host dengan 1 baris `#reportData` JSON + renderer JS client-side (`esc()`, render hanya view aktif, pagination `20`/halaman, lazy `Bukti Terminal`, builder CSV 16 kolom & auto-hydrate semua `<details>` saat PDF print).
- **Blocker:** none
- **Last State / Next Step:** Output HTML menjadi konstan ~464 baris (berapapun jumlah host); lulus `node --check`, `--syntax-check`, real `ansible-playbook`, dan runtime test 50 server (pagination, XSS escape, 49 `<details>` print hydrate, 51 baris x 16 kolom CSV).

## 2026-12-08 12:26 — Tambah pilih server export (PDF/CSV), auto-open bukti saat PDF, & modularisasi HTML partials
- **Status:** done
- **Diubah:** `roles/verify_deps/templates/deps-audit.html.j2`, `roles/verify_deps/templates/partials/{report.css,host-card.html.j2,host-table.html.j2,report.js}`, `SYSTEM_MAP.md`, `README.md` — pecah template menjadi shell 88 baris + 4 partials modular (`partials/`, 62–249 baris/file), tambah checkbox pilih server + `Pilih Tampil`/`Reset Pilihan` + tombol `PDF` per host untuk export server tertentu, serta `isPrintPrepared` guard agar semua `<details>` otomatis terbuka saat print.
- **Blocker:** none
- **Last State / Next Step:** `--syntax-check` & uji end-to-end lokal lulus (`deps-audit-*.html` tervalidasi dengan `partials/*`, subset print, auto-expand `<details>`, dan 16-col CSV). Siap dijalankan ke fleet target.

## 2026-12-08 11:50 — Hapus URL browser (`127.0.0.1:3007/...`) saat export PDF (`@page margin: 0`)
- **Status:** done
- **Diubah:** `roles/verify_deps/templates/deps-audit.html.j2` — set `@page { size: A4 portrait; margin: 0; }` + `.print-shell` table spacer (`10mm` atas/bawah, `11mm` kiri/kanan) agar URL browser, path file, dan timestamp header/footer hilang otomatis saat Save as PDF tanpa mengubah tampilan layar, serta rapikan `<title>`.
- **Blocker:** none
- **Last State / Next Step:** `--syntax-check` & uji end-to-end lokal lulus (`@page margin: 0`, `.print-shell`, `.term-window`, CSV 16 kolom OK). Perlu re-run `ansible-playbook playbooks/verify-dependencies.yml` agar `deps-audit-*.html` baru memakai aturan PDF tanpa URL.

## 2026-12-08 11:18 — Tambah Bukti Terminal (Command Snapshot) & Export PDF (`@media print`) di verify-dependencies.yml
- **Status:** done
- **Diubah:** `roles/verify_deps/tasks/main.yml`, `roles/verify_deps/templates/deps-audit.html.j2`, `README.md` — capture output raw `python3 --version`, `docker --version` + `systemctl is-active docker` + `DockerRootDir`, `docker-compose --version`, `nvidia-smi` penuh, dan `apt-mark showhold` (`evidence` + `audit_time`), tampilkan di window terminal gelap bergaya screenshot, serta tambah tombol **Buka/Tutup Bukti Terminal**, **Export PDF (Print)**, `@media print` A4, dan auto-expand snapshot saat print.
- **Blocker:** none
- **Last State / Next Step:** `verify-dependencies.yml` & `full-deploy.yml` lulus `--syntax-check`, test lokal menghasilkan `deps-audit-*.html` valid (16 kolom CSV, 0 token Jinja), dan synthetic GPU test memverifikasi render tabel ASCII `nvidia-smi`. Siap dipakai untuk dokumentasi PDF instalasi ke user/klien.

## 2026-12-08 10:58 — Tambah laporan audit HTML interaktif (deps-audit-<ts>.html) + Export CSV pada verify-dependencies.yml
- **Status:** done
- **Diubah:** `roles/verify_deps/tasks/main.yml`, `roles/verify_deps/templates/{deps-audit.html.j2,deps-audit.csv.j2}`, `playbooks/verify-dependencies.yml`, `inventory/group_vars/all.yml.example`, `README.md`, `SYSTEM_MAP.md` — kumpulkan fakta terstruktur `verify_audit` (hostname, OS, kernel, GPU model, status Python3/Docker/Service/Data-Root/Compose/NVIDIA Driver/Hold/Runtime/Auto-Reboot) dan hasilkan 1 laporan HTML interaktif `reports/deps-audit-<ts>.html` (Card & Table view, KPI & filter klik, callout remediation host gagal/unreachable, serta tombol Export CSV di browser).
- **Blocker:** none
- **Last State / Next Step:** `verify-dependencies.yml` & `full-deploy.yml` lulus `--syntax-check`, test lokal `ansible-playbook` menghasilkan `deps-audit-*.html` sebelum task `fail` (valid 16 kolom CSV, 0 token Jinja), dan template render test 4 skenario (`GPU OK`, `CPU-only OK`, `GPU FAILED`, `UNREACHABLE`) lulus. Siap dijalankan user ke fleet `visionaire_servers`.

## 2026-12-07 13:45 — Fix full-deploy.yml & sembunyikan compose-examples dari Git
- **Status:** done
- **Diubah:** `.gitignore`, `playbooks/full-deploy.yml`, `playbooks/init-services.yml`, `roles/set_timezone/tasks/main.yml`, `roles/init_folders/tasks/main.yml`, `roles/init_services/tasks/{main,detect_paths,docker_prerequisites,copy_services,replace_ip}.yml` — untrack & ignore `compose-examples/` (file lokal utuh), pindahkan `set-timezone.yml` setelah `install-dependencies.yml` (setelah bootstrap Python3), tambah `check_mode: false`/guard `--check` di `set_timezone`/`init_folders`/`init_services`, buat `target_ip` default `auto` per host untuk multi-server, tambah `backup: yes` & `| unique` & filter `all_services` saat replace `{ip}`.
- **Blocker:** none
- **Last State / Next Step:** Semua 7 playbook lulus `--syntax-check`, `compose-examples/` ter-untrack (`0` tracked, `9` folder lokal utuh) & ter-ignore, `resolved_target_ip` & dedup `all_services` terverifikasi. Saat siap, commit & push perubahan agar `compose-examples/` hilang dari HEAD remote repo (catatan: commit history lama tetap menyimpan sampai git history dibersihkan manual).

## 2026-12-07 13:25 — Batch rollout (`serial`) & auto-detect `-open` vs proprietary sesuai GPU
- **Status:** done
- **Diubah:** `roles/nvidia_driver/tasks/main.yml`, `playbooks/install-dependencies.yml`, `README.md` — deteksi dukungan `-open` berbasis `ubuntu-drivers devices` (`gpu_supports_open`) agar GPU Pascal/Tesla P4 otomatis dapat proprietary sementara GPU Turing+ dapat `-open`; gabungkan play install menjadi batch rollout `serial: "{{ install_batch_size | default(5) }}"` + `max_fail_percentage: "{{ install_max_fail_percentage | default(30) }}"`.
- **Blocker:** none
- **Last State / Next Step:** Semua playbook lulus `--syntax-check`, `--list-tasks` sesuai, 4 skenario pemilihan driver (`tesla_p4_auto`, `rtx4090_auto`, `t4_pin550_auto`, `tesla_p4_pin550_auto`) terverifikasi di `ansible-playbook`, dan `git diff --check` bersih. Siap dipakai untuk rollout bertahap 15–100 server.

## 2026-12-07 13:02 — Fix false-negative dpkg-query hold & Docker service race pasca-reboot
- **Status:** done
- **Diubah:** `roles/verify_deps/tasks/main.yml`, `roles/nvidia_hold/tasks/main.yml`, `roles/nvidia_driver/tasks/main.yml` — perbaiki filter `dpkg-query` agar menerima status `hold ok installed` selain `install ok installed`, pindahkan `Verifikasi: Docker data-root aktif` sebelum `Docker service aktif`, dan tambah `until/retries/delay` (maks 120s) pada `systemctl is-active docker` pasca-reboot.
- **Blocker:** none
- **Last State / Next Step:** Semua playbook lulus `--syntax-check`, `--list-tasks` sesuai urutan, uji bash `dpkg-query` (`hold ok installed` / `install ok installed` / `deinstall`) lulus, dan `git diff --check` bersih. Siap re-run ke `192.168.103.88` (`ansible-playbook playbooks/verify-dependencies.yml --limit 192.168.103.88`).

## 2026-12-07 12:52 — Auto-reboot saat NVML Driver/library version mismatch di verify-dependencies.yml
- **Status:** done
- **Diubah:** `inventory/group_vars/all.yml`, `inventory/group_vars/all.yml.example`, `roles/verify_deps/tasks/main.yml`, `playbooks/verify-dependencies.yml`, `README.md` — tambah `verify_reboot_on_nvml_mismatch: true`; saat `nvidia-smi` gagal dengan `Driver/library version mismatch`, `verify_deps` otomatis reboot server, cek ulang `nvidia-smi`, lanjut verifikasi Docker/Runtime, dan langsung auto-hold driver & toolkit NVIDIA.
- **Blocker:** none
- **Last State / Next Step:** Semua playbook lulus `--syntax-check`, `--list-tasks` sesuai urutan, dan ekspresi Jinja2 terverifikasi. Siap dijalankan ulang ke `192.168.103.88` (`ansible-playbook playbooks/verify-dependencies.yml --limit 192.168.103.88`).

## 2026-12-07 12:42 — Auto-HOLD driver NVIDIA setelah verifikasi di verify-dependencies.yml
- **Status:** done
- **Diubah:** `roles/nvidia_hold/` (baru), `roles/verify_deps/tasks/main.yml`, `roles/nvidia_driver/tasks/main.yml`, `roles/nvidia_docker/tasks/main.yml`, `playbooks/verify-dependencies.yml`, `inventory/group_vars/all.yml`, `inventory/group_vars/all.yml.example`, `README.md` — ekstrak logic hold (`apt-mark hold` + `/etc/apt/apt.conf.d/99nvidia-hold-unattended`) ke role reusable `nvidia_hold`, lalu panggil dari `verify_deps` ketika server GPU lolos `nvidia-smi` (`verify_enforce_nvidia_hold: true`).
- **Blocker:** none
- **Last State / Next Step:** Semua playbook lulus `--syntax-check`, `--list-tasks` termasuk `site.yml --tags verify` memuat `nvidia_hold` di urutan yang tepat, dan `git diff --check` bersih. Siap dijalankan langsung ke server GPU atau Mini PC.

## 2026-12-06 17:28 — Validasi node CPU-only (Mini PC/NUC) vs GPU & auto-HOLD driver NVIDIA
- **Status:** done
- **Diubah:** `inventory/group_vars/all.yml`, `inventory/group_vars/all.yml.example`, `roles/gpu_facts/tasks/main.yml`, `roles/nvidia_driver/tasks/main.yml`, `roles/nvidia_docker/tasks/main.yml`, `roles/verify_deps/tasks/main.yml`, `README.md` — tambah `expect_gpu` (`"auto"` / `true` / `false`) dan `node_type` (`GPU` / `CPU-only`), tambah auto-HOLD (`apt-mark hold` + `/etc/apt/apt.conf.d/99nvidia-hold-unattended`) untuk paket driver NVIDIA & NVIDIA Container Toolkit, serta verifikasi status hold + ringkasan GPU/CPU-only di laporan CSV fleet.
- **Blocker:** none
- **Last State / Next Step:** Semua playbook lulus `--syntax-check`, bash hold/verify logic teruji, dan `git diff --check` bersih. Siap canary run (`--limit <host>`) ke server GPU maupun Mini PC/Intel NUC.

## 2026-12-06 17:10 — Fix install-dependencies & verify-dependencies untuk skala 100 server
- **Status:** done
- **Diubah:** `ansible.cfg`, `.gitignore`, `inventory/group_vars/all.yml`, `inventory/group_vars/all.yml.example`, `playbooks/install-dependencies.yml`, `playbooks/verify-dependencies.yml`, `roles/gpu_facts/`, `roles/nvidia_driver/`, `roles/docker/`, `roles/nvidia_docker/`, `roles/docker_compose/`, `roles/verify_deps/`, `README.md` — perbaiki bug server non-GPU (`nvidia_smi_test.rc`), migrasi `nvidia-docker2` ke `nvidia-container-toolkit`, perbaiki deteksi GPU via sysfs, perbaiki konfigurasi root containerd & keamanan data-root Docker, tambah retry/timeout/forks/CSV fleet report untuk rollout 100 server.
- **Blocker:** none
- **Last State / Next Step:** Semua playbook lulus `--syntax-check`, template `daemon.json.j2` dan regex containerd tervalidasi. Siap uji canary (`--check` lalu eksekusi nyata) ke 1–5 server sebelum rollout bertahap ke 100 server. Disarankan memindahkan `ansible_ssh_pass` & `ansible_become_pass` (`***`) di `inventory/group_vars/all.yml` ke `ansible-vault`.
