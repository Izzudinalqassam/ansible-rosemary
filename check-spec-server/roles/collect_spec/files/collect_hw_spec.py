#!/usr/bin/env python3
"""
Tujuan: Mengumpulkan spesifikasi hardware & OS server secara detail dalam format JSON (read-only).
Caller: roles/collect_spec/tasks/main.yml (via ansible.builtin.script).
Dependensi: Python 3 stdlib; opsional CLI sistem (dmidecode, lscpu, lsblk, df, free, ps, lspci, nvidia-smi, ip, systemd-detect-virt).
Main Functions: collect_system, sample_cpu_stats, collect_cpu, collect_memory, collect_storage, collect_gpu, collect_network, collect_htop_snapshot, collect_evidence, main.
Side Effects: None (read-only).
"""

import json
import os
import platform
import re
import shlex
import socket
import subprocess
import time
from collections import Counter
from datetime import datetime

PLACEHOLDER_STRINGS = {
    "",
    "none",
    "unknown",
    "n/a",
    "na",
    "not specified",
    "to be filled by o.e.m.",
    "default string",
    "system manufacturer",
    "system product name",
    "system serial number",
    "base board serial number",
    "chassis serial number",
    "no module installed",
    "[unknown]",
}


def run_cmd(cmd, timeout=15):
    """Jalankan command secara aman; kembalikan (rc, stdout, stderr)."""
    try:
        p = subprocess.run(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            timeout=timeout,
        )
        return p.returncode, p.stdout.strip(), p.stderr.strip()
    except (FileNotFoundError, subprocess.TimeoutExpired, OSError) as exc:
        return 127, "", str(exc)


def clean_val(val, fallback=""):
    if val is None:
        return fallback
    s = str(val).strip()
    if s.lower() in PLACEHOLDER_STRINGS or re.fullmatch(r"0+", s):
        return fallback
    return s


def read_sysfs(path):
    try:
        with open(path, "r", encoding="utf-8", errors="ignore") as f:
            return f.read().strip()
    except OSError:
        return ""


def parse_dmidecode_sections(text):
    """Parse output dmidecode menjadi list dict per handle section."""
    sections = []
    cur = None
    in_header = False
    for raw_line in text.splitlines():
        line = raw_line.rstrip()
        if line.startswith("Handle "):
            if cur:
                sections.append(cur)
            cur = {"_title": "", "fields": {}}
            in_header = True
            continue
        if cur is None:
            continue
        if in_header and line.strip():
            cur["_title"] = line.strip()
            in_header = False
            continue
        m = re.match(r"^\t([^:]+):\s*(.*)$", line)
        if m:
            k, v = m.group(1).strip(), m.group(2).strip()
            cur["fields"][k] = v
    if cur:
        sections.append(cur)
    return sections


