package com.simulator;

// Rappresenta un comando JSON inviato dal frontend al backend via WebSocket.
public class CommandMessage {
    public String type;

    // Lunghezze dei link (impostabili solo a inizio simulazione)
    public Double l1;
    public Double l2;

    // Parametri cinematici
    public Double theta1;
    public Double theta2;
    public Double x;
    public Double y;
    public String elbow; // "UP" o "DOWN"

    // Parametri gripper
    public String gripper; // "OPEN" o "CLOSED"
}