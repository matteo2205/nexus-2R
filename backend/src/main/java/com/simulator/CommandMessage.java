package com.simulator;

// Rappresenta un comando JSON inviato dal frontend al backend via WebSocket.
public class CommandMessage {
    public String type;

    // Lunghezze dei link in [m]
    public Double l1;
    public Double l2;

    // Parametri cinematici (angoli in [rad], coordinate in [m])
    public Double theta1;
    public Double theta2;
    public Double x;
    public Double y;
    public String elbow; // "UP" o "DOWN"

    // Parametri gripper
    public String gripper; // "OPEN" o "CLOSED"
}