def collect_system(warnings):
    hostname = socket.gethostname()
    fqdn = socket.getfqdn()
    kernel = platform.release()

    os_pretty = platform.platform()
    os_rel = read_sysfs("/etc/os-release")
    for line in os_rel.splitlines():
        if line.startswith("PRETTY_NAME="):
            os_pretty = line.split("=", 1)[1].strip().strip('"')
            break

    uptime_human = "-"
    uptime_raw = read_sysfs("/proc/uptime")
    if uptime_raw:
        try:
            secs = int(float(uptime_raw.split()[0]))
            days, rem = divmod(secs, 86400)
            hours, rem = divmod(rem, 3600)
            mins, _ = divmod(rem, 60)
            uptime_human = f"{days}d {hours}h {mins}m"
        except ValueError:
            pass

    rc_v, virt_out, _ = run_cmd(["systemd-detect-virt"])
    virtualization = virt_out.strip() if rc_v == 0 and virt_out.strip() != "none" else "none"

    manufacturer = clean_val(read_sysfs("/sys/class/dmi/id/sys_vendor"))
    product_name = clean_val(read_sysfs("/sys/class/dmi/id/product_name"))
    serial_number = clean_val(read_sysfs("/sys/class/dmi/id/product_serial"))
    system_uuid = clean_val(read_sysfs("/sys/class/dmi/id/product_uuid"))
    asset_tag = clean_val(read_sysfs("/sys/class/dmi/id/chassis_asset_tag"))
    chassis_type = ""

    baseboard_vendor = clean_val(read_sysfs("/sys/class/dmi/id/board_vendor"))
    baseboard_product = clean_val(read_sysfs("/sys/class/dmi/id/board_name"))
    baseboard_serial = clean_val(read_sysfs("/sys/class/dmi/id/board_serial"))

    bios_vendor = clean_val(read_sysfs("/sys/class/dmi/id/bios_vendor"))
    bios_version = clean_val(read_sysfs("/sys/class/dmi/id/bios_version"))
    bios_date = clean_val(read_sysfs("/sys/class/dmi/id/bios_date"))

    rc_dmi, dmi_out, dmi_err = run_cmd(["dmidecode", "-t", "system,baseboard,chassis,bios"])
    if rc_dmi == 0 and dmi_out:
        for sec in parse_dmidecode_sections(dmi_out):
            title = sec["_title"]
            f = sec["fields"]
            if title == "System Information":
                manufacturer = manufacturer or clean_val(f.get("Manufacturer"))
                product_name = product_name or clean_val(f.get("Product Name"))
                serial_number = serial_number or clean_val(f.get("Serial Number"))
                system_uuid = system_uuid or clean_val(f.get("UUID"))
            elif title == "Base Board Information":
                baseboard_vendor = baseboard_vendor or clean_val(f.get("Manufacturer"))
                baseboard_product = baseboard_product or clean_val(f.get("Product Name"))
                baseboard_serial = baseboard_serial or clean_val(f.get("Serial Number"))
            elif title == "Chassis Information":
                chassis_type = clean_val(f.get("Type"))
                asset_tag = asset_tag or clean_val(f.get("Asset Tag"))
            elif title == "BIOS Information":
                bios_vendor = bios_vendor or clean_val(f.get("Vendor"))
                bios_version = bios_version or clean_val(f.get("Version"))
                bios_date = bios_date or clean_val(f.get("Release Date"))
    elif rc_dmi == 127:
        warnings.append("dmidecode tidak terinstall (serial/RAM slot menggunakan fallback sysfs)")
    elif dmi_err:
        warnings.append(f"dmidecode gagal ({dmi_err.splitlines()[0]})")

    combined_id = f"{manufacturer} {product_name} {baseboard_vendor} {baseboard_product} {chassis_type}".lower()
    vm_keywords = (
        "vmware",
        "virtualbox",
        "qemu",
        "kvm",
        "xen",
        "bochs",
        "proxmox",
        "openstack",
        "virtual machine",
        "hyper-v",
        "parallels",
        "bhyve",
        "nutanix",
    )
    nuc_keywords = (
        "nuc",
        "mini pc",
        "minipc",
        "beelink",
        "minisforum",
        "brix",
        "optiplex micro",
        "thinkcentre tiny",
        "prodesk mini",
    )

    if virtualization != "none" or any(k in combined_id for k in vm_keywords):
        server_type = "VM"
        form_factor = f"Virtual Machine ({virtualization})" if virtualization != "none" else "Virtual Machine"
    elif any(k in combined_id for k in nuc_keywords):
        server_type = "Intel NUC"
        form_factor = "Intel NUC / Mini PC"
    else:
        server_type = "Bare-Metal"
        form_factor = "Bare-Metal Server"

    return {
        "hostname": hostname,
        "fqdn": fqdn,
        "os_pretty": os_pretty,
        "kernel": kernel,
        "uptime_human": uptime_human,
        "virtualization": virtualization,
        "server_type": server_type,
        "form_factor": form_factor,
        "manufacturer": manufacturer or "-",
        "product_name": product_name or "-",
        "serial_number": serial_number or "-",
        "system_uuid": system_uuid or "-",
        "chassis_type": chassis_type or "-",
        "asset_tag": asset_tag or "-",
        "baseboard_vendor": baseboard_vendor or "-",
        "baseboard_product": baseboard_product or "-",
        "baseboard_serial": baseboard_serial or "-",
        "bios_vendor": bios_vendor or "-",
        "bios_version": bios_version or "-",
        "bios_date": bios_date or "-",
    }


def sample_cpu_stats(interval=0.5):
    """Ambil pemakaian CPU agregat & per-core (user, sys, iowait, total) dari /proc/stat."""
    def read_all():
        out = {}
        raw = read_sysfs("/proc/stat")
        for line in raw.splitlines():
            m = re.match(r"^(cpu\d*)\s+(.+)$", line)
            if not m:
                continue
            nums = [int(x) for x in m.group(2).split() if x.isdigit()]
            if len(nums) < 4:
                continue
            user = nums[0] + (nums[1] if len(nums) > 1 else 0)
            sys_t = nums[2] + (nums[5] if len(nums) > 5 else 0) + (nums[6] if len(nums) > 6 else 0) + (nums[7] if len(nums) > 7 else 0)
            idle = nums[3]
            iowait = nums[4] if len(nums) > 4 else 0
            total = sum(nums)
            out[m.group(1)] = (user, sys_t, iowait, idle, total)
        return out

    def calc_pcts(a, b):
        td = b[4] - a[4]
        if td <= 0:
            return {"user_pct": 0.0, "sys_pct": 0.0, "iowait_pct": 0.0, "total_pct": 0.0}
        du = max(0, b[0] - a[0])
        ds = max(0, b[1] - a[1])
        dw = max(0, b[2] - a[2])
        di = max(0, b[3] - a[3])
        up = round(min(100.0, 100.0 * du / float(td)), 1)
        sp = round(min(100.0 - up, 100.0 * ds / float(td)), 1)
        wp = round(min(100.0 - up - sp, 100.0 * dw / float(td)), 1)
        tp = round(max(0.0, min(100.0, 100.0 * (1.0 - ((di + dw) / float(td))))), 1)
        return {"user_pct": up, "sys_pct": sp, "iowait_pct": wp, "total_pct": tp}

    s1 = read_all()
    if "cpu" not in s1:
        return {"user_pct": 0.0, "sys_pct": 0.0, "iowait_pct": 0.0, "total_pct": 0.0}, []
    time.sleep(interval)
    s2 = read_all()
    agg = calc_pcts(s1["cpu"], s2.get("cpu", s1["cpu"]))
    cores = []
    core_keys = sorted((k for k in s1 if k != "cpu" and k in s2), key=lambda k: int(k[3:]))
    for idx, k in enumerate(core_keys):
        p = calc_pcts(s1[k], s2[k])
        p["id"] = idx
        cores.append(p)
    return agg, cores


