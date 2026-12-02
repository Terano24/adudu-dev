#!/usr/bin/env python3
"""
Simulator telemetri SenaFlow (data PALSU untuk pengembangan, bukan data riil tim).

Mensimulasikan mobil hemat energi kelas Urban Concept dengan strategi burn & coast:
motor menyala sampai ±34 km/h, lalu meluncur sampai ±20 km/h, dan melambat di tikungan.
Daya listrik, arus, tegangan, dan aliran H2 dihitung dari model fisika sederhana,
sehingga efisiensi (km/m3 H2) konsisten dengan jarak dan konsumsi.

Contoh:
  python sim.py --broker localhost --port 1883 --vehicle FALCON-211 --run RUN-2026-004 --rate 2 --laps 5
  python sim.py --offline --laps 8 --output runs/RUN-2026-004.json
"""
import argparse
import csv
import json
import math
import random
import signal
import sys
import time
from datetime import datetime, timedelta, timezone

G = 9.81
RHO = 1.2
H2_WH_PER_NL = 3.0  # nilai kalor bawah hidrogen, Wh per normal-liter
STATUS_OK = "OK"


class Vehicle:
    """Model kendaraan Urban Concept: massa, hambatan gulir, aerodinamika, motor, fuel cell."""

    def __init__(self, rng, anomaly=False, anomaly_rate=0.3):
        self.rng = rng
        self.mass = 150.0  # kg, mobil + pengemudi
        self.crr = 0.004
        self.cda = 0.12  # m2
        self.motor_force_max = 60.0  # N
        self.motor_power_max = 900.0  # W di roda
        self.motor_efficiency = 0.85
        self.fuel_cell_efficiency = 0.5
        self.aux_power = 25.0  # W, elektronik dan pompa
        self.v_low = 20.0 / 3.6
        self.v_high = 34.0 / 3.6

        self.speed = 0.0  # m/s
        self.distance = 0.0  # m
        self.burning = True
        self.h2_flow = 0.3  # NL/min
        self.fc_temp = 32.0
        self.voltage_drift = 0.0

        self.anomaly_enabled = anomaly
        self.anomaly_rate = anomaly_rate  # kejadian per menit
        self.anomaly = None  # (jenis, sisa detik)

    def _corner_limit(self, lap_fraction):
        """Dua tikungan per lap: kecepatan dibatasi ±23 km/h."""
        for center in (0.3, 0.75):
            if abs(lap_fraction - center) < 0.04:
                return 23.0 / 3.6
        return None

    def _update_anomaly(self, dt):
        if self.anomaly:
            kind, left = self.anomaly
            left -= dt
            self.anomaly = (kind, left) if left > 0 else None
        elif self.anomaly_enabled and self.rng.random() < self.anomaly_rate / 60.0 * dt:
            kind = self.rng.choice(["voltage_sag", "overheat", "controller_fault", "sensor_spike"])
            duration = {"voltage_sag": 8, "overheat": 40, "controller_fault": 6, "sensor_spike": 1}[kind]
            self.anomaly = (kind, float(duration))

    def step(self, dt, lap_length_m):
        self._update_anomaly(dt)
        kind = self.anomaly[0] if self.anomaly else None

        lap_fraction = (self.distance % lap_length_m) / lap_length_m
        corner = self._corner_limit(lap_fraction)

        if self.speed >= self.v_high:
            self.burning = False
        elif self.speed <= self.v_low:
            self.burning = True
        if corner is not None and self.speed > corner:
            self.burning = False
        motor_on = self.burning and kind != "controller_fault"

        resistance = self.crr * self.mass * G + 0.5 * RHO * self.cda * self.speed ** 2
        force = 0.0
        if motor_on:
            force = min(self.motor_force_max, self.motor_power_max / max(self.speed, 1.0))
        braking = 40.0 if corner is not None and self.speed > corner + 0.3 else 0.0
        accel = (force - resistance - braking) / self.mass
        self.speed = max(0.0, self.speed + accel * dt)
        self.distance += self.speed * dt

        electrical = self.aux_power + (force * self.speed / self.motor_efficiency if motor_on else 0.0)

        # Fuel cell dibantu superkapasitor: aliran H2 mengikuti daya rata-rata dengan jeda.
        # NL/menit = W / (Wh listrik per NL) / 60 menit per jam; 0,3 NL/menit untuk purge.
        target_flow = max(0.3, electrical / (H2_WH_PER_NL * self.fuel_cell_efficiency) / 60.0)
        self.h2_flow += (target_flow - self.h2_flow) * min(1.0, dt / 15.0)

        heat_target = 34.0 + electrical / 60.0 + (30.0 if kind == "overheat" else 0.0)
        self.fc_temp += (heat_target - self.fc_temp) * min(1.0, dt / 25.0)

        self.voltage_drift = max(-0.8, self.voltage_drift - 0.00004 * dt + self.rng.gauss(0, 0.002))
        current = electrical / 48.5
        voltage = 49.3 - 0.08 * current + self.voltage_drift
        if kind == "voltage_sag":
            voltage -= 5.0
        current = electrical / voltage

        speed_kmh = self.speed * 3.6 + self.rng.gauss(0, 0.12)
        if kind == "sensor_spike":
            speed_kmh += self.rng.choice([-1, 1]) * self.rng.uniform(15, 25)

        status = {
            "motorController": "FAULT" if kind == "controller_fault" else STATUS_OK,
            "fuelCell": "WARN" if self.fc_temp > 60 else STATUS_OK,
            "fuelCellTempC": round(self.fc_temp, 1),
            "cooling": "WARN" if self.fc_temp > 55 else STATUS_OK,
        }
        return {
            "speed": round(max(0.0, speed_kmh), 2),
            "voltage": round(voltage + self.rng.gauss(0, 0.03), 2),
            "current": round(max(0.0, current + self.rng.gauss(0, 0.05)), 2),
            "power": round(max(0.0, electrical + self.rng.gauss(0, 2.0)), 1),
            "h2Flow": round(self.h2_flow + self.rng.gauss(0, 0.01), 3),
            "anomaly": kind,
            "status": status,
        }


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description="Simulator telemetri MQTT SenaFlow (data palsu).")
    parser.add_argument("--broker", default="localhost", help="host broker MQTT (default: localhost)")
    parser.add_argument("--port", type=int, default=1883, help="port MQTT TCP (default: 1883)")
    parser.add_argument("--vehicle", default="FALCON-211", help="ID kendaraan")
    parser.add_argument("--run", default=None, help="ID run (default: RUN-<tanggal>-<jam>)")
    parser.add_argument("--rate", type=float, default=1.0, help="frekuensi publish dalam Hz (default: 1)")
    parser.add_argument("--duration", type=float, default=None, help="lama run dalam detik")
    parser.add_argument("--laps", type=int, default=None, help="berhenti setelah N lap penuh")
    parser.add_argument("--anomaly", action="store_true", help="aktifkan anomali acak sesekali")
    parser.add_argument("--anomaly-rate", type=float, default=0.3, help="rata-rata anomali per menit (default: 0.3)")
    parser.add_argument("--lap-length", type=float, default=1.04, help="panjang lap dalam km (default: 1.04)")
    parser.add_argument("--circuit", default="Kenjeran", help="nama sirkuit")
    parser.add_argument("--driver", default="Simulasi", help="nama pengemudi")
    parser.add_argument("--name", default=None, help="nama run")
    parser.add_argument("--output", default=None, help="simpan hasil ke file .csv atau .json")
    parser.add_argument("--offline", action="store_true", help="tanpa broker: hitung secepatnya lalu simpan ke --output")
    parser.add_argument("--seed", type=int, default=None, help="seed acak agar hasil bisa diulang")
    parser.add_argument("--start", default=None, help="waktu mulai ISO-8601 (default: sekarang)")
    parser.add_argument("--username", default=None, help="username broker (opsional)")
    parser.add_argument("--password", default=None, help="password broker (opsional)")
    args = parser.parse_args(argv)

    if args.duration is None and args.laps is None:
        args.duration = 600.0
    if args.rate <= 0 or args.rate > 50:
        parser.error("--rate harus antara 0 dan 50 Hz")
    if args.offline and not args.output:
        parser.error("--offline membutuhkan --output")
    if args.output and not args.output.endswith((".csv", ".json")):
        parser.error("--output harus berakhiran .csv atau .json")
    if not args.run:
        args.run = datetime.now().strftime("RUN-%Y%m%d-%H%M%S")
    return args


