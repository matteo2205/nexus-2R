package com.simulator;

// declares a public DTO (Data Transfer Object) class used for JSON deserialization
public class CommandMessage {
    public String type;

    // link lenght [m]
    public Double l1;
    public Double l2;

    // cinematic parameters (angles -> [rad], target coordinates -> [m])
    public Double theta1;
    public Double theta2;
    public Double x;
    public Double y;
    public String elbow; // "UP" or "DOWN"

    // desired gripper state
    public String gripper; // "OPEN" or "CLOSED"
}