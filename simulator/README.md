# Simulator telemetri SenaFlow

Menghasilkan telemetri **palsu** mobil hemat energi kelas Urban Concept, supaya dashboard
bisa dikembangkan tanpa data rahasia tim. Semua data diberi label `"source": "simulation"`.

## Model data

Strategi burn & coast: motor menyala sampai ±34 km/h, lalu meluncur sampai ±20 km/h, dan
melambat di dua tikungan per lap. Daya listrik dihitung dari hambatan gulir, aerodinamika,
dan efisiensi motor. Aliran H₂ mengikuti daya rata-rata (fuel cell + superkapasitor), jadi
efisiensi km/m³ selalu konsisten dengan jarak dan konsumsi. Ada noise kecil di sensor.

Dengan `--anomaly`, sesekali muncul: tegangan turun (`voltage_sag`), fuel cell terlalu panas
(`overheat`), motor controller mati (`controller_fault`), atau lonjakan sensor (`sensor_spike`).

## Pesan MQTT

Topik: `senaflow/telemetry/{vehicleId}/{runId}`

```json
{
  "event": "sample",
  "vehicleId": "FALCON-211",
  "runId": "RUN-2026-004",
  "timestamp": "2026-12-02T08:00:01+00:00",
  "t": 1.0,
  "lap": 1,
  "distanceKm": 0.0042,
  "speed": 12.4,
  "voltage": 49.18,
  "current": 14.31,
  "power": 703.6,
  "h2Flow": 0.512,
  "anomaly": null,
  "status": { "motorController": "OK", "fuelCell": "OK", "fuelCellTempC": 32.6, "cooling": "OK" },
  "lapLengthKm": 1.04,
  "circuit": "Kenjeran",
  "driver": "Simulasi"
}
```

Di akhir run dikirim `{"event": "end", "vehicleId": ..., "runId": ...}`.

## Menjalankan

```bash
# 1. Broker lokal (dari folder root project)
docker compose up -d mqtt

# 2. Simulator
cd simulator
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt
python sim.py --broker localhost --port 1883 --vehicle FALCON-211 --run RUN-2026-004 --rate 2 --laps 5

# 3. Dashboard: isi VITE_MQTT_WS_URL=ws://localhost:9001 di .env, jalankan npm run dev,
#    buka /telemetry. Run yang sedang dikirim muncul dengan label "Live".
```

| Argumen | Arti | Default |
|---|---|---|
| `--broker`, `--port` | Alamat broker MQTT TCP | `localhost`, `1883` |
| `--vehicle`, `--run` | ID kendaraan dan run (bagian dari topik) | `FALCON-211`, `RUN-<waktu>` |
| `--rate` | Frekuensi publish (Hz) | `1` |
| `--duration` | Berhenti setelah N detik | 600 jika `--laps` kosong |
| `--laps` | Berhenti setelah N lap penuh | - |
| `--anomaly`, `--anomaly-rate` | Aktifkan anomali acak, rata-rata per menit | mati, `0.3` |
| `--lap-length`, `--circuit`, `--driver`, `--name` | Metadata run | `1.04` km, `Kenjeran`, `Simulasi` |
| `--output` | Simpan hasil ke `.json` atau `.csv` | - |
| `--offline` | Tanpa broker; hitung secepatnya lalu simpan ke `--output` | - |
| `--seed` | Hasil bisa diulang persis | acak |
| `--username`, `--password` | Akun broker (jika diperlukan) | - |

## Menyimpan run untuk mode Replay

```bash
python sim.py --offline --laps 8 --seed 4 --run RUN-2026-004 --name "Uji coba 4" --output RUN-2026-004.json
cd .. && npm run telemetry:import -- simulator/RUN-2026-004.json
```

Run yang diimpor muncul di dashboard sebagai **Replay**.

## Mengapa broker WebSocket

Browser tidak bisa membuka koneksi MQTT TCP. Broker Mosquitto di `docker-compose.yml` punya
listener WebSocket (port 9001), jadi dashboard berlangganan langsung lewat `mqtt.js`. Vercel
Functions berumur pendek dan tidak bisa terus berlangganan MQTT, jadi tidak ada bridge di server.
Run yang ingin disimpan diekspor simulator ke file lalu diimpor ke database.

Untuk production, siapkan broker publik dengan TLS (`wss://`), misalnya HiveMQ Cloud atau EMQX
Cloud, dengan akun yang hanya boleh membaca (subscribe) untuk dashboard, lalu isi `VITE_MQTT_WS_URL`.
Kredensial itu terlihat di browser, jadi jangan beri izin publish.

## Tes

```bash
python3 -m unittest discover simulator
```