def topic_for(vehicle, run):
    return "senaflow/telemetry/{}/{}".format(vehicle, run)


def simulate(args, on_sample=None, should_stop=lambda: False):
    """Menghasilkan sampel sampai --duration atau --laps tercapai. Mengembalikan (meta, samples)."""
    rng = random.Random(args.seed)
    vehicle = Vehicle(rng, anomaly=args.anomaly, anomaly_rate=args.anomaly_rate)
    lap_length_m = args.lap_length * 1000.0
    period = 1.0 / args.rate
    substeps = max(1, int(math.ceil(period / 0.1)))
    start = datetime.fromisoformat(args.start) if args.start else datetime.now(timezone.utc)
    if start.tzinfo is None:
        start = start.replace(tzinfo=timezone.utc)

    meta = {
        "vehicleId": args.vehicle,
        "runId": args.run,
        "name": args.name or "Simulasi {}".format(args.run),
        "circuit": args.circuit,
        "driver": args.driver,
        "lapLengthKm": args.lap_length,
        "rateHz": args.rate,
        "startedAt": start.isoformat(),
        "source": "simulation",
    }
    samples = []
    t = 0.0
    while not should_stop():
        for _ in range(substeps):
            reading = vehicle.step(period / substeps, lap_length_m)
        t = round(t + period, 6)
        lap = int(vehicle.distance // lap_length_m) + 1
        sample = {
            "timestamp": (start + timedelta(seconds=t)).isoformat(),
            "t": round(t, 3),
            "lap": lap,
            "distanceKm": round(vehicle.distance / 1000.0, 4),
            **reading,
        }
        samples.append(sample)
        if on_sample:
            on_sample(sample)
        if args.laps is not None and lap > args.laps:
            break
        if args.duration is not None and t >= args.duration:
            break
    return meta, samples


def write_output(path, meta, samples):
    if path.endswith(".json"):
        with open(path, "w") as handle:
            json.dump({"run": meta, "samples": samples}, handle, separators=(",", ":"))
        return
    fields = ["timestamp", "t", "lap", "distanceKm", "speed", "voltage", "current", "power", "h2Flow",
              "motorController", "fuelCell", "fuelCellTempC", "cooling", "anomaly"]
    with open(path, "w", newline="") as handle:
        handle.write("# " + json.dumps(meta) + "\n")
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        for sample in samples:
            row = {key: sample.get(key) for key in fields}
            row.update(sample["status"])
            row["anomaly"] = sample["anomaly"] or ""
            writer.writerow(row)


def connect(args):
    try:
        import paho.mqtt.client as mqtt
    except ImportError:
        sys.exit("paho-mqtt belum terpasang. Jalankan: pip install -r requirements.txt")
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="senaflow-sim-{}".format(args.run))
    if args.username:
        client.username_pw_set(args.username, args.password)
    try:
        client.connect(args.broker, args.port, keepalive=30)
    except OSError as error:
        sys.exit("Tidak bisa terhubung ke broker {}:{} ({}).".format(args.broker, args.port, error))
    client.loop_start()
    return client


