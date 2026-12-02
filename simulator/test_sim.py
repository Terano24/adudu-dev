"""Tes simulator tanpa broker: python3 -m unittest discover simulator"""
import csv
import json
import os
import statistics
import tempfile
import unittest

import sim


def run(*extra):
    args = sim.parse_args(["--offline", "--output", "x.json", "--seed", "7", *extra])
    return sim.simulate(args)


class SimulatorTest(unittest.TestCase):
    def test_kecepatan_realistis_urban_concept(self):
        _, samples = run("--laps", "5")
        cruising = [s["speed"] for s in samples[40:]]
        self.assertGreaterEqual(min(cruising), 17)
        self.assertLessEqual(max(cruising), 36)
        self.assertTrue(20 <= statistics.mean(cruising) <= 35)

    def test_ada_fase_akselerasi_dan_coasting(self):
        _, samples = run("--laps", "3")
        powers = [s["power"] for s in samples]
        self.assertTrue(any(p > 300 for p in powers), "ada fase burn (daya tinggi)")
        self.assertTrue(any(p < 40 for p in powers), "ada fase coasting (motor mati)")

    def test_field_payload_lengkap(self):
        _, samples = run("--duration", "5")
        sample = samples[0]
        for key in ["timestamp", "speed", "voltage", "current", "power", "h2Flow", "lap"]:
            self.assertIn(key, sample)
        self.assertEqual(set(sample["status"]), {"motorController", "fuelCell", "fuelCellTempC", "cooling"})

    def test_berhenti_sesuai_laps_atau_duration(self):
        _, by_laps = run("--laps", "2")
        self.assertEqual(by_laps[-1]["lap"], 3)
        self.assertEqual(max(s["lap"] for s in by_laps[:-1]), 2)
        _, by_time = run("--duration", "30", "--rate", "2")
        self.assertEqual(len(by_time), 60)

    def test_anomali_hanya_saat_diaktifkan(self):
        _, normal = run("--duration", "600")
        self.assertFalse(any(s["anomaly"] for s in normal))
        _, faulty = run("--duration", "600", "--anomaly", "--anomaly-rate", "3")
        kinds = {s["anomaly"] for s in faulty if s["anomaly"]}
        self.assertTrue(kinds, "anomali muncul")
        statuses = {s["status"]["motorController"] for s in faulty} | {s["status"]["cooling"] for s in faulty}
        self.assertTrue(statuses - {"OK"} or "voltage_sag" in kinds or "sensor_spike" in kinds)

    def test_seed_membuat_hasil_sama(self):
        fixed = ("--duration", "20", "--start", "2026-11-28T08:00:00+00:00")
        self.assertEqual(run(*fixed)[1], run(*fixed)[1])

    def test_topik_sesuai_format(self):
        self.assertEqual(sim.topic_for("FALCON-211", "RUN-1"), "senaflow/telemetry/FALCON-211/RUN-1")

    def test_simpan_json_dan_csv(self):
        meta, samples = run("--duration", "10")
        with tempfile.TemporaryDirectory() as folder:
            json_path = os.path.join(folder, "run.json")
            csv_path = os.path.join(folder, "run.csv")
            sim.write_output(json_path, meta, samples)
            sim.write_output(csv_path, meta, samples)
            with open(json_path) as handle:
                data = json.load(handle)
            self.assertEqual(len(data["samples"]), 10)
            self.assertEqual(data["run"]["source"], "simulation")
            with open(csv_path) as handle:
                first = handle.readline()
                rows = list(csv.DictReader(handle))
            self.assertTrue(first.startswith("# "))
            self.assertEqual(len(rows), 10)

    def test_argumen_tidak_valid_ditolak(self):
        with self.assertRaises(SystemExit):
            sim.parse_args(["--offline"])
        with self.assertRaises(SystemExit):
            sim.parse_args(["--rate", "0"])


if __name__ == "__main__":
    unittest.main()