def collect_cpu(warnings):
    model = ""
    vendor = ""
    arch = platform.machine()
    sockets = 1
    physical_cores = 0
    logical_threads = os.cpu_count() or 0
    max_mhz = ""

    rc, out, _ = run_cmd(["lscpu", "-J"])
    if rc == 0 and out:
        try:
            data = json.loads(out)
            kv = {item.get("field", "").rstrip(":"): item.get("data", "") for item in data.get("lscpu", [])}
            model = clean_val(kv.get("Model name"))
            vendor = clean_val(kv.get("Vendor ID"))
            arch = clean_val(kv.get("Architecture"), arch)
            sockets = int(kv.get("Socket(s)", "1") or 1)
            cores_per_socket = int(kv.get("Core(s) per socket", "0") or 0)
            physical_cores = sockets * cores_per_socket
            logical_threads = int(kv.get("CPU(s)", str(logical_threads)) or logical_threads)
            max_mhz = clean_val(kv.get("CPU max MHz")) or clean_val(kv.get("CPU MHz"))
        except (ValueError, KeyError, TypeError):
            pass

    if not model or physical_cores == 0:
        cpuinfo = read_sysfs("/proc/cpuinfo")
        phys_ids = set()
        core_pairs = set()
        cur_phys = "0"
        for line in cpuinfo.splitlines():
            if ":" not in line:
                continue
            k, v = [x.strip() for x in line.split(":", 1)]
            if k == "model name" and not model:
                model = v
            elif k == "vendor_id" and not vendor:
                vendor = v
            elif k == "physical id":
                cur_phys = v
                phys_ids.add(v)
            elif k == "core id":
                core_pairs.add((cur_phys, v))
            elif k == "cpu MHz" and not max_mhz:
                max_mhz = v
        if phys_ids:
            sockets = len(phys_ids)
        if core_pairs and physical_cores == 0:
            physical_cores = len(core_pairs)
        elif physical_cores == 0:
            physical_cores = logical_threads

    agg_usage, per_core = sample_cpu_stats(0.5)
    usage_pct = agg_usage["total_pct"]
    usage_pct_int = max(0, min(100, int(round(usage_pct))))
    loadavg_parts = read_sysfs("/proc/loadavg").split()
    load_avg = ", ".join(loadavg_parts[:3]) if len(loadavg_parts) >= 3 else "-"

    return {
        "model": re.sub(r"\s+", " ", model or "-"),
        "vendor": vendor or "-",
        "architecture": arch or "-",
        "sockets": sockets,
        "physical_cores": physical_cores,
        "logical_threads": logical_threads,
        "max_mhz": max_mhz or "-",
        "usage_pct": usage_pct,
        "usage_pct_int": usage_pct_int,
        "user_pct": agg_usage["user_pct"],
        "sys_pct": agg_usage["sys_pct"],
        "iowait_pct": agg_usage["iowait_pct"],
        "load_avg": load_avg,
    }, per_core


def parse_ram_size_gb(raw_size):
    m = re.match(r"^\s*([0-9]+)\s*(MB|GB|TB)\s*$", raw_size or "", re.IGNORECASE)
    if not m:
        return 0.0
    val = float(m.group(1))
    unit = m.group(2).upper()
    if unit == "MB":
        return round(val / 1024.0, 2)
    if unit == "TB":
        return round(val * 1024.0, 2)
    return round(val, 2)