def main(argv=None):
    args = parse_args(argv)
    stop = {"flag": False}
    signal.signal(signal.SIGINT, lambda *_: stop.update(flag=True))

    client = None if args.offline else connect(args)
    topic = topic_for(args.vehicle, args.run)
    period = 1.0 / args.rate
    next_tick = [time.monotonic()]
    last_anomaly = [None]

    def publish(sample):
        if not client:
            return
        payload = {"event": "sample", "vehicleId": args.vehicle, "runId": args.run, **sample,
                   "lapLengthKm": args.lap_length, "circuit": args.circuit, "driver": args.driver}
        client.publish(topic, json.dumps(payload), qos=0)
        if sample["anomaly"] and sample["anomaly"] != last_anomaly[0]:
            print("  ! anomali {} mulai pada detik {}".format(sample["anomaly"], sample["t"]))
        last_anomaly[0] = sample["anomaly"]
        next_tick[0] += period
        time.sleep(max(0.0, next_tick[0] - time.monotonic()))

    if client:
        print("Mengirim ke {}:{} topik {} ({} Hz). Ctrl+C untuk berhenti.".format(args.broker, args.port, topic, args.rate))
    meta, samples = simulate(args, on_sample=publish, should_stop=lambda: stop["flag"])

    if client:
        client.publish(topic, json.dumps({"event": "end", "vehicleId": args.vehicle, "runId": args.run}), qos=1).wait_for_publish(5)
        client.loop_stop()
        client.disconnect()

    distance = samples[-1]["distanceKm"] if samples else 0.0
    h2_nl = sum(s["h2Flow"] for s in samples) * period / 60.0
    print("Selesai: {} sampel, {:.2f} km, {:.1f} NL H2, efisiensi {:.0f} km/m3".format(
        len(samples), distance, h2_nl, distance / (h2_nl / 1000.0) if h2_nl else 0))
    if args.output:
        write_output(args.output, meta, samples)
        print("Hasil disimpan ke {}".format(args.output))


if __name__ == "__main__":
    main()
