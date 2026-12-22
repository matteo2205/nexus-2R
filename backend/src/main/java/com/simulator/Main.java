package com.simulator;

public class Main {
    public static void main(String[] args) {
        System.out.println("==========================================");
        System.out.println("   AVVIO BACKEND SIMULATORE MANIPOLATORE 2R ");
        System.out.println("==========================================");

        // 1. instantiates the RR manipulator model with default link/kinematic/dynamic state
        RobotRR robot = new RobotRR();

        // 2. starts the WebSocket server thread on port 8887
        int port = 8887;
        SimulatorServer server = new SimulatorServer(port, robot);
        server.start(); 
        System.out.println("[MAIN] -> Server WebSocket in ascolto sulla porta: " + port);

        // 3. simulation loop starts
        SimulationLoop simulationLoop = new SimulationLoop(robot, server);
        simulationLoop.start();
        System.out.println("[MAIN] -> SimulationLoop avviato a 50Hz con successo.");

        // 4. graceful shutdown hook (CTRL + C)
        Runtime.getRuntime().addShutdownHook(new Thread(() -> {
            System.out.println("[MAIN] -> Arresto del sistema in corso...");
            simulationLoop.stop();
            try {
                server.stop(1000);
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
            }
            System.out.println("[MAIN] -> Sistema arrestato correttamente.");
        }, "Shutdown-Hook"));

        System.out.println("==========================================");
        System.out.println("   SISTEMA OPERATIVO E PRONTO ALL'USO     ");
        System.out.println("==========================================");
    }
}