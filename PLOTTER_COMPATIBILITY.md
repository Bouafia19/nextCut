# PLOTTER COMPATIBILITY — nextCut

## 1. Abstraction Architecture

nextCut separates plotter integration into three strict layers:

1. **Protocol Encoder Layer:** Converts validated cut paths (mm) into plotter commands (e.g., HPGL/HPGL-2, DMPL).
2. **Transport Layer:** Handles physical or virtual I/O (Serial/COM, USB-Serial, TCP/IP Network, and **Simulated Transport**).
3. **Device Profile Layer:** Stores plotter-specific bounds (`max_width_mm`), resolution (`steps/mm`, e.g., 40 steps/mm for standard HPGL `0.025mm/step`), blade offset, speed, and pressure limits.

---

## 2. Supported vs. Simulated Status

| Protocol / Transport | Status | Notes |
|---|---|---|
| **Simulated Plotter** | Implemented in architecture | Clearly marked `SIMULATED` in UI and job history. Never reported as real hardware output. |
| **HPGL / HPGL-2 (Standard)** | Planned (Phase 7) | Standard commands: `IN;`, `SP1;`, `VS`, `FS`, `PU`, `PD`, `PA`, `PG;`. Hardware testing required per model. |
| **DMPL** | Planned (Phase 7) | For compatible legacy/Summa/Houston-style plotters where documented. |
| **USB / Serial (COM)** | Planned (Phase 7) | Via `serialport` or OS serial drivers. |
| **Network (TCP Raw 9100)** | Planned (Phase 7) | For Ethernet-enabled plotters accepting raw HPGL streams. |

---

## 3. Safety Rules

- Never claim universal plotter compatibility.
- Never send unvalidated or open/degenerate geometry to a real plotter.
- Require explicit user confirmation before sending physical cuts or test movements.
- Support Pause, Resume, and Cancel at the transport buffer level.