def collect_memory(warnings):
    mem_kb = {}
    meminfo = read_sysfs("/proc/meminfo")
    for line in meminfo.splitlines():
        if ":" not in line:
            continue
        k, rest = line.split(":", 1)
        parts = rest.split()
        if parts and parts[0].isdigit():
            mem_kb[k.strip()] = int(parts[0])

    total_kb = mem_kb.get("MemTotal", 0)
    avail_kb = mem_kb.get(
        "MemAvailable",
        mem_kb.get("MemFree", 0) + mem_kb.get("Buffers", 0) + mem_kb.get("Cached", 0),
    )
    used_kb = max(total_kb - avail_kb, 0)
    total_gb = round(total_kb / (1024.0 * 1024.0), 1)
    used_gb = round(used_kb / (1024.0 * 1024.0), 1)
    avail_gb = round(avail_kb / (1024.0 * 1024.0), 1)
    usage_pct = round((used_kb / float(total_kb)) * 100.0, 1) if total_kb > 0 else 0.0
    usage_pct_int = max(0, min(100, int(round(usage_pct))))

    swap_total_kb = mem_kb.get("SwapTotal", 0)
    swap_free_kb = mem_kb.get("SwapFree", 0)
    swap_total_gb = round(swap_total_kb / (1024.0 * 1024.0), 1)
    swap_used_kb = max(swap_total_kb - swap_free_kb, 0)
    swap_used_gb = round(swap_used_kb / (1024.0 * 1024.0), 1)
    buffers_kb = mem_kb.get("Buffers", 0)
    cached_kb = mem_kb.get("Cached", 0) + mem_kb.get("SReclaimable", 0)
    buf_pct = round(min(100.0 - usage_pct, (buffers_kb / float(total_kb)) * 100.0), 1) if total_kb > 0 else 0.0
    cache_pct = round(min(100.0 - usage_pct - buf_pct, (cached_kb / float(total_kb)) * 100.0), 1) if total_kb > 0 else 0.0
    swap_pct = round((swap_used_kb / float(swap_total_kb)) * 100.0, 1) if swap_total_kb > 0 else 0.0

    slots_total = 0
    modules = []
    rc, dmi_out, _ = run_cmd(["dmidecode", "-t", "memory"])
    if rc == 0 and dmi_out:
        for sec in parse_dmidecode_sections(dmi_out):
            if sec["_title"] == "Physical Memory Array":
                num_dev = sec["fields"].get("Number Of Devices", "")
                if num_dev.isdigit():
                    slots_total += int(num_dev)
            elif sec["_title"] == "Memory Device":
                f = sec["fields"]
                size_str = f.get("Size", "")
                size_gb = parse_ram_size_gb(size_str)
                if size_gb <= 0:
                    continue
                speed = clean_val(f.get("Configured Memory Speed")) or clean_val(f.get("Speed")) or "-"
                modules.append({
                    "locator": clean_val(f.get("Locator"), "-"),
                    "size_gb": int(size_gb) if size_gb.is_integer() else size_gb,
                    "type": clean_val(f.get("Type"), "-"),
                    "speed": speed,
                    "manufacturer": clean_val(f.get("Manufacturer"), "Unknown"),
                    "part_number": clean_val(f.get("Part Number"), "-"),
                    "serial_number": clean_val(f.get("Serial Number"), "-"),
                })
        if slots_total == 0:
            slots_total = sum(1 for sec in parse_dmidecode_sections(dmi_out) if sec["_title"] == "Memory Device")

    slots_used = len(modules)
    slots_free = max(slots_total - slots_used, 0) if slots_total > 0 else 0

    if modules:
        grouped = Counter(
            f"{m['size_gb']}GB {m['manufacturer']} {m['type']} {m['speed']}".strip()
            for m in modules
        )
        brands_summary = ", ".join(f"{cnt}x {desc}" for desc, cnt in grouped.items())
    else:
        brands_summary = f"{total_gb} GB (detail DIMM butuh dmidecode + root)"

    return {
        "total_gb": total_gb,
        "used_gb": used_gb,
        "avail_gb": avail_gb,
        "usage_pct": usage_pct,
        "usage_pct_int": usage_pct_int,
        "buf_pct": max(0.0, buf_pct),
        "cache_pct": max(0.0, cache_pct),
        "swap_total_gb": swap_total_gb,
        "swap_used_gb": swap_used_gb,
        "swap_pct": max(0.0, min(100.0, swap_pct)),
        "slots_total": slots_total,
        "slots_used": slots_used,
        "slots_free": slots_free,
        "modules": modules,
        "brands_summary": brands_summary,
    }


def fmt_size_h(num_bytes):
    """Format byte ke satuan biner mirip `df -h` (B, K, M, G, T, P)."""
    val = float(max(num_bytes, 0))
    for unit in ("B", "K", "M", "G", "T", "P"):
        if val < 1024.0 or unit == "P":
            if unit == "B":
                return f"{int(val)}B"
            return f"{val:.1f}{unit}"
        val /= 1024.0
    return f"{val:.1f}P"


