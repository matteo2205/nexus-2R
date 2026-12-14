package com.simulator;

public class SimulationLoop implements Runnable {
    private volatile boolean running = false;
    private final int targetTickRate = 50; // standard di aggiornamento del processo (50 [Hz])
    private final long frameTimeNanos = 1_000_000_000L / targetTickRate; // durata target di ogni aggiornamento (20 [ms])
    private final RobotRR robot;
    private final SimulatorServer server;

    public SimulationLoop(RobotRR robot, SimulatorServer server) {
        this.robot = robot;   // definizione dell'oggetto che passa al loop
        this.server = server; // server WebSocket per inviare lo stato aggiornato al frontend
    }

    public synchronized void start() {
        if (running) {
            return; // se esiste siamo già nel loop non viene riavviato
        }
        running = true; // imposta a true per rimanere nel loop
        Thread simulationThread = new Thread(this, "Simulation-Thread");
        simulationThread.start();
        System.out.println("[SimulationLoop] -> motore di simulazione avviato a " + targetTickRate + " [Hz]"); // messaggio di controllo
    }

    public synchronized void stop() {
        running = false; // per interrompere il loop
        System.out.println("[SimulationLoop] -> Arresto del motore di simulazione");
    }

    @Override
    public void run() {
        long lastTimeNanos = System.nanoTime();

        while (running) {
            long tickStartNanos = System.nanoTime();
            double deltaTime = (tickStartNanos - lastTimeNanos) / 1_000_000_000.0; // intervallo temporale in [s]
            lastTimeNanos = tickStartNanos;

            updateSimulation(deltaTime);

            // Invia lo stato aggiornato a tutti i client WebSocket connessi
            if (server != null && robot != null) {
                server.broadcastState();
            }

            long elapsedNanos = System.nanoTime() - tickStartNanos;
            long sleepNanos = frameTimeNanos - elapsedNanos;

            if (sleepNanos > 0) {
                long sleepMillis = sleepNanos / 1_000_000L;
                int extraNanos = (int) (sleepNanos % 1_000_000L);
                try {
                    Thread.sleep(sleepMillis, extraNanos);
                } catch (InterruptedException e) {
                    Thread.currentThread().interrupt();
                    System.out.println("[SimulationLoop] -> thread interrotto inaspettatamente");
                    break;
                }
            }
        }
    }

    // metodo di controllo e gestione interna per evitare errori di sistema nel caso in cui il manipolatore non esista ancora effettivamente
    private void updateSimulation(double dt) {
        if (robot != null) {
            robot.update(dt);
        }
    }
}