package com.simulator;

// implements Runnable to execute the real-time simulation loop on a dedicated thread
public class SimulationLoop implements Runnable {
    private volatile boolean running = false;
    private final int targetTickRate = 50; // target tick frequency of 50 Hz
    private final long frameTimeNanos = 1_000_000_000L / targetTickRate; // 20.000.000 ns (20 ms) per tick
    private final RobotRR robot;
    private final SimulatorServer server;

    public SimulationLoop(RobotRR robot, SimulatorServer server) {
        this.robot = robot;   // assigns the robot instance passed into the loop
        this.server = server; // WebSocket server used to send updated state to the frontend
    }

    public synchronized void start() {
        if (running) {
            return; // if already running, avoids spawning a duplicate loop thread
        }
        running = true; // sets flag to true to keep the loop active
        Thread simulationThread = new Thread(this, "Simulation-Thread"); // // creates a named worker thread running this loop
        simulationThread.start(); // starts the new thread
        System.out.println("[SimulationLoop] -> motore di simulazione avviato a " + targetTickRate + " [Hz]"); 
    }

    // synchronized stop method requesting clean loop termination
    public synchronized void stop() {
        running = false; 
        System.out.println("[SimulationLoop] -> Arresto del motore di simulazione");
    }

    // main loop executed by Simulation-Thread
    @Override
    public void run() { 
        long lastTimeNanos = System.nanoTime();

        while (running) {
            long tickStartNanos = System.nanoTime();
            double deltaTime = (tickStartNanos - lastTimeNanos) / 1_000_000_000.0; // time elapsed since previous tick in [s]
            lastTimeNanos = tickStartNanos;

            updateSimulation(deltaTime);

            // sends the updated state to all connected WebSocket clients
            if (server != null && robot != null) {
                server.broadcastState();
            }

            long elapsedNanos = System.nanoTime() - tickStartNanos; // measures time spent updating simulation and broadcasting state
            long sleepNanos = frameTimeNanos - elapsedNanos; // remaining budget within the 20 ms target tick period

            if (sleepNanos > 0) {
                long sleepMillis = sleepNanos / 1_000_000L;
                int extraNanos = (int) (sleepNanos % 1_000_000L);
                try {
                    Thread.sleep(sleepMillis, extraNanos);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    System.out.println("[SimulationLoop] -> thread interrotto inaspettatamente"); // logs unexpected thread interruption
                    break;
                }
            }
        }
    }

    // Guard and internal helper method to prevent errors if the manipulator instance is not yet present
    private void updateSimulation(double dt) {
        if (robot != null) {
            robot.update(dt);
        }
    }
}