def collect_storage(warnings):
    disks = []
    rc, out, _ = run_cmd(["lsblk", "-J", "-b", "-d", "-o", "NAME,TYPE,SIZE,MODEL,VENDOR,SERIAL,ROTA,TRAN"])
    if rc == 0 and out:
        try:
            data = json.loads(out)
            for dev in data.get("blockdevices", []):
                if dev.get("type") != "disk":
                    continue
                name = dev.get("name", "")
                if name.startswith(("loop", "ram", "zram", "sr")):
                    continue
                size_bytes = int(dev.get("size") or 0)
                size_gb = round(size_bytes / (1000 ** 3), 1)
                tran = clean_val(dev.get("tran"), "").lower()
                rota = str(dev.get("rota")).lower()
                if tran == "nvme" or name.startswith("nvme"):
                    media_type = "NVMe"
                elif rota in ("0", "false"):
                    media_type = "SSD"
                else:
                    media_type = "HDD"
                disks.append({
                    "name": name,
                    "media_type": media_type,
                    "transport": tran.upper() if tran else ("NVME" if name.startswith("nvme") else "-"),
                    "vendor": clean_val(dev.get("vendor"), "-"),
                    "model": clean_val(dev.get("model"), "-"),
                    "serial": clean_val(dev.get("serial"), "-"),
                    "size_gb": size_gb,
                })
        except (ValueError, TypeError):
            pass

    if not disks:
        try:
            for name in sorted(os.listdir("/sys/block")):
                if name.startswith(("loop", "ram", "zram", "sr", "dm-")):
                    continue
                sectors = read_sysfs(f"/sys/block/{name}/size")
                if not sectors.isdigit() or int(sectors) == 0:
                    continue
                size_gb = round((int(sectors) * 512) / (1000 ** 3), 1)
                rota = read_sysfs(f"/sys/block/{name}/queue/rotational")
                media_type = "NVMe" if name.startswith("nvme") else ("SSD" if rota == "0" else "HDD")
                disks.append({
                    "name": name,
                    "media_type": media_type,
                    "transport": "NVME" if name.startswith("nvme") else "-",
                    "vendor": clean_val(read_sysfs(f"/sys/block/{name}/device/vendor"), "-"),
                    "model": clean_val(read_sysfs(f"/sys/block/{name}/device/model"), "-"),
                    "serial": clean_val(read_sysfs(f"/sys/block/{name}/device/serial"), "-"),
                    "size_gb": size_gb,
                })
        except OSError:
            pass

    mounts = []
    rc_df, df_out, _ = run_cmd(["df", "-PT", "-B1"])
    excluded_fs = {
        "tmpfs", "devtmpfs", "overlay", "squashfs", "proc", "sysfs", "devpts",
        "efivarfs", "cgroup", "cgroup2", "autofs", "nsfs", "tracefs", "debugfs",
        "pstore", "mqueue", "hugetlbfs", "rpc_pipefs", "securityfs", "fuse.lxcfs",
    }
    network_fs = {"zfs", "nfs", "nfs4", "cifs", "smb3", "glusterfs", "ceph"}
    ignored_mount_prefixes = ("/snap/", "/var/lib/docker/", "/var/lib/containerd/", "/run/docker/")
    if rc_df == 0 and df_out:
        for line in df_out.splitlines()[1:]:
            parts = line.split()
            if len(parts) < 7:
                continue
            fs_dev, fstype, blocks, used, avail, pct, mnt = (
                parts[0],
                parts[1],
                parts[2],
                parts[3],
                parts[4],
                parts[5],
                " ".join(parts[6:]),
            )
            if fstype in excluded_fs:
                continue
            if not (fs_dev.startswith("/dev/") or fstype in network_fs):
                continue
            if mnt.startswith(ignored_mount_prefixes):
                continue
            try:
                size_b = int(blocks)
                used_b = int(used)
                avail_b = int(avail)
                size_gb = round(size_b / (1024 ** 3), 1)
                used_gb = round(used_b / (1024 ** 3), 1)
                avail_gb = round(avail_b / (1024 ** 3), 1)
            except ValueError:
                continue
            try:
                use_pct_num = max(0, min(100, int(pct.rstrip("%"))))
            except ValueError:
                use_pct_num = 0
            mounts.append({
                "device": fs_dev,
                "fstype": fstype,
                "mountpoint": mnt,
                "size_gb": size_gb,
                "used_gb": used_gb,
                "avail_gb": avail_gb,
                "size_h": fmt_size_h(size_b),
                "used_h": fmt_size_h(used_b),
                "avail_h": fmt_size_h(avail_b),
                "use_pct": pct,
                "use_pct_num": use_pct_num,
            })

    mounts.sort(key=lambda m: (0 if m["mountpoint"] == "/" else 1, m["mountpoint"]))

    total_disk_gb = round(sum(d["size_gb"] for d in disks), 1)
    disks_summary = ", ".join(
        f"{d['name']} ({d['media_type']} {d['size_gb']}GB {d['model']})".strip()
        for d in disks
    ) or "-"
    mounts_summary = " | ".join(
        f"{m['mountpoint']}: {m['used_h']}/{m['size_h']} ({m['avail_h']} free, {m['use_pct']})"
        for m in mounts
    ) or "-"

    return {
        "total_disk_gb": total_disk_gb,
        "disks": disks,
        "mounts": mounts,
        "disks_summary": disks_summary,
        "mounts_summary": mounts_summary,
    }


def vendor_from_id(vid):
    return {
        "10de": "NVIDIA",
        "8086": "Intel",
        "1002": "AMD",
        "1a03": "ASPEED (BMC/Onboard)",
        "102b": "Matrox (BMC/Onboard)",
        "15ad": "VMware",
        "1234": "QEMU/Bochs",
        "1af4": "Red Hat/Virtio",
    }.get(vid.lower(), f"Vendor-{vid}")


