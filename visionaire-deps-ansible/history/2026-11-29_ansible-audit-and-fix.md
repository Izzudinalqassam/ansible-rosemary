---
date: 2026-11-29
project: visionaire-deps-ansible
tags: [devlog, ansible, audit, docker, nvidia]
status: done
---
# Audit & Fix: visionaire-deps-ansible

## Tujuan
Review menyeluruh Ansible project untuk persiapan deployment ke 20+ server akhir tahun.

## Perubahan
- `compose-examples/dashboard/docker-compose.yaml` — tambah quotes pada nilai env `{ip}:5432`, `{ip}:4004`, `http://{ip}:4005/v1` (fix YAML parse error)
- 6 compose files (v4-intel-nuc, fremisn-cpu, v4-offline-analysis, fremisn-gpu, liodra, qwertex) — konversi CRLF → LF
- `.gitattributes` dibuat baru — enforce LF untuk semua compose files

## Command penting
```bash
# Syntax check semua playbook
ansible-playbook --syntax-check playbooks/install-dependencies.yml -i inventory/hosts.ini
ansible-playbook --syntax-check playbooks/full-deploy.yml -i inventory/hosts.ini
# (semua lulus)

# Fix CRLF
find compose-examples -name "*.yaml" -o -name "*.yml" | xargs sed -i 's/\r//'
```

## Verifikasi
- Semua 7 playbook lulus syntax-check Ansible
- Semua 9 compose YAML files valid setelah fix

## Rollback
- Revert quotes di dashboard/docker-compose.yaml baris 17, 21, 22
- Konversi balik LF ke CRLF kalau diperlukan (tidak direkomendasikan)

## Catatan / TODO
- [[SEC-01]] Migrate `ansible_ssh_pass` di `group_vars/all.yml` ke `ansible-vault` sebelum commit ke git
- [[REC-01]] Pertimbangkan upgrade docker-compose v1.29.2 → Docker Compose Plugin v2 untuk server baru
- [[REC-02]] Update nvidia-docker2 install method ke `nvidia-container-toolkit` (repo lama deprecated)
- Tambah `-f 10` di `ansible.cfg` untuk parallelism lebih tinggi saat deploy 20+ server

---

## Fix Tambahan: Fallback Docker/Containerd Path

### Tujuan
Koreksi path fallback Docker & containerd saat server tidak punya /data.
Path `/root/docker` dan `/root/containerd` bukan default yang benar.

### Perubahan
- `inventory/group_vars/all.yml` — `docker_root_if_no_data`: `/root/docker` → `/var/lib/docker`
- `inventory/group_vars/all.yml` — `containerd_root_if_no_data`: `/root/containerd` → `/var/lib/containerd`
- `roles/docker/tasks/main.yml` — update komentar header sesuai nilai baru

### Alasan
- `/var/lib/docker` dan `/var/lib/containerd` adalah default resmi Docker & containerd
- `/root` biasanya partisi OS kecil, bisa cepat penuh kalau banyak image
- Konsisten dengan ekspektasi tools monitoring & troubleshooting standar

### Verifikasi
- Tidak ada sisa referensi `/root/docker` atau `/root/containerd` di project
- Syntax-check Ansible tetap lulus

---

## Update Dokumentasi README.md

### Tujuan
Menyelaraskan dokumentasi `README.md` dengan konfigurasi data-root Docker/containerd yang baru diupdate.

### Perubahan
- `README.md` — Menambahkan baris konfigurasi `docker_root_if_data_exists`, `docker_root_if_no_data`, `containerd_root_if_data_exists`, dan `containerd_root_if_no_data` pada tabel variables.
- `README.md` — Memperjelas tabel matriks "Lokasi Deployment di Server" untuk memuat Deployment Root, Docker Data-Root, dan Containerd Root.
- `README.md` — Mengupdate catatan verifikasi manual Docker root dir pada section Troubleshooting.

### Verifikasi
- Tampilan dan struktur Markdown pada README.md valid dan konsisten.
