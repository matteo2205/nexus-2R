# Nexus 2R — Planar 2R Robotic Arm Simulator (v1.0.0)

**Nexus 2R** is a complete simulation environment for a planar **2R (two-revolute-joint)** robotic arm (`RobotRR`). It pairs a **Java** simulation engine and WebSocket server with a **React / Next.js** web interface for configuring link geometry, sending motion and object/gripper commands, inspecting 2D and 3D views with movement trails, and analyzing telemetry data.

---

## Project Overview & Architecture

The project is split into two main parts that communicate in real time over WebSocket:

* **Java Backend (`RobotRR`, simulation loop, WebSocket server, state DTOs)**:
  * Models the 2R planar arm with link lengths `L1 [m]` and `L2 [m]` and reachable workspace annulus `r in [|L1 - L2|, L1 + L2] [m]`.
  * Handles commands such as `INIT_ROBOT`, `DIRECT_KINEMATICS`, `INVERSE_KINEMATICS` (`UP` / `DOWN` elbow), `PLACE_OBJECT`, `SET_GRIPPER`, `RELEASE_OBJECT`, and `GET_STATE`.
  * Supports updating link lengths (`[m]`) once the simulation is idle or has reached its target (`IDLE` / `TARGET_REACHED`), instead of locking geometry permanently after initialization.
  * Streams state updates (`RobotStateDTO`) with smoothed motion for clear visual observation.
* **Next.js / React Frontend**:
  * **SET PARAMETERS (`SetupPage` & `SetupModeFields`)**: Fix `L1 [m]` and `L2 [m]`, switch between **DIRECT KINEMATICS**, **INVERSE KINEMATICS**, **PLACE OBJECT**, and **SET GRIPPER**, check real-time Cartesian distance (`[m]`) and reach status before sending, and unlock/change geometry after a run finishes.
  * **VIEW SIMULATION (`SimulationPage`, `Viewport2D`, `Viewport3D`)**: Switch between **2D PLANAR VIEW** (with optional workspace rings) and **3D VIEW** (orbit with `YAW [deg]` and `PITCH [deg]`, zoom, pan, double-click reset, elevated arm kinematics with floor drop guides/shadows), complete with movement trails for Joint 1 (`J1`), Joint 2 (`J2`), and End-Effector (`EE`) plus `CLEAR TRAILS`.
  * **GET DATA (`DataPage` & `TelemetryChart`)**: Live time-series charts with explicit `[UNITÀ DI MISURA]` labels (`[rad]`, `[rad/s]`, `[m]`, `[m/s]`) that automatically freeze when `TARGET_REACHED` is hit so you can inspect the full trajectory, and reset when starting a new movement or changing geometry.

---

## Prerequisites

Before starting the application, make sure you have:

* **Java Development Kit (JDK)** installed and added to your `PATH` (required to compile/run the Java backend via `.\run.ps1`).
* **PowerShell** (Windows / PowerShell Core) to run `.\run.ps1`.
* **Node.js** (LTS recommended) and **npm** to install and run the Next.js frontend.

---

## How to Start the Entire Application

Run the backend and frontend in **two separate terminal windows** so both stay active simultaneously.

### Step 1: Start the Java Backend Server

Open a PowerShell terminal in the backend directory and run:

    .\run.ps1

Wait until the Java server finishes compiling/starting and is listening for WebSocket connections. Leave this terminal window open while using the simulator.

### Step 2: Start the Frontend Web App

Open a second terminal in the frontend directory, install dependencies (first time only), and start the dev server:

    npm install
    npm run dev

Once Next.js starts, open the local address shown in the terminal (usually `http://localhost:3000`) in your browser. In the top status bar, **WS ONLINE** indicates that the frontend is connected to the Java backend.

---

## Step-by-Step Usage Guide

1. **Configure Link Lengths (`SET PARAMETERS`)**:
   * Enter `L1 [m]` and `L2 [m]` and click **FIX L1 & L2**.
   * Check the displayed reachable range (`[m]`). Once a movement completes (`TARGET_REACHED` or `IDLE`) or is terminated, you can click **CHANGE L1 / L2** to reconfigure the arm.
2. **Choose Mode & Send Commands**:
   * Select **DIRECT KINEMATICS** (`THETA 1 [deg]`, `THETA 2 [deg]`), **INVERSE KINEMATICS** (`TARGET X [m]`, `TARGET Y [m]`, `ELBOW`), **PLACE OBJECT** (`OBJECT X [m]`, `OBJECT Y [m]`), or **SET GRIPPER** (`OPEN` / `CLOSED`).
   * On **INVERSE KINEMATICS** and **PLACE OBJECT**, watch the real-time **DISTANCE [m]** readout (which highlights in red if outside the valid reach range).
   * Click **START ...** to send the command and switch to **VIEW SIMULATION** for motion commands.
3. **Inspect Motion in 2D & 3D (`VIEW SIMULATION`)**:
   * Toggle between **2D** and **3D** views.
   * In **2D**, toggle **WORKSPACE** (`ON` / `OFF`).
   * In **3D**, drag to orbit (`YAW [deg]`, `PITCH [deg]`), use `Shift` + drag or right-drag to pan, scroll to zoom, and double-click to reset the camera.
   * Use **CLEAR TRAILS** whenever you want to wipe the `J1`, `J2`, and `EE` paths.
4. **Review Telemetry (`GET DATA`)**:
   * Open **GET DATA** to inspect joint angles, joint tracking errors, joint velocities, end-effector positions vs. target, target/object distances, and speeds.
   * Charts freeze automatically on `TARGET_REACHED` and clear/restart on the next movement or geometry change.

---

## Units Reference

All UI controls, live telemetry bars, and charts use explicit bracketed units:

| Quantity | Unit |
| :--- | :--- |
| Link lengths, coordinates, reach, distances | `[m]` |
| Linear speeds / Cartesian velocities | `[m/s]` |
| Joint angles / tracking errors | `[rad]` (inputs also in `[deg]`) |
| Joint angular velocities | `[rad/s]` |
| 3D camera yaw / pitch angles | `[deg]` |

---

## Troubleshooting

* **Frontend shows `WS OFFLINE`**: Make sure `.\run.ps1` is still running without errors in the backend terminal, then click **WS OFFLINE** in the UI to reconnect.
* **`.\run.ps1` fails to execute in PowerShell**: Ensure your PowerShell execution policy allows local scripts or run PowerShell with appropriate permissions, and verify `java` / `javac` work in that shell.
* **Movement seems outside reach in `INVERSE KINEMATICS`**: Check that `sqrt(x^2 + y^2) [m]` lies within `[|L1 - L2|, L1 + L2] [m]` for your current `L1 [m]` and `L2 [m]`.

---

## Release

* **Project**: Nexus 2R
* **Version**: `1.0.#beta (14/12/2026)`