def collect_gpu(warnings):
    nvidia_smi_map = {}
    nvidia_driver_version = "-"
    cuda_version = "-"

    rc_smi, smi_out, _ = run_cmd([
        "nvidia-smi",
        "--query-gpu=index,name,memory.total,driver_version,serial,uuid,pci.bus_id",
        "--format=csv,noheader,nounits",
    ])
    if rc_smi == 0 and smi_out:
        for line in smi_out.splitlines():
            cols = [c.strip() for c in line.split(",")]
            if len(cols) >= 7:
                pci_norm = cols[6].lower()
                if len(pci_norm) > 12 and pci_norm.startswith("00000000:"):
                    pci_norm = pci_norm[4:]
                nvidia_driver_version = cols[3] or nvidia_driver_version
                nvidia_smi_map[pci_norm] = {
                    "vendor": "NVIDIA",
                    "model": cols[1],
                    "vram_mb": int(float(cols[2])) if cols[2].replace(".", "", 1).isdigit() else 0,
                    "driver_version": cols[3],
                    "serial": clean_val(cols[4], "-"),
                    "uuid": cols[5],
                    "pci_bus_id": pci_norm,
                    "kind": "Discrete GPU",
                }
        _, smi_full, _ = run_cmd(["nvidia-smi"])
        m_cuda = re.search(r"CUDA Version:\s*([0-9.]+)", smi_full or "")
        if m_cuda:
            cuda_version = m_cuda.group(1)

    devices = []
    rc_lspci, lspci_out, _ = run_cmd(["lspci", "-mm", "-nn"])
    if rc_lspci == 0 and lspci_out:
        for line in lspci_out.splitlines():
            try:
                toks = shlex.split(line)
            except ValueError:
                continue
            if len(toks) < 4:
                continue
            slot, cls_field, ven_field, dev_field = toks[0], toks[1], toks[2], toks[3]
            if not any(k in cls_field.lower() for k in ("vga", "3d", "display")):
                continue
            pci_id = slot if len(slot.split(":")) == 3 else f"0000:{slot}"
            pci_id = pci_id.lower()
            m_vid = re.search(r"\[([0-9a-fA-F]{4})\]$", ven_field)
            vid = m_vid.group(1).lower() if m_vid else ""
            ven_name = vendor_from_id(vid) if vid else re.sub(r"\s*\[[0-9a-fA-F]{4}\]$", "", ven_field)
            dev_name = re.sub(r"\s*\[[0-9a-fA-F]{4}\]$", "", dev_field)

            if pci_id in nvidia_smi_map:
                devices.append(nvidia_smi_map[pci_id])
            else:
                if vid in ("1a03", "102b", "15ad", "1234", "1af4"):
                    kind = "BMC / Virtual VGA"
                elif vid == "8086":
                    kind = "Integrated GPU"
                else:
                    kind = "Discrete GPU"
                devices.append({
                    "vendor": ven_name,
                    "model": dev_name,
                    "vram_mb": 0,
                    "driver_version": nvidia_driver_version if vid == "10de" else "-",
                    "serial": "-",
                    "uuid": "-",
                    "pci_bus_id": pci_id,
                    "kind": kind,
                })
    else:
        if rc_lspci == 127:
            warnings.append("lspci tidak terinstall (deteksi GPU memakai fallback sysfs/nvidia-smi)")
        seen_pci = set()
        try:
            for d in sorted(os.listdir("/sys/bus/pci/devices")):
                p = f"/sys/bus/pci/devices/{d}"
                cls = read_sysfs(f"{p}/class")
                if not cls.startswith("0x03"):
                    continue
                pci_id = d.lower()
                seen_pci.add(pci_id)
                if pci_id in nvidia_smi_map:
                    devices.append(nvidia_smi_map[pci_id])
                else:
                    vid = read_sysfs(f"{p}/vendor").replace("0x", "").lower()
                    did = read_sysfs(f"{p}/device")
                    kind = "BMC / Virtual VGA" if vid in ("1a03", "102b", "15ad", "1234", "1af4") else ("Integrated GPU" if vid == "8086" else "Discrete GPU")
                    devices.append({
                        "vendor": vendor_from_id(vid),
                        "model": f"PCI Device {did}",
                        "vram_mb": 0,
                        "driver_version": "-",
                        "serial": "-",
                        "uuid": "-",
                        "pci_bus_id": pci_id,
                        "kind": kind,
                    })
        except OSError:
            pass
        for pci_id, info in nvidia_smi_map.items():
            if pci_id not in seen_pci:
                devices.append(info)

    discrete = [d for d in devices if d["kind"] == "Discrete GPU"]
    igpu = [d for d in devices if d["kind"] == "Integrated GPU"]
    if discrete:
        grouped = Counter(
            f"{d['vendor']} {d['model']}" + (f" ({round(d['vram_mb'] / 1024)}GB)" if d["vram_mb"] else "")
            for d in discrete
        )
        gpu_summary = ", ".join(f"{cnt}x {desc}" for desc, cnt in grouped.items())
    elif igpu:
        gpu_summary = ", ".join(f"{d['vendor']} {d['model']} (iGPU)" for d in igpu)
    elif devices:
        gpu_summary = ", ".join(f"{d['vendor']} {d['model']}" for d in devices)
    else:
        gpu_summary = "None"

    return {
        "devices": devices,
        "discrete_count": len(discrete),
        "nvidia_driver_version": nvidia_driver_version,
        "cuda_version": cuda_version,
        "gpu_summary": gpu_summary,
    }


