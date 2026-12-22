package com.simulator;

import com.google.gson.Gson;
import com.google.gson.JsonSyntaxException;
import org.java_websocket.WebSocket;
import org.java_websocket.handshake.ClientHandshake;
import org.java_websocket.server.WebSocketServer;
import java.net.InetSocketAddress;
import java.util.Map;

public class SimulatorServer extends WebSocketServer {
    private final RobotRR robot;
    private final Gson gson;

    // constructor binding the WebSocket server to a local port with a RobotRR model
    public SimulatorServer(int port, RobotRR robot) {
        super(new InetSocketAddress(port));
        this.robot = robot;
        this.gson = new Gson();
    }

    @Override
    public void onOpen(WebSocket conn, ClientHandshake handshake) {
        System.out.println("[Server] -> Nuovo client connesso da: " + conn.getRemoteSocketAddress());
        sendStateTo(conn);
    }

    @Override
    public void onClose(WebSocket conn, int code, String reason, boolean remote) {
        System.out.println("[Server] -> Client disconnesso: " + conn.getRemoteSocketAddress());
    }

    @Override
    public void onMessage(WebSocket conn, String message) {
        if (message == null || message.isBlank()) {
            sendError(conn, "Messaggio vuoto ricevuto.");
            return;
        }

        CommandMessage cmd;
        try {
            cmd = gson.fromJson(message, CommandMessage.class);
        } catch (JsonSyntaxException e) {
            sendError(conn, "Formato JSON non valido: " + e.getMessage());
            return;
        }

        if (cmd == null || cmd.type == null || cmd.type.isBlank()) {
            sendError(conn, "Campo 'type' mancante nel comando JSON.");
            return;
        }

        handleCommand(conn, cmd);
    }

    // routes command types to RobotRR operations with parameter checks
    private void handleCommand(WebSocket conn, CommandMessage cmd) {
        switch (cmd.type.toUpperCase()) {
            case "INIT_ROBOT":
            case "SET_LENGTHS": {
                if (cmd.l1 == null || cmd.l2 == null) {
                    sendError(conn, "Parametri mancanti per impostare le lunghezze (richiesti: l1 [m], l2 [m]).");
                    return;
                }
                if (robot.getMotionState() == RobotRR.MotionState.MOVING) {
                    sendError(conn, "Impossibile modificare L1 [m] e L2 [m] durante il movimento: attendi la fine della simulazione.");
                    return;
                }
                if (!robot.initializeLinkLengths(cmd.l1, cmd.l2)) {
                    sendError(conn, "Lunghezze non valide: L1 [m] e L2 [m] devono essere maggiori di 0 [m].");
                }
                break;
            }

            case "STOP_SIMULATION": {
                robot.stopSimulation();
                broadcastState();
                break;
            }

            case "RESET_SIMULATION": {
                robot.resetSimulation();
                break;
            }

            case "DIRECT_KINEMATICS": {
                if (cmd.theta1 == null || cmd.theta2 == null) {
                    sendError(conn, "Parametri mancanti per DIRECT_KINEMATICS (richiesti: theta1 [rad], theta2 [rad]).");
                    return;
                }
                boolean ok = robot.setDirectKinematics(cmd.theta1, cmd.theta2);
                if (!ok) {
                    sendError(conn, "Angoli fuori dai limiti articolari standard [-150 [deg], +150 [deg]] o non validi.");
                }
                break;
            }

            case "INVERSE_KINEMATICS": {
                if (cmd.x == null || cmd.y == null) {
                    sendError(conn, "Parametri mancanti per INVERSE_KINEMATICS (richiesti: x [m], y [m]).");
                    return;
                }
                RobotRR.ElbowConfiguration config = RobotRR.ElbowConfiguration.UP;
                if (cmd.elbow != null && !cmd.elbow.isBlank()) {
                    try {
                        config = RobotRR.ElbowConfiguration.valueOf(cmd.elbow.toUpperCase());
                    } catch (IllegalArgumentException e) {
                        sendError(conn, "Configurazione gomito non valida (usa 'UP' o 'DOWN').");
                        return;
                    }
                }
                boolean ok = robot.setInverseKinematics(cmd.x, cmd.y, config);
                if (!ok) {
                    sendError(conn, "Punto (x [m], y [m]) fuori dallo spazio di lavoro o angoli fuori dai limiti articolari.");
                }
                break;
            }

            case "SET_GRIPPER": {
                if (cmd.gripper == null || cmd.gripper.isBlank()) {
                    sendError(conn, "Parametro 'gripper' mancante (usa 'OPEN' o 'CLOSED').");
                    return;
                }
                try {
                    RobotRR.GripperState desiredState = RobotRR.GripperState.valueOf(cmd.gripper.toUpperCase());
                    if (desiredState == RobotRR.GripperState.HOLDING) {
                        sendError(conn, "Lo stato 'HOLDING' viene gestito automaticamente al contatto con l'oggetto.");
                        return;
                    }
                    robot.setGripper(desiredState);
                } catch (IllegalArgumentException e) {
                    sendError(conn, "Stato gripper non valido (usa 'OPEN' o 'CLOSED').");
                }
                break;
            }

            case "PLACE_OBJECT": {
                if (cmd.x == null || cmd.y == null) {
                    sendError(conn, "Parametri mancanti per PLACE_OBJECT (richiesti: x [m], y [m]).");
                    return;
                }
                if (!robot.placeObject(cmd.x, cmd.y)) {
                    sendError(conn, "Coordinate oggetto [m] non valide.");
                }
                break;
            }

            case "RELEASE_OBJECT": {
                robot.releaseObject();
                break;
            }

            case "GET_STATE": {
                sendStateTo(conn);
                break;
            }

            default:
                sendError(conn, "Comando sconosciuto: " + cmd.type);
        }
    }

    // sends the current state to all connected clients
    public void broadcastState() {
        if (getConnections().isEmpty()) return;
        String payload = gson.toJson(robot.getStateSnapshot());
        broadcast(payload);
    }

    private void sendStateTo(WebSocket conn) {
        if (conn != null && conn.isOpen()) {
            conn.send(gson.toJson(robot.getStateSnapshot()));
        }
    }

    private void sendError(WebSocket conn, String errorMessage) {
        System.err.println("[Server] -> Errore comando client: " + errorMessage);
        if (conn != null && conn.isOpen()) {
            String errorJson = gson.toJson(Map.of("type", "ERRO", "message", errorMessage));
            conn.send(errorJson);
        }
    }

    @Override
    public void onError(WebSocket conn, Exception ex) {
        System.err.println("[Server] -> Errore riscontrato nel socket:");
        ex.printStackTrace();
    }

    @Override
    public void onStart() {
        System.out.println("[Server] -> Server WebSocket avviato con successo e pronto sulla porta: " + getPort());
    }
}