def collect_network():
    nics = []
    rc, out, _ = run_cmd(["ip", "-j", "addr"])
    if rc == 0 and out:
        try:
            ifaces = json.loads(out)
            for iface in ifaces:
                name = iface.get("ifname", "")
                if not name or name == "lo" or name.startswith(("docker", "br-", "veth", "virbr", "tun", "tap")):
                    continue
                if not os.path.exists(f"/sys/class/net/{name}/device"):
                    continue
                ipv4s = [
                    f"{a.get('local')}/{a.get('prefixlen')}"
                    for a in iface.get("addr_info", [])
                    if a.get("family") == "inet"
                ]
                speed = read_sysfs(f"/sys/class/net/{name}/speed")
                nics.append({
                    "name": name,
                    "mac": iface.get("address", "-"),
                    "ipv4": ipv4s,
                    "state": iface.get("operstate", "-"),
                    "speed_mbps": int(speed) if speed.isdigit() else None,
                })
        except (ValueError, TypeError):
            pass

    primary_ips = [ip for n in nics for ip in n["ipv4"]]
    return {
        "interfaces": nics,
        "primary_ips": ", ".join(primary_ips) if primary_ips else "-",
    }


def clip_lines(text, max_lines=45):
    """Potong output panjang agar HTML tetap ringan namun informatif."""
    lines = (text or "").splitlines()
    if len(lines) <= max_lines:
        return "\n".join(lines).strip()
    return "\n".join(lines[:max_lines]) + f"\n... ({len(lines) - max_lines} lines omitted)"


def fmt_kb_h(kb_val):
    """Format KB dari output ps menjadi human readable ala htop (e.g. 1.4G, 248M, 960K)."""
    try:
        kb = int(kb_val)
    except (ValueError, TypeError):
        return "-"
    if kb >= 1024 * 1024:
        return f"{kb / (1024.0 * 1024.0):.1f}G"
    if kb >= 1024:
        return f"{int(round(kb / 1024.0))}M"
    return f"{kb}K"


def collect_htop_snapshot(cpu_info, per_core, memory_info, system_info):
    """Susun snapshot mirip htop (per-core CPU, Mem/Swap bar, Tasks/Load, & Top 10 proses)."""
    load_raw = read_sysfs("/proc/loadavg").split()
    load_spaces = " ".join(load_raw[:3]) if len(load_raw) >= 3 else "-"
    tasks_running, tasks_total = "-", "-"
    if len(load_raw) >= 4 and "/" in load_raw[3]:
        r, t = load_raw[3].split("/", 1)
        tasks_running, tasks_total = r, t

    processes = []
    rc_ps, ps_out, _ = run_cmd([
        "ps", "-eo", "pid,user:12,pri,ni,vsz,rss,stat,%cpu,%mem,cputime,args", "--sort=-%cpu"
    ])
    if rc_ps == 0 and ps_out:
        for line in ps_out.splitlines()[1:]:
            parts = line.split(None, 10)
            if len(parts) < 11:
                continue
            cmd = parts[10].strip()
            if "collect_hw_spec.py" in cmd or cmd.startswith("ps -eo "):
                continue
            if len(cmd) > 68:
                cmd = cmd[:65] + "..."
            processes.append({
                "pid": parts[0],
                "user": parts[1],
                "pri": parts[2],
                "ni": parts[3],
                "virt": fmt_kb_h(parts[4]),
                "res": fmt_kb_h(parts[5]),
                "state": parts[6][:1],
                "cpu_pct": parts[7],
                "mem_pct": parts[8],
                "time": parts[9],
                "cmd": cmd,
            })
            if len(processes) >= 10:
                break

    return {
        "cores": per_core,
        "tasks_total": tasks_total,
        "tasks_running": tasks_running,
        "load_avg": load_spaces,
        "uptime": system_info.get("uptime_human", "-"),
        "mem_used_gb": memory_info.get("used_gb", 0.0),
        "mem_total_gb": memory_info.get("total_gb", 0.0),
        "mem_used_pct": memory_info.get("usage_pct_int", 0),
        "mem_buf_pct": memory_info.get("buf_pct", 0.0),
        "mem_cache_pct": memory_info.get("cache_pct", 0.0),
        "swap_used_gb": memory_info.get("swap_used_gb", 0.0),
        "swap_total_gb": memory_info.get("swap_total_gb", 0.0),
        "swap_pct": memory_info.get("swap_pct", 0.0),
        "processes": processes,
    }


def collect_evidence(system_info, memory_info=None):
    """Kumpulkan snapshot output terminal asli (read-only) untuk bukti dokumentasi PDF."""
    evidence = []

    rc_un, un_out, un_err = run_cmd(["uname", "-a"])
    id_lines = [
        un_out if rc_un == 0 and un_out else (un_err or "-"),
        f"OS          : {system_info.get('os_pretty', '-')}",
        f"Server Type : {system_info.get('server_type', '-')} ({system_info.get('form_factor', '-')})",
        f"System DMI  : {system_info.get('manufacturer', '-')} {system_info.get('product_name', '-')} | SN: {system_info.get('serial_number', '-')}",
        f"Board DMI   : {system_info.get('baseboard_vendor', '-')} {system_info.get('baseboard_product', '-')} | SN: {system_info.get('baseboard_serial', '-')}",
    ]
    evidence.append({
        "title": "System & OS Identity",
        "cmd": "uname -a && cat /etc/os-release | grep PRETTY_NAME && dmidecode -t system,baseboard",
        "output": "\n".join(id_lines),
        "rc": rc_un,
    })

    rc_cpu, cpu_out, cpu_err = run_cmd(["lscpu"])
    if rc_cpu == 0 and cpu_out:
        keep_keys = (
            "Architecture:", "CPU op-mode(s):", "CPU(s):", "Thread(s) per core:",
            "Core(s) per socket:", "Socket(s):", "Vendor ID:", "Model name:",
            "CPU max MHz:", "Virtualization:", "Hypervisor vendor:",
        )
        filtered_cpu = [ln for ln in cpu_out.splitlines() if ln.strip().startswith(keep_keys)]
        cpu_text = "\n".join(filtered_cpu) if filtered_cpu else clip_lines(cpu_out, 20)
    else:
        cpu_text = cpu_err or "lscpu tidak tersedia"
    evidence.append({
        "title": "CPU Detail (lscpu)",
        "cmd": "lscpu | grep -E 'Architecture|Model name|Socket|Core|CPU\\(s\\)|Hypervisor'",
        "output": cpu_text,
        "rc": rc_cpu,
    })

    rc_mem, mem_out, mem_err = run_cmd(["free", "-h"])
    mem_text = clip_lines(mem_out or mem_err or "free tidak tersedia", 12)
    modules = (memory_info or {}).get("modules") or []
    if modules:
        dimm_lines = ["--- DIMM Slots (dmidecode -t memory) ---"]
        for m in modules[:16]:
            dimm_lines.append(
                f"{m.get('locator', '-')}: {m.get('size_gb', '-')}GB {m.get('type', '-')} {m.get('speed', '-')} | {m.get('manufacturer', '-')} ({m.get('part_number', '-')})"
            )
        if len(modules) > 16:
            dimm_lines.append(f"... ({len(modules) - 16} DIMM slots omitted)")
        mem_text = mem_text + "\n" + "\n".join(dimm_lines)
    evidence.append({
        "title": "Memory Usage & DIMM Slots",
        "cmd": "free -h && dmidecode -t memory | grep -E 'Locator|Size|Type|Speed|Manufacturer'",
        "output": mem_text,
        "rc": rc_mem,
    })

    rc_blk, blk_out, blk_err = run_cmd(["lsblk", "-d", "-o", "NAME,TYPE,SIZE,ROTA,TRAN,MODEL,SERIAL"])
    if rc_blk != 0:
        rc_blk, blk_out, blk_err = run_cmd(["lsblk", "-d"])
    if rc_blk == 0 and blk_out:
        blk_lines = [
            ln for idx, ln in enumerate(blk_out.splitlines())
            if idx == 0 or not re.match(r"^(loop|ram|zram|sr)\d*\b", ln.strip())
        ]
        blk_text = clip_lines("\n".join(blk_lines), 30)
    else:
        blk_text = blk_err or "lsblk tidak tersedia"
    evidence.append({
        "title": "Physical Disks (lsblk)",
        "cmd": "lsblk -d -o NAME,TYPE,SIZE,ROTA,TRAN,MODEL,SERIAL",
        "output": blk_text,
        "rc": rc_blk,
    })

    rc_df, df_out, df_err = run_cmd(["df", "-hT", "-x", "tmpfs", "-x", "devtmpfs", "-x", "squashfs", "-x", "overlay"])
    if rc_df != 0:
        rc_df, df_out, df_err = run_cmd(["df", "-h"])
    evidence.append({
        "title": "Storage Mounts (df -h)",
        "cmd": "df -hT -x tmpfs -x devtmpfs -x squashfs -x overlay",
        "output": clip_lines(df_out or df_err or "df gagal dijalankan", 30),
        "rc": rc_df,
    })

    rc_nv, nv_out, nv_err = run_cmd(["nvidia-smi"])
    if rc_nv == 0 and nv_out:
        evidence.append({
            "title": "NVIDIA GPU (nvidia-smi)",
            "cmd": "nvidia-smi",
            "output": clip_lines(nv_out, 45),
            "rc": 0,
        })
    else:
        rc_pci, pci_out, _ = run_cmd(["lspci"])
        if rc_pci == 0 and pci_out:
            vga_lines = [ln for ln in pci_out.splitlines() if re.search(r"vga|3d|display", ln, re.IGNORECASE)]
            if vga_lines:
                evidence.append({
                    "title": "Display / GPU PCI (lspci)",
                    "cmd": "lspci | grep -iE 'vga|3d|display'",
                    "output": clip_lines("\n".join(vga_lines), 20),
                    "rc": 0,
                })

    return evidence


def main():
    warnings = []
    system_info = collect_system(warnings)
    cpu_info, per_core = collect_cpu(warnings)
    memory_info = collect_memory(warnings)
    collected_at = datetime.now().astimezone().strftime("%Y-%m-%d %H:%M:%S %Z").strip()
    payload = {
        "collected_at": collected_at,
        "system": system_info,
        "cpu": cpu_info,
        "memory": memory_info,
        "storage": collect_storage(warnings),
        "gpu": collect_gpu(warnings),
        "network": collect_network(),
        "htop": collect_htop_snapshot(cpu_info, per_core, memory_info, system_info),
        "evidence": collect_evidence(system_info, memory_info),
        "warnings": warnings,
    }
    print(json.dumps(payload))


if __name__ == "__main__":
    main()
